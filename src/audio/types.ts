/**
 * The contract of the audio module. All sound is made with the Web Audio
 * API: the game has no audio files.
 * `src/audio/audio.ts` exports `createAudio: CreateAudio`.
 */
import type { GameEvent, GameState } from '../core/types';
import type { Settings } from '../meta/types';

export type AudioSettings = Pick<
  Settings,
  'sfxVolume' | 'musicVolume' | 'muted'
>;

/** Sounds of the menus, which do not come from a game event. */
export type UiSound =
  | 'click'
  | 'toggle'
  | 'open'
  | 'close'
  | 'achievement'
  | 'rankUp'
  /** One step of a number that counts up on the game over screen. */
  | 'tick';

export interface AudioEngine {
  /**
   * Makes or resumes the AudioContext. Browsers allow sound only after a
   * user action, so `main.ts` calls it on the first press. Until then all
   * other calls are safe and silent.
   */
  unlock(): void;
  handleEvent(event: GameEvent): void;
  /** Once a frame: the music follows the phase, the stage and the time left. */
  update(state: GameState, dtMs: number): void;
  playUi(sound: UiSound): void;
  setSettings(settings: AudioSettings): void;
  /** The page went to the background. */
  suspend(): void;
  /** The page is visible again. */
  resume(): void;
  destroy(): void;
}

export type CreateAudio = (settings: AudioSettings) => AudioEngine;
