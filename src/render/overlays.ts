import type { GameState } from '../core/types';
import { DANGER, GOLD, ICE, INK, WHITE } from './color';
import { approach, easeOutCubic, lerp, ratio } from './math';
import type { SpriteStore } from './sprites';
import { LOW_TIME } from './target';

type Ctx = CanvasRenderingContext2D;

const FLASH_MS = 260;
const CLOSING_MS = 1700;
const COLD_TINT = '#5fb4ff';
/** Width of the fever glow, as a part of the shorter side of the screen. */
const FEVER_BAND = 0.08;

/** Light and colour over the whole screen, above the world. */
export class Overlays {
  calm = false;
  private clock = 0;
  private dangerPhase = 0;
  /** Levels from 0 to 1. They follow the state softly. */
  private freeze = 0;
  private fever = 0;
  private danger = 0;
  private closing = 0;
  private flashColor = WHITE;
  private flashStrength = 0;
  private flashAgeMs = FLASH_MS;

  constructor(private readonly sprites: SpriteStore) {}

  flash(color: string, strength: number): void {
    if (this.calm) return;
    this.flashColor = color;
    this.flashStrength = strength;
    this.flashAgeMs = 0;
  }

  reset(): void {
    this.freeze = 0;
    this.fever = 0;
    this.danger = 0;
    this.closing = 0;
    this.flashAgeMs = FLASH_MS;
  }

  update(state: GameState, dtMs: number): void {
    const { phase } = state;
    // After a run the state keeps its last values: they must not show.
    const live = phase === 'ready' || phase === 'playing' || phase === 'paused';
    const frozen = live && state.freezeMs > 0;
    const left = ratio(state.timeLeftMs, state.limitMs, 1);
    const danger =
      phase === 'playing' && !frozen && left < LOW_TIME
        ? 1 - left / LOW_TIME
        : 0;

    this.clock += dtMs;
    this.flashAgeMs += dtMs;
    this.freeze = approach(this.freeze, frozen ? 1 : 0, dtMs, 160);
    this.fever = approach(
      this.fever,
      live && state.fever.active ? 1 : 0,
      dtMs,
      200
    );
    this.danger = approach(this.danger, danger, dtMs, 45);
    // The phase is a sum, so that the pulse gets faster without a jump.
    this.dangerPhase += dtMs * lerp(0.012, 0.035, danger);
    this.closing =
      phase === 'over' ? Math.min(1, this.closing + dtMs / CLOSING_MS) : 0;
  }

  draw(ctx: Ctx, width: number, height: number): void {
    ctx.save();
    if (this.freeze > 0.01) {
      ctx.globalAlpha = 0.12 * this.freeze;
      ctx.fillStyle = COLD_TINT;
      ctx.fillRect(0, 0, width, height);
      this.vignette(ctx, ICE, 0.55 * this.freeze, width, height);
    }
    if (this.fever > 0.01) {
      const pulse = this.calm ? 0 : 0.07 * Math.sin(this.clock / 170);
      ctx.globalAlpha = (0.28 + pulse) * this.fever;
      this.drawBand(ctx, width, height);
    }
    if (this.danger > 0.01) {
      // The pulse is shallow on purpose: full red flashes can harm people
      // with photosensitive epilepsy.
      const pulse = this.calm ? 0 : 0.18 * Math.sin(this.dangerPhase);
      this.vignette(ctx, DANGER, (0.7 + pulse) * this.danger, width, height);
    }
    if (this.closing > 0) this.drawClosing(ctx, width, height);
    if (this.flashAgeMs < FLASH_MS) {
      const fade = 1 - this.flashAgeMs / FLASH_MS;
      ctx.globalAlpha = this.flashStrength * fade * fade;
      ctx.fillStyle = this.flashColor;
      ctx.fillRect(0, 0, width, height);
    }
    ctx.restore();
  }

  /** A thin golden band along the four edges of the screen. */
  private drawBand(ctx: Ctx, width: number, height: number): void {
    const sprite = this.sprites.edge(GOLD);
    const band = Math.min(width, height) * FEVER_BAND;
    for (let side = 0; side < 4; side++) {
      const length = side % 2 === 0 ? width : height;
      ctx.save();
      // Each side is drawn as a top edge, turned around the screen centre.
      ctx.translate(width / 2, height / 2);
      ctx.rotate((side * Math.PI) / 2);
      ctx.translate(-length / 2, -(side % 2 === 0 ? height : width) / 2);
      // Cut the ends at an angle, so that the corners are not twice as bright.
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(length, 0);
      ctx.lineTo(length - band, band);
      ctx.lineTo(band, band);
      ctx.closePath();
      ctx.clip();
      ctx.drawImage(sprite, 0, 0, length, band);
      ctx.restore();
    }
  }

  /** The dark edge comes in from outside the screen. */
  private drawClosing(ctx: Ctx, width: number, height: number): void {
    const t = easeOutCubic(this.closing);
    const scale = this.calm ? 1 : lerp(1.9, 1, t);
    const w = width * scale;
    const h = height * scale;
    ctx.globalAlpha = 0.9 * t;
    ctx.drawImage(
      this.sprites.vignette(INK),
      (width - w) / 2,
      (height - h) / 2,
      w,
      h
    );
    ctx.globalAlpha = 0.3 * t;
    ctx.fillStyle = INK;
    ctx.fillRect(0, 0, width, height);
  }

  private vignette(
    ctx: Ctx,
    color: string,
    alpha: number,
    width: number,
    height: number
  ): void {
    ctx.globalAlpha = alpha;
    ctx.drawImage(this.sprites.vignette(color), 0, 0, width, height);
  }
}
