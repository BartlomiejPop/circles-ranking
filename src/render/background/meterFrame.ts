import { CONFIG, FONTS } from '../../core/config';
import type { GameState, Insets } from '../../core/types';
import { GOLD, INK, VIOLET } from '../color';
import { drawIcon } from '../icons';
import { setAlpha } from './canvas';
import { approach, clamp01 } from './math';

type Ctx = CanvasRenderingContext2D;

const CHARGE_COLOR = '#ff6a5e';
const GAP_PX = 3;
/** Widths of the soft light around the meter, in meter widths. */
const GLOW = [1.7, 2.6, 3.5];

/**
 * The frame around the playfield. It fills from the bottom while the fever
 * charges, and empties while the fever runs. A second line means a shield.
 * The player sees it from the corner of the eye.
 */
export class MeterFrame {
  private left = 0;
  private top = 0;
  private right = 0;
  private bottom = 0;
  private band = 0;
  private corner = 0;
  private visibility = 0;
  private level = 0;
  private fever = false;
  private feverText = '';
  private shield = 0;

  resize(width: number, height: number, insets: Insets): void {
    this.band = Math.min(Math.max(Math.min(width, height) * 0.026, 9), 20);
    const edge = this.band / 2 + GAP_PX;
    this.left = edge;
    this.right = width - edge;
    this.top = insets.top + this.band / 2;
    this.bottom = height - edge;
    const shortSide = Math.min(this.right - this.left, this.bottom - this.top);
    this.corner = Math.min(this.band * 2.4, shortSide / 2);
  }

  update(state: GameState, dt: number): void {
    const visible = state.phase === 'ready' || state.phase === 'playing';
    this.visibility = approach(this.visibility, visible ? 1 : 0, 6, dt);
    if (!visible) return;
    const { active, charge, remainingMs } = state.fever;
    this.fever = active;
    this.feverText = active ? `FEVER ${(remainingMs / 1000).toFixed(1)}` : '';
    const level = active ? remainingMs / CONFIG.fever.durationMs : charge;
    this.level = approach(this.level, clamp01(level || 0), 12, dt);
    this.shield = approach(this.shield, state.shields > 0 ? 1 : 0, 9, dt);
  }

  draw(ctx: Ctx): void {
    if (this.visibility < 0.01 || this.corner <= 0) return;
    ctx.save();
    this.drawMeter(ctx);
    if (this.shield > 0.01) this.drawShield(ctx);
    if (this.feverText !== '') this.drawFeverText(ctx);
    ctx.restore();
  }

  private drawMeter(ctx: Ctx): void {
    const { band, corner } = this;
    const length =
      this.right -
      this.left +
      (this.bottom - this.top) +
      (Math.PI - 4) * corner;
    this.traceHalves(ctx);
    ctx.lineCap = 'round';
    ctx.strokeStyle = INK;
    ctx.lineWidth = band;
    setAlpha(ctx, 0.5 * this.visibility);
    ctx.stroke();
    // A round cap would show a dot at zero.
    if (this.level < 0.01) return;
    ctx.setLineDash([length * this.level, length * 2]);
    ctx.strokeStyle = this.fever ? GOLD : CHARGE_COLOR;
    setAlpha(ctx, (this.fever ? 0.14 : 0.08) * this.visibility);
    for (const width of GLOW) {
      ctx.lineWidth = band * width;
      ctx.stroke();
    }
    ctx.lineWidth = band * 0.7;
    setAlpha(ctx, 0.95 * this.visibility);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  /** Two lines from the middle of the foot to the middle of the top. */
  private traceHalves(ctx: Ctx): void {
    const { top, bottom, corner } = this;
    const middle = (this.left + this.right) / 2;
    ctx.beginPath();
    for (const side of [this.left, this.right]) {
      ctx.moveTo(middle, bottom);
      ctx.arcTo(side, bottom, side, top, corner);
      ctx.arcTo(side, top, middle, top, corner);
      ctx.lineTo(middle, top);
    }
  }

  private drawShield(ctx: Ctx): void {
    const { band } = this;
    const inset = band + GAP_PX;
    const x = this.left + inset;
    const y = this.top + inset;
    const alpha = this.shield * this.visibility;
    ctx.beginPath();
    ctx.roundRect(
      x,
      y,
      Math.max(this.right - inset - x, 0),
      Math.max(this.bottom - inset - y, 0),
      Math.max(this.corner - inset / 2, 0)
    );
    ctx.strokeStyle = VIOLET;
    ctx.lineWidth = Math.max(3, band * 0.28);
    setAlpha(ctx, 0.9 * alpha);
    ctx.stroke();

    const size = band * 1.8;
    ctx.save();
    ctx.translate(
      (this.left + this.right) / 2,
      this.bottom - inset - size * 1.5
    );
    setAlpha(ctx, 0.75 * alpha);
    drawIcon(ctx, 'shield', size, VIOLET);
    ctx.restore();
  }

  private drawFeverText(ctx: Ctx): void {
    const size = this.band * 2.6;
    const x = (this.left + this.right) / 2;
    const y = this.top + this.band * 2.2 + size / 2;
    ctx.font = `${Math.round(size)}px ${FONTS.display}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 4;
    ctx.strokeStyle = INK;
    setAlpha(ctx, 0.5 * this.visibility);
    ctx.strokeText(this.feverText, x, y);
    ctx.fillStyle = GOLD;
    setAlpha(ctx, 0.95 * this.visibility);
    ctx.fillText(this.feverText, x, y);
  }
}
