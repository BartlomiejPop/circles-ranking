import { FONTS } from '../../core/config';
import { totalMultiplier } from '../../core/scoring';
import { getStage } from '../../core/stages';
import type { GameState, Insets } from '../../core/types';
import { GOLD, GREY, ICE, INK, VIOLET, WHITE } from '../color';
import { drawIcon } from '../icons';
import { setAlpha } from './canvas';
import { approach, clamp01 } from './math';

type Ctx = CanvasRenderingContext2D;

const TOP_MULTIPLIER = 5;
/** The height of the digits in the display font, as a part of its size. */
const DIGIT_HEIGHT = 0.76;
/** The size of the multiplier, as a part of the size of the timer. */
const MULTIPLIER_SIZE = 0.46;
/** Faint, so that the fast digits do not distract the player. */
const TIMER_ALPHA = 0.2;
/** Stronger, because the ice makes the background bright. */
const FREEZE_ALPHA = 0.32;
/** The widest timer, as a part of the width of the canvas. */
const TIMER_WIDTH = 0.86;
/** The timer counts in these steps, so that its last digit is always 0. */
const TIMER_STEP_MS = 10;
/** Half of the height of the shield, as a part of the size of the timer. */
const SHIELD_SIZE = 0.115;
const SHIELD_BREAK_SECONDS = 0.7;

/** Rounds up, so that 0 shows only when no time is left. */
const shownMs = (ms: number): number =>
  Math.max(Math.ceil(ms / TIMER_STEP_MS) || 0, 0) * TIMER_STEP_MS;

/**
 * The big numbers behind the circles, for a player who looks only at the
 * playfield: the time left for the circle, and above it the multiplier with
 * the sign of a shield.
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
  private timer = '';
  private color: string = GREY;
  private frozen = false;
  /** The most digits that the timer can have now. */
  private digits = 3;
  private shield = 0;
  private breakAge = SHIELD_BREAK_SECONDS;
  private cellFont = '';
  private cell = 0;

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

  /** For a used shield. */
  breakShield(): void {
    this.shield = 0;
    this.breakAge = 0;
  }

  reset(): void {
    this.shield = 0;
    this.breakAge = SHIELD_BREAK_SECONDS;
  }

  update(state: GameState, dt: number): void {
    const visible = state.phase === 'ready' || state.phase === 'playing';
    this.visibility = approach(this.visibility, visible ? 1 : 0, 6, dt);
    this.flashLevel = approach(this.flashLevel, 0, 3.2, dt);
    this.pop = approach(this.pop, 0, 7, dt);
    this.breakAge = Math.min(this.breakAge + dt, SHIELD_BREAK_SECONDS);
    // Keep the old numbers while they fade out.
    if (!visible) return;

    const { multiplier } = state;
    this.multiplier = `x${totalMultiplier(state) || 1}`;
    this.frozen = state.freezeMs > 0;
    this.timer = this.frozen
      ? (state.freezeMs / 1000).toFixed(1)
      : String(shownMs(state.timeLeftMs));
    this.digits = shownMs(state.limitMs) >= 1000 ? 4 : 3;
    this.shield = approach(this.shield, state.shields > 0 ? 1 : 0, 11, dt);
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
    this.drawTimer(ctx);
    if (this.frozen) this.drawFreezeWord(ctx);
    ctx.translate(0, -size * 0.7);
    this.drawMultiplier(ctx);
    this.drawShield(ctx);
    ctx.restore();
  }

  /** Each digit has its own cell, so that the number does not shake. */
  private drawTimer(ctx: Ctx): void {
    const { size, timer } = this;
    ctx.save();
    ctx.font = `${size}px ${FONTS.display}`;
    const cell = this.measureCell(ctx);
    const widest = cell * this.digits;
    const fit = Math.min((this.x * 2 * TIMER_WIDTH) / widest, 1);
    const scale = fit * (1 + 0.08 * this.flashLevel);
    ctx.scale(scale, scale);
    ctx.fillStyle = this.frozen ? ICE : WHITE;
    const alpha = this.frozen ? FREEZE_ALPHA : TIMER_ALPHA;
    setAlpha(ctx, alpha * this.visibility);
    if (this.frozen) {
      ctx.fillText(timer, 0, 0);
    } else {
      const first = (-cell * (timer.length - 1)) / 2;
      for (let i = 0; i < timer.length; i++) {
        ctx.fillText(timer.charAt(i), first + i * cell, 0);
      }
    }
    ctx.restore();
  }

  private measureCell(ctx: Ctx): number {
    // The width changes when the font comes late, so the key holds a sample.
    const key = `${ctx.font} ${ctx.measureText('0').width}`;
    if (key !== this.cellFont) {
      this.cellFont = key;
      const widths = [...'0123456789'].map(d => ctx.measureText(d).width);
      this.cell = Math.max(...widths, 1) * 1.02;
    }
    return this.cell;
  }

  /** Is full at the next multiplier. */
  private drawMultiplier(ctx: Ctx): void {
    const { color, multiplier: text } = this;
    const size = this.size * MULTIPLIER_SIZE;
    const height = size * DIGIT_HEIGHT;
    const scale = 1 + 0.2 * this.pop;
    ctx.save();
    ctx.scale(scale, scale);
    ctx.font = `${Math.round(size)}px ${FONTS.display}`;
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    setAlpha(ctx, 0.2 * this.visibility);
    ctx.fillText(text, 0, 0);
    setAlpha(ctx, 0.65 * this.visibility);
    ctx.lineWidth = Math.max(2, size * 0.014);
    ctx.strokeText(text, 0, 0);
    ctx.beginPath();
    ctx.rect(-size * 2, height * (0.5 - this.progress), size * 4, height);
    ctx.clip();
    setAlpha(ctx, 0.36 * this.visibility);
    ctx.fillText(text, 0, 0);
    ctx.restore();
  }

  /** At the right of the multiplier. A used shield splits and falls. */
  private drawShield(ctx: Ctx): void {
    const broken = this.breakAge < SHIELD_BREAK_SECONDS;
    if (!broken && this.shield < 0.01) return;
    const size = this.size * SHIELD_SIZE;
    ctx.save();
    ctx.font = `${Math.round(this.size * MULTIPLIER_SIZE)}px ${FONTS.display}`;
    const textWidth = ctx.measureText(this.multiplier).width;
    ctx.translate(textWidth / 2 + this.size * 0.095 + size, 0);
    if (broken) {
      const t = this.breakAge / SHIELD_BREAK_SECONDS;
      setAlpha(ctx, 0.95 * (1 - t) * this.visibility);
      this.drawShieldHalf(ctx, size, t, -1);
      this.drawShieldHalf(ctx, size, t, 1);
    } else {
      const scale = 1.5 - 0.5 * this.shield;
      ctx.scale(scale, scale);
      setAlpha(ctx, 0.8 * this.shield * this.visibility);
      drawIcon(ctx, 'shield', size, VIOLET);
    }
    ctx.restore();
  }

  private drawShieldHalf(ctx: Ctx, size: number, t: number, side: 1 | -1) {
    ctx.save();
    ctx.translate(side * t * size * 1.3, t * t * size * 2.4);
    ctx.rotate(side * t * 0.7);
    ctx.beginPath();
    ctx.moveTo(0, -size * 1.3);
    for (let i = 0; i <= 6; i++) {
      const crack = size * (i % 2 ? 0.14 : -0.14);
      ctx.lineTo(crack, size * (i * 0.38 - 1.1));
    }
    ctx.lineTo(side * size * 2, size * 1.3);
    ctx.lineTo(side * size * 2, -size * 1.3);
    ctx.closePath();
    ctx.clip();
    drawIcon(ctx, 'shield', size, VIOLET);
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
