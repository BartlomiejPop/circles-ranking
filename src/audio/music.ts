/**
 * The generative music: a step sequencer with two decks.
 * The groove deck plays the stage music in a run, and the lobby deck plays a
 * soft version of the beat in the menu and after a run. The decks cross-fade.
 */
import type { GameState } from '../core/types';
import {
  type Arrangement,
  arrangementFor,
  LOBBY,
  PHRASE_BARS,
  STEPS_PER_BAR,
  stepSeconds,
} from './arrangement';
import { type AudioGraph, glideTo } from './graph';
import { chime } from './instruments';
import * as kit from './kit';
import type { KeySource } from './sfx';
import {
  chordAt,
  foldInto,
  melodyRoot,
  midiToFreq,
  pentatonic,
  stageRoot,
  voiceChord,
} from './scales';
import { VoicePool } from './voices';

type DeckName = 'groove' | 'lobby';

/** Notes are scheduled this far ahead, so that a slow frame leaves no gap. */
const LOOK_AHEAD = 0.12;
const START_DELAY = 0.05;

/** Drums, arp and melody of one deck. */
const MAIN_VOICES = 32;
/** Bass, chords and pad of one deck. A chord is 8 voices. */
const PUMPED_VOICES = 40;

/** Time constants of the fades, in seconds. */
const DECK_FADE_IN = 0.15;
const DECK_FADE_OUT = 0.35;
const MIX_FADE = 0.18;

const BASS_LOW = 33;
const PAD_LOW = 54;
const LEAD_LOW = 55;
const STAB_LOW = 57;
const ARP_LOW = 64;

/** How far a loud kick pushes the bass, the chords and the pad down. */
const PUMP_DEPTH = 0.7;
/** They are back at full level after about this many steps. */
const PUMP_STEPS = 2.6;
/** Time constants of the pump, in seconds and as a share of its length. */
const PUMP_DOWN = 0.004;
const PUMP_UP_SHARE = 0.45;

const FEVER_HAT = 0.8;
/** In a fever, the arp fills its rests with these notes of the chord. */
const FEVER_ARP = [0, 2, 1, 3];
const ECHO_LEVEL = 0.35;
/** The riser comes in the last bar of each second phrase. */
const RISER_BARS = PHRASE_BARS * 2;

const BELL_CHANCE = 0.3;

interface Deck {
  /** Drums, arp and melody. */
  readonly main: VoicePool;
  /** Bass, chords and pad: each kick pushes them down for a moment. */
  readonly pumped: VoicePool;
  setLevel(level: number, at: number, timeConstant: number): void;
  pump(at: number, depth: number, seconds: number): void;
  stopAll(at: number): void;
}

/** The notes of the bar that plays now. */
interface Bar {
  /** Counts from 0 in each stage, and in the lobby. */
  index: number;
  bass: number;
  pad: readonly number[];
  stab: readonly number[];
  arp: readonly number[];
  leadRoot: number;
}

const SILENT_BAR: Bar = {
  index: 0,
  bass: BASS_LOW,
  pad: [],
  stab: [],
  arp: [],
  leadRoot: LEAD_LOW,
};

export class Music implements KeySource {
  private readonly decks: Record<DeckName, Deck>;
  private deck: DeckName | null = null;
  private stage = 0;
  private playerStage = 0;
  private nextBar = 0;
  private bar = SILENT_BAR;
  private step = 0;
  private nextStepAt = 0;
  private restart = false;
  private cutoff = 0;
  private level = 0;

  constructor(
    private readonly ctx: AudioContext,
    private readonly graph: AudioGraph
  ) {
    this.decks = {
      groove: createDeck(ctx, graph),
      lobby: createDeck(ctx, graph),
    };
  }

  /** The key that sounds now. It changes at a bar line, after the stage. */
  get melodyRoot(): number {
    return melodyRoot(this.stage);
  }

  /** The stage of the player. It does not wait for the bar line. */
  get stageIndex(): number {
    return this.playerStage;
  }

  /** The next update begins the stage music from its first bar. */
  startRun(): void {
    this.restart = true;
    this.stage = 0;
  }

  /** `audible` is false when the player turned the music off. */
  update(state: GameState, audible: boolean): void {
    const now = this.ctx.currentTime;
    this.playerStage = state.stageIndex;
    this.followPhase(state, now);
    this.followMix(state, now);
    if (!audible) {
      // The effects take their key from the stage, also without music.
      this.stage = state.stageIndex;
      // When the music comes back, it starts with a full bar.
      this.step = 0;
      return;
    }

    // After a break (a hidden page, music off) go on from now, not from the past.
    if (this.nextStepAt < now) this.nextStepAt = now + START_DELAY;
    while (this.nextStepAt < now + LOOK_AHEAD) {
      this.nextStepAt += this.playStep(state, this.nextStepAt);
    }
  }

  private followPhase(state: GameState, now: number): void {
    const lobby = state.phase === 'idle' || state.phase === 'over';
    const next: DeckName = lobby ? 'lobby' : 'groove';
    if (next === this.deck && !this.restart) return;

    if (this.restart) {
      // The long notes of the last run are in the key of another stage.
      this.decks.groove.stopAll(now);
      this.decks.lobby.stopAll(now);
    }

    if (next !== this.deck) {
      const other: DeckName = lobby ? 'groove' : 'lobby';
      this.decks[next].setLevel(1, now, DECK_FADE_IN);
      this.decks[other].setLevel(0, now, DECK_FADE_OUT);
      this.deck = next;
    }
    this.restart = false;
    this.nextBar = 0;
    this.step = 0;
    this.nextStepAt = now + START_DELAY;
  }

  private followMix(state: GameState, now: number): void {
    const cutoff = cutoffFor(state);
    if (cutoff !== this.cutoff) {
      this.cutoff = cutoff;
      glideTo(this.graph.musicFilter.frequency, cutoff, now, MIX_FADE);
    }
    const level = levelFor(state);
    if (level !== this.level) {
      this.level = level;
      glideTo(this.graph.musicDuck.gain, level, now, MIX_FADE);
    }
  }

  /** Schedules one sixteenth note. Returns its length in seconds. */
  private playStep(state: GameState, at: number): number {
    const step = this.step;
    this.step = (step + 1) % STEPS_PER_BAR;
    const lobby = this.deck === 'lobby';
    const deck = this.decks[lobby ? 'lobby' : 'groove'];

    if (step === 0) {
      // The stage, the key and the tempo change only here, at a bar line.
      const newStage = !lobby && state.stageIndex > this.stage;
      // The chords and the melody of a stage begin with its first bar.
      if (newStage) this.nextBar = 0;
      this.startBar(state.stageIndex);
      if (newStage) kit.crash(deck.main, at);
    }

    const music = lobby ? LOBBY : arrangementFor(this.stage);
    const seconds = stepSeconds(music.bpm);
    const fever = !lobby && state.fever.active;
    this.playDrums(deck, music, step, at, seconds, fever);
    this.playNotes(deck, music, step, at, seconds, fever);
    if (lobby) this.playBell(deck.main, step, at);
    return seconds;
  }

  private startBar(stageIndex: number): void {
    this.stage = stageIndex;
    const chord = chordAt(stageIndex, this.nextBar);
    const root = stageRoot(stageIndex);
    this.bar = {
      index: this.nextBar,
      bass: foldInto(root + chord.bass, BASS_LOW),
      pad: voiceChord(root, chord, PAD_LOW),
      stab: voiceChord(root, chord, STAB_LOW),
      arp: voiceChord(root, chord, ARP_LOW),
      // The melody has the notes of the hit sounds, in its own octave.
      leadRoot: foldInto(melodyRoot(stageIndex), LEAD_LOW),
    };
    this.nextBar++;
  }

  private playDrums(
    deck: Deck,
    music: Arrangement,
    step: number,
    at: number,
    seconds: number,
    fever: boolean
  ): void {
    const { main } = deck;
    const bar = this.bar.index;
    const fill = bar % PHRASE_BARS === PHRASE_BARS - 1;

    if (step === 0 && music.riser && bar % RISER_BARS === RISER_BARS - 1) {
      kit.riser(main, at, seconds * STEPS_PER_BAR);
    }

    const kick = (fill ? music.fillKick : music.kick)[step] ?? 0;
    if (kick > 0) {
      kit.kick(main, at, kick);
      deck.pump(at, PUMP_DEPTH * kick, seconds * PUMP_STEPS);
    }

    const snare = fill ? (music.fillSnare[step] ?? 0) : 0;
    if (snare > 0) kit.snare(main, at, snare);

    const clap = music.clap[step] ?? 0;
    if (clap > 0) kit.clap(main, at, clap);

    const hat = Math.max(music.hat[step] ?? 0, fever ? FEVER_HAT : 0);
    if (hat > 0) kit.hat(main, at, hat, false);

    const openHat = music.openHat[step] ?? 0;
    if (openHat > 0) kit.hat(main, at, openHat, true);
  }

  private playNotes(
    deck: Deck,
    music: Arrangement,
    step: number,
    at: number,
    seconds: number,
    fever: boolean
  ): void {
    const { main, pumped } = deck;
    const { bar } = this;

    if (step === 0 && music.pad) {
      kit.pad(pumped, at, bar.pad, seconds * STEPS_PER_BAR);
    }

    const bass = music.bass[step];
    if (bass) {
      const length = Math.min(bass.steps, 0.9) * seconds;
      kit.bass(pumped, at, bar.bass + bass.value * 12, length);
    }

    const stab = music.stab[step] ?? 0;
    if (stab > 0) kit.stab(pumped, at, bar.stab, stab);

    this.playArp(main, music.arp[step] ?? -1, step, at, fever);

    const melody = music.lead[bar.index % music.lead.length]?.[step];
    if (melody) {
      const note = bar.leadRoot + pentatonic(melody.value);
      const length = melody.steps * seconds;
      kit.lead(main, at, note, length, 1);
      if (music.echoSteps > 0) {
        const echoAt = at + music.echoSteps * seconds;
        kit.lead(main, echoAt, note, length, ECHO_LEVEL);
      }
    }
  }

  /** A fever fills the rests of the arp, and moves it up an octave. */
  private playArp(
    pool: VoicePool,
    written: number,
    step: number,
    at: number,
    fever: boolean
  ): void {
    const filled = FEVER_ARP[step % FEVER_ARP.length] ?? 0;
    const index = written < 0 && fever ? filled : written;
    if (index < 0) return;
    const chord = this.bar.arp;
    const note = chord[index % chord.length];
    if (note === undefined) return;
    const octave = Math.floor(index / chord.length) + (fever ? 1 : 0);
    const pan = step % 2 === 0 ? -0.35 : 0.35;
    kit.arp(pool, at, note + octave * 12, pan);
  }

  /** Now and then a soft bell from the scale, never the same bar twice. */
  private playBell(pool: VoicePool, step: number, at: number): void {
    if (step % 4 !== 2 || Math.random() >= BELL_CHANCE) return;
    const note = this.melodyRoot + pentatonic(Math.floor(Math.random() * 10));
    chime(pool, at, midiToFreq(note), 0.035, 1.4);
  }
}

function createDeck(ctx: AudioContext, graph: AudioGraph): Deck {
  const gain = (to: AudioNode, value: number): GainNode => {
    const node = ctx.createGain();
    node.gain.value = value;
    node.connect(to);
    return node;
  };
  const dry = gain(graph.music.dry, 0);
  const wet = gain(graph.music.wet, 0);
  const pumpDry = gain(dry, 1);
  const pumpWet = gain(wet, 1);
  const main = new VoicePool(ctx, graph.noise, { dry, wet }, MAIN_VOICES);
  const pumped = new VoicePool(
    ctx,
    graph.noise,
    { dry: pumpDry, wet: pumpWet },
    PUMPED_VOICES
  );

  return {
    main,
    pumped,
    setLevel(level, at, timeConstant) {
      glideTo(dry.gain, level, at, timeConstant);
      glideTo(wet.gain, level, at, timeConstant);
    },
    pump(at, depth, seconds) {
      for (const node of [pumpDry, pumpWet]) {
        // Down just before the kick, so that its first wave has room.
        const downAt = Math.max(at - PUMP_DOWN * 3, 0);
        glideTo(node.gain, 1 - depth, downAt, PUMP_DOWN);
        glideTo(node.gain, 1, at, seconds * PUMP_UP_SHARE);
      }
    },
    stopAll(at) {
      main.stopAll(at);
      pumped.stopAll(at);
    },
  };
}

const RUN_CUTOFF = 9000;
const RUN_CUTOFF_STEP = 800;
const RUN_CUTOFF_MAX = 16000;

/** How open the music sounds: the frequency of its low-pass filter. */
function cutoffFor(state: GameState): number {
  switch (state.phase) {
    case 'idle':
      return 4500;
    case 'ready':
      return 650;
    case 'paused':
      return 350;
    case 'over':
      return 1600;
    case 'playing':
      if (state.freezeMs > 0) return 380;
      if (state.fever.active) return 18000;
      return Math.min(
        RUN_CUTOFF + state.stageIndex * RUN_CUTOFF_STEP,
        RUN_CUTOFF_MAX
      );
  }
}

function levelFor(state: GameState): number {
  switch (state.phase) {
    case 'idle':
    case 'ready':
      return 0.85;
    case 'paused':
      return 0.35;
    case 'over':
      return 0.7;
    case 'playing':
      if (state.freezeMs > 0) return 0.75;
      return state.fever.active ? 1.15 : 1;
  }
}
