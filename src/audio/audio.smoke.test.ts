import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { getStage, STAGES } from '../core/stages';
import type {
  CircleKind,
  CircleState,
  GameEvent,
  GamePhase,
  GameState,
  HitGrade,
  RunSummary,
} from '../core/types';
import { createAudio } from './audio';
import { arrangementFor, LOBBY } from './arrangement';
import {
  FakeAudioContext,
  FakeBufferSource,
  FakeCompressor,
  FakeGain,
  FakeOscillator,
  type FakeSource,
} from './fakeAudioContext';
import { melodyRoot, midiToFreq } from './scales';
import type { AudioEngine, AudioSettings, UiSound } from './types';

const SETTINGS: AudioSettings = {
  sfxVolume: 0.8,
  musicVolume: 0.5,
  muted: false,
};
const SFX_CAP = 24;
const FRAME = 1 / 60;
const PHASES: GamePhase[] = ['idle', 'ready', 'playing', 'paused', 'over'];

const UI_SOUNDS: Record<UiSound, true> = {
  click: true,
  toggle: true,
  open: true,
  close: true,
  achievement: true,
  rankUp: true,
  tick: true,
};

const circle = (kind: CircleKind = 'target'): CircleState => ({
  id: 1,
  kind,
  x: 100,
  y: 100,
  radius: 40,
  ageMs: 200,
  lifeMs: kind === 'target' ? null : 1500,
});

const hit = (
  kind: CircleKind,
  grade: HitGrade | null,
  streak = 1
): GameEvent => ({
  type: 'circleHit',
  circle: circle(kind),
  x: 100,
  y: 100,
  grade,
  clutch: true,
  points: 2,
  reactionMs: 300,
  streak,
  multiplier: 1,
  perfectChain: 1,
  score: 10,
  fever: true,
});

const summary: RunSummary = {
  score: 10,
  hits: 5,
  durationMs: 5000,
  maxStreak: 5,
  maxMultiplier: 1,
  stageIndex: 0,
  perfects: 1,
  greats: 2,
  goods: 2,
  clutches: 0,
  bestPerfectChain: 1,
  misclicks: 0,
  bonusHits: { time: 0, gold: 0, freeze: 0, shield: 0 },
  fevers: 0,
  shieldsUsed: 0,
  avgReactionMs: 400,
  fastestReactionMs: 300,
  lowestLimitMs: 950,
  accuracy: 1,
};

/** The type makes sure that no event type is missing. */
const EVENTS: {
  [T in GameEvent['type']]: Extract<GameEvent, { type: T }>[];
} = {
  runStarted: [{ type: 'runStarted', bestScore: 0 }],
  clockStarted: [{ type: 'clockStarted' }],
  circleSpawned: [
    { type: 'circleSpawned', circle: circle() },
    { type: 'circleSpawned', circle: circle('gold') },
  ],
  circleHit: [
    hit('target', 'perfect', 30),
    hit('target', 'great', 8),
    hit('target', 'good', 1),
    hit('time', null),
    hit('gold', null),
    hit('freeze', null),
    hit('shield', null),
  ] as Extract<GameEvent, { type: 'circleHit' }>[],
  circleExpired: [{ type: 'circleExpired', circle: circle('time') }],
  misclick: [{ type: 'misclick', x: 1, y: 1, lostStreak: 9 }],
  multiplierChanged: [
    { type: 'multiplierChanged', from: 4, to: 5 },
    { type: 'multiplierChanged', from: 5, to: 1 },
  ],
  stageUp: STAGES.map(stage => ({
    type: 'stageUp',
    stageIndex: stage.index,
    stage,
  })),
  milestone: [{ type: 'milestone', score: 50 }],
  newBest: [{ type: 'newBest', score: 51, previousBest: 50 }],
  timeBonus: [
    { type: 'timeBonus', amountMs: 100, limitMs: 900, source: 'circle' },
  ],
  feverStarted: [{ type: 'feverStarted', durationMs: 6000 }],
  feverEnded: [{ type: 'feverEnded' }],
  freezeStarted: [{ type: 'freezeStarted', durationMs: 3000 }],
  freezeEnded: [{ type: 'freezeEnded' }],
  shieldGained: [{ type: 'shieldGained', shields: 1 }],
  shieldBroken: [{ type: 'shieldBroken', shields: 0, circle: circle() }],
  paused: [{ type: 'paused' }],
  resumed: [{ type: 'resumed' }],
  runAborted: [{ type: 'runAborted' }],
  gameOver: [{ type: 'gameOver', summary, circle: circle() }],
};
const ALL_EVENTS: GameEvent[] = Object.values(EVENTS).flat();
const SILENT_EVENTS = new Set<GameEvent['type']>([
  'timeBonus',
  'paused',
  'resumed',
  'runAborted',
]);

const state = (changes: Partial<GameState> = {}): GameState => ({
  phase: 'playing',
  width: 800,
  height: 600,
  elapsedMs: 0,
  score: 0,
  hits: 0,
  streak: 0,
  multiplier: 1,
  multiplierProgress: 0,
  limitMs: 1000,
  timeLeftMs: 800,
  stageIndex: 0,
  stageProgress: 0,
  fever: { charge: 0, active: false, remainingMs: 0 },
  freezeMs: 0,
  shields: 0,
  bestScore: 0,
  beatBest: false,
  circles: [],
  ...changes,
});

function useEverything(audio: AudioEngine): void {
  for (const event of ALL_EVENTS) audio.handleEvent(event);
  for (const sound of Object.keys(UI_SOUNDS)) audio.playUi(sound as UiSound);
  audio.update(state(), 16);
  audio.setSettings({ ...SETTINGS, muted: true });
  audio.suspend();
  audio.resume();
}

/** The loud kick lowers the pumped sounds to this level. */
const PUMP_FLOOR = 1 - 0.7;
/** Only the kick is a sine that starts at this pitch. */
const KICK_HZ = 180;

/** Collects each source that the engine makes from now on. */
function newSources(ctx: FakeAudioContext): FakeSource[] {
  const made: FakeSource[] = [];
  const { createOscillator, createBufferSource } = ctx;
  ctx.createOscillator = () => {
    const source = createOscillator();
    made.push(source);
    return source;
  };
  ctx.createBufferSource = () => {
    const source = createBufferSource();
    made.push(source);
    return source;
  };
  return made;
}

/** Returns a function that gives the start times of the kicks since this call. */
function kickTimes(ctx: FakeAudioContext): () => number[] {
  const made = newSources(ctx);
  return () =>
    made
      .filter(
        source =>
          source instanceof FakeOscillator &&
          source.frequency.events[0]?.value === KICK_HZ
      )
      .map(source => source.startAt);
}

/** Makes an engine that the player unlocked, with its fake context. */
function unlocked(settings = SETTINGS) {
  const audio = createAudio(settings);
  audio.unlock();
  const ctx = FakeAudioContext.instances.at(-1);
  if (!ctx) throw new Error('The engine made no context.');
  return { audio, ctx };
}

function masterGain(ctx: FakeAudioContext) {
  for (const node of ctx.nodes) {
    if (!(node instanceof FakeGain)) continue;
    for (const output of node.outputs) {
      if (output instanceof FakeCompressor) return node.gain;
    }
  }
  throw new Error('No master gain in the graph.');
}

function play(
  audio: AudioEngine,
  ctx: FakeAudioContext,
  now: GameState,
  seconds: number
): void {
  for (let time = 0; time < seconds; time += FRAME) {
    ctx.advance(FRAME);
    audio.update(now, FRAME * 1000);
  }
}

beforeEach(() => {
  FakeAudioContext.instances.length = 0;
  vi.stubGlobal('AudioContext', FakeAudioContext);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('without sound', () => {
  it('makes no context before unlock, and all calls are safe', () => {
    const audio = createAudio(SETTINGS);
    useEverything(audio);
    audio.destroy();
    expect(FakeAudioContext.instances).toHaveLength(0);
  });

  it('works in a browser without Web Audio', () => {
    vi.unstubAllGlobals();
    const audio = createAudio(SETTINGS);
    audio.unlock();
    useEverything(audio);
    audio.destroy();
  });
});

describe('effects', () => {
  it.each(ALL_EVENTS.map(event => [event.type, event] as const))(
    'handles %s and cleans up its nodes',
    (type, event) => {
      const { audio, ctx } = unlocked();
      const graphSize = ctx.nodes.size;
      audio.handleEvent(event);
      const silent =
        SILENT_EVENTS.has(type) ||
        (event.type === 'circleSpawned' && event.circle.kind === 'target');
      expect(ctx.sources.size > 0).toBe(!silent);

      ctx.advance(10);
      expect(ctx.sources.size).toBe(0);
      expect(ctx.nodes.size).toBe(graphSize);
    }
  );

  it.each(Object.keys(UI_SOUNDS) as UiSound[])('plays %s', sound => {
    const { audio, ctx } = unlocked();
    audio.playUi(sound);
    expect(ctx.sources.size).toBeGreaterThan(0);
  });

  it('holds the voice cap and still plays each hit', () => {
    const { audio, ctx } = unlocked();
    for (let frame = 0; frame < 600; frame++) {
      ctx.advance(FRAME);
      for (const event of ALL_EVENTS) audio.handleEvent(event);
      expect(ctx.sources.size).toBeLessThanOrEqual(SFX_CAP);
    }
  });

  it('does not repeat the same sound in a burst', () => {
    const { audio, ctx } = unlocked();
    audio.playUi('tick');
    audio.playUi('tick');
    expect(ctx.startedSources).toBe(1);
  });

  it('ticks when the time runs out, but not in a freeze', () => {
    const ticks = (changes: Partial<GameState>) => {
      const { audio, ctx } = unlocked({ ...SETTINGS, musicVolume: 0 });
      play(audio, ctx, state(changes), 1);
      return ctx.startedSources;
    };
    expect(ticks({ timeLeftMs: 800 })).toBe(0);
    expect(ticks({ timeLeftMs: 100, freezeMs: 500 })).toBe(0);
    expect(ticks({ timeLeftMs: 50 })).toBeGreaterThan(
      ticks({ timeLeftMs: 280 })
    );
  });
});

describe('music', () => {
  it('schedules notes in every phase and stage, and leaks no nodes', () => {
    const { audio, ctx } = unlocked();
    const graphSize = ctx.nodes.size;
    for (const { index } of STAGES) {
      for (const phase of PHASES) {
        for (const special of [false, true]) {
          const before = ctx.startedSources;
          const now = state({
            phase,
            stageIndex: index,
            fever: { charge: 1, active: special, remainingMs: 100 },
            freezeMs: special && index % 2 === 0 ? 1000 : 0,
          });
          play(audio, ctx, now, 4);
          expect(ctx.startedSources).toBeGreaterThan(before);
        }
      }
    }
    ctx.advance(10);
    expect(ctx.nodes.size).toBe(graphSize);
  });

  it('plays more notes in a later stage', () => {
    const notesIn = (stageIndex: number) => {
      const { audio, ctx } = unlocked();
      play(audio, ctx, state({ stageIndex }), 10);
      return ctx.startedSources;
    };
    expect(notesIn(4)).toBeGreaterThan(notesIn(0));
    expect(notesIn(11)).toBeGreaterThan(notesIn(4));
  });

  it('does not play a pile of late notes after a break', () => {
    const { audio, ctx } = unlocked();
    play(audio, ctx, state({ stageIndex: 11 }), 2);
    ctx.advance(60);
    const before = ctx.startedSources;
    audio.update(state({ stageIndex: 11 }), 16);
    // One sixteenth note of the last stage has at most 21 voices.
    expect(ctx.startedSources - before).toBeLessThan(25);
  });

  it('plays a kick on every beat from the first stage', () => {
    const { audio, ctx } = unlocked();
    const since = kickTimes(ctx);
    play(audio, ctx, state(), 3);
    const kicks = since();
    expect(kicks.length).toBeGreaterThanOrEqual(6);
    const beat = 60 / arrangementFor(0).bpm;
    expect(beat).toBeLessThan(0.45);
    kicks.slice(1).forEach((at, index) => {
      expect(at - (kicks[index] ?? 0)).toBeCloseTo(beat, 6);
    });
  });

  it('plays the same beat in the menu, but slower', () => {
    const { audio, ctx } = unlocked();
    const since = kickTimes(ctx);
    play(audio, ctx, state({ phase: 'idle' }), 3);
    const kicks = since();
    expect(kicks.length).toBeGreaterThanOrEqual(5);
    kicks.slice(1).forEach((at, index) => {
      expect(at - (kicks[index] ?? 0)).toBeCloseTo(60 / LOBBY.bpm, 6);
    });
  });

  it('pushes the bass and the chords down on each kick', () => {
    const { audio, ctx } = unlocked();
    const pumped = () =>
      [...ctx.nodes].filter(
        node =>
          node instanceof FakeGain &&
          node.gain.events.some(
            event => event.kind === 'target' && event.value === PUMP_FLOOR
          )
      );
    play(audio, ctx, state({ phase: 'idle' }), 1);
    expect(pumped()).toHaveLength(0);

    play(audio, ctx, state(), 2);
    // The dry and the wet way of the deck that plays the run.
    expect(pumped()).toHaveLength(2);
  });

  it('begins the melody again when a new stage starts', () => {
    const { audio, ctx } = unlocked();
    const sources = newSources(ctx);
    const melodyStage = STAGES.findIndex(
      ({ index }) => arrangementFor(index).lead.length > 0
    );
    play(audio, ctx, state({ stageIndex: melodyStage }), 3);

    sources.length = 0;
    play(audio, ctx, state({ stageIndex: melodyStage + 1 }), 3);
    const starts = [...new Set(sources.map(source => source.startAt))].sort(
      (a, b) => a - b
    );
    const bar = (16 * 60) / arrangementFor(melodyStage + 1).bpm / 4;
    // A cymbal marks the first beat of the stage: it is the longest noise.
    const crash = sources.find(
      source =>
        source instanceof FakeBufferSource &&
        source.stopAt - source.startAt > 1.5
    );
    expect(crash).toBeDefined();
    const first = crash?.startAt ?? 0;
    // Bars follow the first beat without a gap, so the phrase began there.
    expect(starts).toContain(first);
    expect(starts.some(at => Math.abs(at - first - bar) < 1e-6)).toBe(true);
  });

  it.each(['paused', 'over', 'idle'] as const)(
    'stops the old notes when a run starts from the phase %s',
    phase => {
      const { audio, ctx } = unlocked();
      const graphSize = ctx.nodes.size;
      play(audio, ctx, state({ stageIndex: 5 }), 1);
      play(audio, ctx, state({ stageIndex: 5, phase }), 0.2);
      const old = [...ctx.sources];
      const longest = Math.max(...old.map(source => source.stopAt));
      expect(longest).toBeGreaterThan(ctx.currentTime + 0.5);

      audio.handleEvent({ type: 'runStarted', bestScore: 0 });
      const restartAt = ctx.currentTime;
      audio.update(state({ phase: 'ready' }), 16);
      for (const source of old) {
        // A note that waits for its start ends just after it, unheard.
        const from = Math.max(restartAt, source.startAt);
        expect(source.stopAt).toBeLessThan(from + 0.12);
      }

      play(audio, ctx, state({ phase: 'ready' }), 0.5);
      expect(old.some(source => ctx.sources.has(source))).toBe(false);
      expect(ctx.sources.size).toBeGreaterThan(0);
      ctx.advance(10);
      expect(ctx.nodes.size).toBe(graphSize);
    }
  );

  it.each([0, 0.5])(
    'keeps the effects in the key of the stage at music volume %s',
    musicVolume => {
      const { audio, ctx } = unlocked({ ...SETTINGS, musicVolume });
      /** The first note of a streak is the root of the key. */
      const hitFreq = () => {
        const before = new Set(ctx.sources);
        audio.handleEvent(hit('target', 'good', 1));
        const [first] = [...ctx.sources].filter(source => !before.has(source));
        if (!(first instanceof FakeOscillator)) throw new Error('No note.');
        return first.frequency.events[0]?.value;
      };

      play(audio, ctx, state({ stageIndex: 4 }), 5);
      expect(hitFreq()).toBe(midiToFreq(melodyRoot(4)));

      ctx.advance(1);
      audio.handleEvent({ type: 'runStarted', bestScore: 0 });
      expect(hitFreq()).toBe(midiToFreq(melodyRoot(0)));
    }
  );
});

describe('settings and life cycle', () => {
  it('silences the master when muted, and opens it again', () => {
    const { audio, ctx } = unlocked();
    const master = masterGain(ctx);
    audio.setSettings({ ...SETTINGS, muted: true });
    expect(master.finalValue).toBe(0);
    audio.setSettings(SETTINGS);
    expect(master.finalValue).toBeGreaterThan(0);
  });

  it('starts silent when the saved settings are muted', () => {
    const { ctx } = unlocked({ ...SETTINGS, muted: true });
    expect(masterGain(ctx).finalValue).toBe(0);
  });

  it('suspends, resumes and closes the context', () => {
    const { audio, ctx } = unlocked();
    expect(ctx.state).toBe('running');
    audio.suspend();
    expect(ctx.state).toBe('suspended');
    audio.handleEvent({ type: 'stageUp', stageIndex: 1, stage: getStage(1) });
    expect(ctx.sources.size).toBe(0);
    audio.resume();
    expect(ctx.state).toBe('running');
    audio.destroy();
    expect(ctx.state).toBe('closed');
    useEverything(audio);
    audio.unlock();
    expect(FakeAudioContext.instances).toHaveLength(1);
  });
});
