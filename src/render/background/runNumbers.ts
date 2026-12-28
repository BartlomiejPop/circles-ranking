import { FONTS } from '../../core/config';
import { totalMultiplier } from '../../core/scoring';
import { getStage } from '../../core/stages';
import type { GameState, Insets } from '../../core/types';
import { GOLD, GREY, ICE, INK, WHITE } from '../color';
import { setAlpha } from './canvas';
import { approach, clamp01 } from './math';

type Ctx = CanvasRenderingContext2D;

const TOP_MULTIPLIER = 5;
/** The height of the digits in the display font, as a part of its size. */
const DIGIT_HEIGHT = 0.76;
/** The size of the multiplier, as a part of the size of the timer. */
const MULTIPLIER_SIZE = 0.46;

interface Digits {
  text: string;
  y: number;
  size: number;
  color: string;
  /** 0 to 1, from the foot of the digits. */
  fill: number;
  scale: number;
}

/**
 * The big numbers behind the circles, for a player who looks only at the
 * playfield: the timer, and the multiplier above it.
 */
export class RunNumbers {
  private x = 0;
  private y = 0;
  private size = 0;
  private visibility = 0;
  private progress = 0;
  private timeLeft = 1;
  private pop = 0;
  private flashLevel = 0;
  private multiplier = '';
  private timer = '';
  private color: string = GREY;
  private frozen = false;

  resize(width: number, height: number, insets: Insets): void {
    const room = Math.max(height - insets.top, 0);
    this.size = Math.round(Math.min(width * 0.3, room * 0.34));
    this.x = width / 2;
    this.y = insets.top + room * 0.55;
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

    const { multiplier } = state;
    this.multiplier = `x${totalMultiplier(state) || 1}`;
    this.frozen = state.freezeMs > 0;
    this.timer = this.frozen
      ? (state.freezeMs / 1000).toFixed(1)
      : (state.limitMs / 1000).toFixed(2);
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
    this.timeLeft = approach(
      this.timeLeft,
      clamp01(state.timeLeftMs / state.limitMs || 0),
      30,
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
    // Drains with the time for the circle.
    this.drawDigits(ctx, {
      text: this.timer,
      y: 0,
      size,
      color: this.frozen ? ICE : WHITE,
      fill: this.timeLeft,
      scale: 1 + 0.08 * this.flashLevel,
    });
    // Is full at the next multiplier.
    this.drawDigits(ctx, {
      text: this.multiplier,
      y: -size * 0.7,
      size: size * MULTIPLIER_SIZE,
      color: this.color,
      fill: this.progress,
      scale: 1 + 0.2 * this.pop,
    });
    if (this.frozen) this.drawFreezeWord(ctx);
    ctx.restore();
  }

  private drawDigits(ctx: Ctx, digits: Digits): void {
    const { text, size, color } = digits;
    const height = size * DIGIT_HEIGHT;
    ctx.save();
    ctx.translate(0, digits.y);
    ctx.scale(digits.scale, digits.scale);
    ctx.font = `${Math.round(size)}px ${FONTS.display}`;
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    setAlpha(ctx, 0.2 * this.visibility);
    ctx.fillText(text, 0, 0);
    setAlpha(ctx, 0.65 * this.visibility);
    ctx.lineWidth = Math.max(2, size * 0.014);
    ctx.strokeText(text, 0, 0);
    ctx.beginPath();
    ctx.rect(-size * 2, height * (0.5 - digits.fill), size * 4, height);
    ctx.clip();
    setAlpha(ctx, 0.36 * this.visibility);
    ctx.fillText(text, 0, 0);
    ctx.restore();
  }

  private drawFreezeWord(ctx: Ctx): void {
    const y = this.size * 0.56;
    ctx.font = `${Math.round(this.size * 0.2)}px ${FONTS.display}`;
    setAlpha(ctx, 0.42 * this.visibility);
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(3, this.size * 0.016);
    ctx.strokeText('FREEZE', 0, y);
    setAlpha(ctx, 0.85 * this.visibility);
    ctx.fillStyle = ICE;
    ctx.fillText('FREEZE', 0, y);
  }
}
