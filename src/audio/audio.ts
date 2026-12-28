/** The audio engine: it owns the AudioContext and gives the calls to its parts. */
import type { GameEvent, GameState } from '../core/types';
import { type AudioGraph, createGraph } from './graph';
import { Music } from './music';
import { Sfx } from './sfx';
import type { AudioEngine, AudioSettings, CreateAudio, UiSound } from './types';
import { VoicePool } from './voices';

/** Room for the fanfare of a new level on top of fast hits. */
const SFX_VOICES = 36;
/** Below this part of the time limit, the urgent ticks start. */
const URGENT_FRACTION = 0.3;

/** All that exists only after the first press of the player. */
interface Rig {
  ctx: AudioContext;
  graph: AudioGraph;
  music: Music;
  sfx: Sfx;
}

export const createAudio: CreateAudio = settings =>
  new WebAudioEngine(settings);

class WebAudioEngine implements AudioEngine {
  private rig: Rig | null = null;
  /** No Web Audio, or the engine is destroyed. */
  private unavailable = false;
  /** The page is in the background. */
  private asleep = false;

  private settings: AudioSettings;

  constructor(settings: AudioSettings) {
    this.settings = { ...settings };
  }

  unlock(): void {
    if (this.unavailable) return;
    this.asleep = false;
    this.rig ??= this.createRig();
    if (this.rig && this.rig.ctx.state !== 'running') {
      ignoreFailure(this.rig.ctx.resume());
    }
  }

  handleEvent(event: GameEvent): void {
    if (!this.rig || this.asleep) return;
    if (event.type === 'runStarted') this.rig.music.startRun();
    if (this.isAudible(this.settings.sfxVolume)) {
      this.rig.sfx.handleEvent(event);
    }
  }

  update(state: GameState, _dtMs: number): void {
    if (!this.rig || this.asleep) return;
    const { music, sfx } = this.rig;
    music.update(state, this.isAudible(this.settings.musicVolume));
    if (this.isAudible(this.settings.sfxVolume)) sfx.urgent(urgencyOf(state));
  }

  playUi(sound: UiSound): void {
    if (!this.rig || this.asleep) return;
    if (this.isAudible(this.settings.sfxVolume)) this.rig.sfx.playUi(sound);
  }

  setSettings(settings: AudioSettings): void {
    // A copy: the caller can keep one settings object and change it.
    this.settings = { ...settings };
    this.rig?.graph.applySettings(this.settings);
  }

  suspend(): void {
    this.asleep = true;
    if (this.rig) ignoreFailure(this.rig.ctx.suspend());
  }

  resume(): void {
    this.asleep = false;
    if (this.rig) ignoreFailure(this.rig.ctx.resume());
  }

  destroy(): void {
    this.unavailable = true;
    if (this.rig) ignoreFailure(this.rig.ctx.close());
    this.rig = null;
  }

  private isAudible(volume: number): boolean {
    return !this.settings.muted && volume > 0;
  }

  private createRig(): Rig | null {
    try {
      const ctx = new AudioContext({ latencyHint: 'interactive' });
      const graph = createGraph(ctx, this.settings);
      const music = new Music(ctx, graph);
      const pool = new VoicePool(ctx, graph.noise, graph.sfx, SFX_VOICES);
      return { ctx, graph, music, sfx: new Sfx(ctx, pool, music) };
    } catch {
      // No Web Audio in this browser. The game is playable without sound.
      this.unavailable = true;
      return null;
    }
  }
}

/** 0 when there is enough time, up to 1 when the time is out. */
function urgencyOf(state: GameState): number {
  if (state.phase !== 'playing' || state.freezeMs > 0) return 0;
  const left = state.timeLeftMs / state.limitMs;
  return Math.min(Math.max(1 - left / URGENT_FRACTION, 0), 1);
}

/** The browser can refuse a state change, for example without a user action. */
function ignoreFailure(change: Promise<void>): void {
  change.catch(() => undefined);
}
