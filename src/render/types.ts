/**
 * The contract of the canvas modules.
 * `src/render/renderer.ts` exports `createRenderer: CreateRenderer`.
 * `src/render/background.ts` exports `createBackground: CreateBackground`.
 */
import type { GameEvent, GameState, Insets } from '../core/types';

export interface RenderOptions {
  /** Less movement: no screen shake, no flashes, fewer particles. */
  reducedMotion: boolean;
  screenShake: boolean;
}

/**
 * Everything behind the circles: the gradient, the moving shapes, the big
 * numbers and the frame around the playfield. The renderer owns the canvas and
 * calls the layer: it passes on `resize`, `setInsets`, `handleEvent` and
 * `setOptions`, so no other code calls them.
 */
export interface BackgroundLayer {
  /** The size of the canvas, in CSS pixels. */
  resize(width: number, height: number): void;
  /** The border that the HUD covers, in CSS pixels. */
  setInsets(insets: Insets): void;
  /** Once a frame, before `draw`. `dtMs` is real time, also in the menu and in a pause. */
  update(state: GameState, dtMs: number): void;
  /**
   * Paints the whole canvas (it is the first thing drawn in a frame, so no
   * clear is necessary). The context draws in CSS pixels. The layer must
   * leave the context as it got it (`save` and `restore`).
   */
  draw(ctx: CanvasRenderingContext2D): void;
  handleEvent(event: GameEvent): void;
  setOptions(options: RenderOptions): void;
}

export interface Renderer {
  /**
   * Reads the CSS size of the canvas and the device pixel ratio, sets the
   * size of the bitmap and tells the background. Returns the CSS size.
   */
  resize(): { width: number; height: number };
  /** The border that the HUD covers, in CSS pixels. */
  setInsets(insets: Insets): void;
  /**
   * Draws one frame: the background, the circles and all effects.
   * `dtMs` is real time since the last frame, also in the menu and in a pause.
   */
  render(state: GameState, dtMs: number): void;
  /** The game calls it at once for each event, before the next frame. */
  handleEvent(event: GameEvent): void;
  setOptions(options: RenderOptions): void;
  destroy(): void;
}

export type CreateBackground = (options: RenderOptions) => BackgroundLayer;

export type CreateRenderer = (
  canvas: HTMLCanvasElement,
  background: BackgroundLayer,
  options: RenderOptions
) => Renderer;
