import { FONTS } from '../../core/config';
import { getStage } from '../../core/stages';
import type { GameState, Insets } from '../../core/types';
import { GOLD, GREY, ICE, INK, WHITE } from '../color';
import { setAlpha } from './canvas';
import { approach, clamp01 } from './math';

type Ctx = CanvasRenderingContext2D;

const TOP_MULTIPLIER = 5;
/** The height of the digits in the display font, as a part of its size. */
const DIGIT_HEIGHT = 0.76;

/**
 * The big numbers behind the circles, for a player who looks only at the
 * playfield: the multiplier, the streak and the time limit.
 */
export class RunNumbers {
  private x = 0;
  private y = 0;
  private size = 0;
  private visibility = 0;
  private progress = 0;
  private pop = 0;
  private flashLevel = 0;
  private multiplier = '';
  private streak = '';
  private limit = '';
  private color: string = GREY;
  private frozen = false;

  resize(width: number, height: number, insets: Insets): void {
    const room = Math.max(height - insets.top, 0);
    this.size = Math.round(Math.min(width * 0.46, room * 0.34));
    this.x = width / 2;
    this.y = insets.top + room * 0.53;
  }

  /** For a longer time limit. */
  flash(): void {
    this.flashLevel = 1;
  }

  /** For a higher multiplier. */
  bump(): void {
    this.pop = 1;
  }

  update(state: GameState, dt: number): void {
    const visible = state.phase === 'ready' || state.phase === 'playing';
    this.visibility = approach(this.visibility, visible ? 1 : 0, 6, dt);
    this.flashLevel = approach(this.flashLevel, 0, 3.2, dt);
    this.pop = approach(this.pop, 0, 7, dt);
    // Keep the old numbers while they fade out.
    if (!visible) return;

    const { multiplier, streak } = state;
    this.multiplier = `x${Number.isFinite(multiplier) ? multiplier : 1}`;
    this.streak = streak > 0 ? `STREAK ${streak}` : '';
    this.frozen = state.freezeMs > 0;
    this.limit = this.frozen
      ? `FREEZE ${(state.freezeMs / 1000).toFixed(1)}`
      : `${(state.limitMs / 1000).toFixed(2)} s`;
    this.color =
      state.fever.active || multiplier >= TOP_MULTIPLIER
        ? GOLD
        : multiplier > 1
          ? getStage(state.stageIndex).palette.accent
          : GREY;
    this.progress = approach(
      this.progress,
      clamp01(state.multiplierProgress || 0),
      14,
      dt
    );
  }

  draw(ctx: Ctx): void {
    if (this.visibility < 0.01 || this.size <= 0) return;
    const { size } = this;
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    this.drawMultiplier(ctx);
    ctx.font = `${Math.round(size * 0.19)}px ${FONTS.display}`;
    this.drawLine(
      ctx,
      this.limit,
      -size * 0.7,
      this.frozen ? ICE : WHITE,
      (this.frozen ? 0.85 : 0.6) + 0.3 * this.flashLevel
    );
    this.drawLine(ctx, this.streak, size * 0.42, WHITE, 0.72);
    ctx.restore();
  }

  /** The number fills from its foot, and is full at the next multiplier. */
  private drawMultiplier(ctx: Ctx): void {
    const { size, multiplier } = this;
    const digits = size * DIGIT_HEIGHT;
    const scale = 1 + 0.12 * this.pop;
    ctx.save();
    ctx.translate(0, -size * 0.14);
    ctx.scale(scale, scale);
    ctx.font = `${size}px ${FONTS.display}`;
    ctx.fillStyle = this.color;
    ctx.strokeStyle = this.color;
    setAlpha(ctx, 0.2 * this.visibility);
    ctx.fillText(multiplier, 0, 0);
    setAlpha(ctx, 0.65 * this.visibility);
    ctx.lineWidth = Math.max(2, size * 0.014);
    ctx.strokeText(multiplier, 0, 0);
    ctx.beginPath();
    ctx.rect(-size * 2, digits * (0.5 - this.progress), size * 4, digits);
    ctx.clip();
    setAlpha(ctx, 0.36 * this.visibility);
    ctx.fillText(multiplier, 0, 0);
    ctx.restore();
  }

  private drawLine(
    ctx: Ctx,
    text: string,
    y: number,
    color: string,
    alpha: number
  ): void {
    if (text === '') return;
    setAlpha(ctx, 0.5 * alpha * this.visibility);
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(3, this.size * 0.016);
    ctx.strokeText(text, 0, y);
    setAlpha(ctx, alpha * this.visibility);
    ctx.fillStyle = color;
    ctx.fillText(text, 0, y);
  }
}
