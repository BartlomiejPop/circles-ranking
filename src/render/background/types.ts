import type { StagePalette } from '../../core/stages';

/** What a scene knows about the frame. One object, changed in place. */
export interface SceneFrame {
  /** CSS pixels, always above 0. */
  width: number;
  height: number;
  /** The shorter side. */
  minSide: number;
  /** Scene clock in seconds. It runs faster or slower with `speed`. */
  time: number;
  /** The step of `time` in this frame. */
  dt: number;
  /** Pace of the motion: about 1 in normal play, near 0 in a freeze. */
  speed: number;
  /** 0 to 1. It rises with the multiplier and the fever. */
  energy: number;
  /**
   * 0 to 1: how much life the scene has. It goes to 1/3, 2/3 and 1 at 250, 500
   * and 750 points into the stage, with a short fade between the steps.
   */
  crowd: number;
  /**
   * Strength of everything that the scene draws: the cross-fade, the energy
   * and the hit pulse together. It can be above 1, so use `setAlpha`.
   */
  alpha: number;
  reducedMotion: boolean;
}

export interface Scene {
  resize(width: number, height: number): void;
  update(frame: SceneFrame): void;
  /** The caller saves and restores the context. */
  draw(ctx: CanvasRenderingContext2D, frame: SceneFrame): void;
}

export type SceneFactory = (palette: StagePalette) => Scene;
