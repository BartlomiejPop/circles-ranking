import type { CircleState, GameEvent, GameState, Insets } from '../core/types';
import { drawBonusCircle } from './bonusCircle';
import { Effects } from './effects';
import { clamp } from './math';
import { Overlays } from './overlays';
import { pixelRatio } from './pixelRatio';
import { PointerTrail } from './pointerTrail';
import { SpriteStore } from './sprites';
import { drawTarget, type CircleView } from './target';
import type {
  BackgroundLayer,
  CreateRenderer,
  Renderer,
  RenderOptions,
} from './types';

/** After a hidden tab, a frame must not jump over a whole effect. */
const MAX_STEP_MS = 100;

class CanvasRenderer implements Renderer {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly sprites = new SpriteStore();
  private readonly overlays = new Overlays(this.sprites);
  private readonly effects = new Effects(this.sprites, this.overlays);
  private readonly trail: PointerTrail;
  /**
   * When each live circle was first drawn, by id. The game clock can stand
   * still in `ready`, so `ageMs` alone cannot drive the pop-in.
   */
  private readonly firstSeen = new Map<number, number>();
  private readonly view: CircleView = { clock: 0, ageMs: 0, calm: false };
  private width = 0;
  private height = 0;
  private pixelRatio = 1;
  private clock = 0;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly background: BackgroundLayer,
    options: RenderOptions
  ) {
    // The background covers it all, so the browser need not blend it.
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('This browser cannot draw on a 2D canvas.');
    this.ctx = ctx;
    this.trail = new PointerTrail(canvas);
    this.setOptions(options);
    this.resize();
  }

  resize(): { width: number; height: number } {
    const width = this.canvas.clientWidth;
    const height = this.canvas.clientHeight;
    this.width = width;
    this.height = height;
    this.pixelRatio = pixelRatio();
    this.canvas.width = Math.max(1, Math.round(width * this.pixelRatio));
    this.canvas.height = Math.max(1, Math.round(height * this.pixelRatio));
    this.sprites.setPixelRatio(this.pixelRatio);
    this.effects.resize(width, height);
    this.background.resize(width, height);
    return { width, height };
  }

  setInsets(insets: Insets): void {
    this.background.setInsets(insets);
  }

  render(state: GameState, dtMs: number): void {
    const step = Number.isFinite(dtMs) ? clamp(dtMs, 0, MAX_STEP_MS) : 0;
    const { ctx, width, height } = this;
    this.clock += step;
    this.background.update(state, step);
    this.effects.update(state, step);
    this.overlays.update(state, step);
    if (width <= 0 || height <= 0) return;

    ctx.setTransform(this.pixelRatio, 0, 0, this.pixelRatio, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    // Tells the graphics chip that it need not load the old frame.
    ctx.clearRect(0, 0, width, height);
    this.background.draw(ctx);

    ctx.save();
    ctx.translate(this.effects.shakeX, this.effects.shakeY);
    const live = state.phase === 'ready' || state.phase === 'playing';
    if (live) {
      this.trail.update(state.multiplier, step);
      this.trail.draw(ctx, this.sprites, state);
    }
    // The effects are below the circles, so that they never hide the target.
    this.effects.drawLights(ctx);
    if (live) {
      this.drawCircles(state);
    } else {
      // In a pause the circles are hidden, so that the player cannot plan.
      this.trail.clear();
      this.firstSeen.clear();
    }
    this.effects.drawTexts(ctx);
    ctx.restore();
    this.overlays.draw(ctx, width, height);
  }

  handleEvent(event: GameEvent): void {
    // A new run can use the same ids again.
    if (event.type === 'runStarted') this.firstSeen.clear();
    this.effects.handleEvent(event);
    this.background.handleEvent(event);
  }

  setOptions(options: RenderOptions): void {
    const calm = options.reducedMotion;
    this.view.calm = calm;
    this.overlays.calm = calm;
    this.effects.setOptions(calm, options.screenShake);
    this.trail.enabled = !calm;
    if (calm) this.trail.clear();
    this.background.setOptions(options);
  }

  destroy(): void {
    this.trail.destroy();
    this.effects.clear();
    this.sprites.clear();
    this.firstSeen.clear();
  }

  private drawCircles(state: GameState): void {
    // The target comes last: it must never hide behind a bonus circle.
    for (const circle of state.circles) {
      if (circle.kind === 'target') continue;
      this.look(circle);
      drawBonusCircle(this.ctx, this.sprites, circle, this.view);
    }
    for (const circle of state.circles) {
      if (circle.kind !== 'target') continue;
      this.look(circle);
      drawTarget(this.ctx, this.sprites, circle, state, this.view);
    }
    this.forgetOldCircles(state.circles);
  }

  /** Sets the shared view to this circle. */
  private look(circle: CircleState): void {
    let seen = this.firstSeen.get(circle.id);
    if (seen === undefined) {
      seen = this.clock;
      this.firstSeen.set(circle.id, seen);
    }
    this.view.clock = this.clock;
    this.view.ageMs = Math.max(circle.ageMs, this.clock - seen);
  }

  private forgetOldCircles(live: readonly CircleState[]): void {
    if (this.firstSeen.size <= live.length) return;
    for (const id of this.firstSeen.keys()) {
      if (!live.some(circle => circle.id === id)) this.firstSeen.delete(id);
    }
  }
}

export const createRenderer: CreateRenderer = (canvas, background, options) =>
  new CanvasRenderer(canvas, background, options);
