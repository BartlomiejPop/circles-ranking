import { CONFIG, FONTS } from '../../core/config';
import type { GameState, Insets } from '../../core/types';
import { GOLD, INK } from '../color';
import { pixelRatio } from '../pixelRatio';
import { paintSprite, setAlpha, type Sprite } from './canvas';
import { approach, clamp01 } from './math';

type Ctx = CanvasRenderingContext2D;

const CHARGE_COLOR = '#ff6a5e';
const GAP_PX = 3;
/** Widths of the soft light around the meter, in meter widths. */
const GLOW = [1.7, 2.6, 3.5];
const CORE = 0.7;
/** How far the light goes from the middle of the line, in meter widths. */
const REACH = 3.5 / 2;
const QUARTER = Math.PI / 2;
/** Length of a straight side in the small picture, in pixels. */
const SIDE = 2;
/** Steps of an end that goes around a corner, about 3 pixels each. */
const BEND_STEPS = 24;

/** The left half of the frame, in pixels of the canvas. */
interface Half {
  canvasWidth: number;
  band: number;
  /** The middle of the line. */
  left: number;
  top: number;
  bottom: number;
  corner: number;
  /** Whole pixels, so that the parts meet with no gap. */
  reach: number;
  x0: number;
  x1: number;
  topY0: number;
  topY1: number;
  footY0: number;
  footY1: number;
}

/**
 * The frame around the playfield. It fills from the bottom while the fever
 * charges, and empties while the fever runs.
 * The player sees it from the corner of the eye.
 *
 * Long wide lines with round corners are very slow on a phone. So the frame is
 * made of small pictures: one of the full frame with sides that stretch, and
 * one of each end.
 */
export class MeterFrame {
  private left = 0;
  private top = 0;
  private right = 0;
  private bottom = 0;
  private band = 0;
  private half: Half | null = null;
  private readonly pictures = new Map<string, Sprite>();
  private visibility = 0;
  private level = 0;
  private fever = false;
  private feverText = '';

  resize(width: number, height: number, insets: Insets): void {
    this.band = Math.min(Math.max(Math.min(width, height) * 0.026, 9), 20);
    const edge = this.band / 2 + GAP_PX;
    this.left = edge;
    this.right = width - edge;
    this.top = insets.top + this.band / 2;
    this.bottom = height - edge;
    this.half = this.measure(width, height);
    this.pictures.clear();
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
  }

  draw(ctx: Ctx): void {
    if (this.visibility < 0.01 || !this.half) return;
    ctx.save();
    // A round end would show a dot at zero.
    if (this.level >= 0.01) this.drawMeter(ctx, this.half);
    if (this.feverText !== '') this.drawFeverText(ctx);
    ctx.restore();
  }

  private measure(width: number, height: number): Half | null {
    const shortSide = Math.min(this.right - this.left, this.bottom - this.top);
    if (!(shortSide > this.band * 5)) return null;
    const ratio = pixelRatio();
    const band = this.band * ratio;
    const left = this.left * ratio;
    const top = this.top * ratio;
    const bottom = this.bottom * ratio;
    const corner = band * 2.4;
    const reach = Math.ceil(band * REACH) + 1;
    return {
      canvasWidth: Math.round(width * ratio),
      band,
      left,
      top,
      bottom,
      corner,
      reach,
      x0: Math.max(Math.floor(left) - reach, 0),
      x1: Math.ceil(left + corner),
      topY0: Math.max(Math.floor(top) - reach, 0),
      topY1: Math.ceil(top + corner),
      footY0: Math.floor(bottom - corner),
      footY1: Math.min(Math.ceil(bottom) + reach, Math.round(height * ratio)),
    };
  }

  private drawMeter(ctx: Ctx, half: Half): void {
    const ratio = pixelRatio();
    const { canvasWidth } = half;
    ctx.scale(1 / ratio, 1 / ratio);
    ctx.save();
    this.drawHalf(ctx, half, Math.ceil(canvasWidth / 2));
    ctx.translate(canvasWidth, 0);
    ctx.scale(-1, 1);
    this.drawHalf(ctx, half, Math.floor(canvasWidth / 2));
    ctx.restore();
    ctx.scale(ratio, ratio);
  }

  /** From the middle of the foot, up the left side, to the middle of the top. */
  private drawHalf(ctx: Ctx, half: Half, middle: number): void {
    const { left, top, bottom, corner, reach, band } = half;
    const { x0, x1, topY0, topY1, footY0, footY1 } = half;
    const picture = this.fullPicture(half);
    /** Copies a part of the picture. A straight part is stretched. */
    const copy = (
      fromX: number,
      fromY: number,
      x: number,
      y: number,
      toX: number,
      toY: number,
      width = toX - x,
      height = toY - y
    ): void => {
      if (toX <= x || toY <= y) return;
      setAlpha(ctx, this.visibility);
      // prettier-ignore
      ctx.drawImage(picture, fromX, fromY, width, height, x, y, toX - x, toY - y);
    };
    /** The round end of the meter, in the part that `copy` leaves out. */
    const end = (
      name: string,
      x: number,
      y: number,
      toX: number,
      toY: number,
      trace: (ctx: Ctx) => void
    ): void => {
      const height = toY - y;
      // The two halves must not cover each other near the middle.
      const width = Math.min(toX, middle) - x;
      if (width <= 0) return;
      const picture = this.picture(name, toX - x, height, ctx => {
        ctx.translate(-x, -y);
        trace(ctx);
      });
      setAlpha(ctx, this.visibility);
      ctx.drawImage(picture, 0, 0, width, height, x, y, width, height);
    };

    const straight = half.canvasWidth / 2 - left - corner;
    const bend = QUARTER * corner;
    const side = bottom - top - 2 * corner;
    const sideX = x1 - x0;
    const sideY = topY1 - topY0;
    const footY = sideY + SIDE;
    let rest = (2 * straight + 2 * bend + side) * this.level;

    const footX = rest < straight ? Math.round(middle - rest) : x1;
    const footEnd = Math.max(footX, x1);
    copy(sideX, footY, footEnd, footY0, middle, footY1, SIDE);
    if (rest < straight) {
      end('foot', footEnd - reach, footY0, footEnd, footY1, ctx => {
        ctx.moveTo(footEnd + band, bottom);
        ctx.lineTo(footEnd, bottom);
      });
      return;
    }
    rest -= straight;

    if (rest < bend) {
      const step = Math.round((rest / bend) * BEND_STEPS);
      end(`foot${step}`, x0, footY0 - reach, x1, footY1, ctx => {
        ctx.moveTo(left + corner + band, bottom);
        ctx.arc(
          left + corner,
          bottom - corner,
          corner,
          QUARTER,
          QUARTER * (1 + step / BEND_STEPS)
        );
      });
      return;
    }
    rest -= bend;
    copy(0, footY, x0, footY0, x1, footY1);

    const sideEnd =
      rest < side
        ? Math.min(Math.round(bottom - corner - rest), footY0)
        : topY1;
    const lineEnd = Math.floor(left) + reach;
    copy(0, sideY, x0, sideEnd, lineEnd, footY0, lineEnd - x0, SIDE);
    if (rest < side) {
      end('side', x0, sideEnd - reach, lineEnd, sideEnd, ctx => {
        ctx.moveTo(left, sideEnd + band);
        ctx.lineTo(left, sideEnd);
      });
      return;
    }
    rest -= side;

    if (rest < bend) {
      const step = Math.round((rest / bend) * BEND_STEPS);
      end(`top${step}`, x0, topY0, x1 + reach, topY1, ctx => {
        ctx.moveTo(left, top + corner + band);
        ctx.arc(
          left + corner,
          top + corner,
          corner,
          2 * QUARTER,
          QUARTER * (2 + step / BEND_STEPS)
        );
      });
      return;
    }
    rest -= bend;
    copy(0, 0, x0, topY0, x1, topY1);

    const topEnd = Math.min(
      Math.max(Math.round(left + corner + rest), x1),
      middle
    );
    copy(sideX, 0, x1, topY0, topEnd, topY1, SIDE);
    end('top', topEnd, topY0, topEnd + reach, topY1, ctx => {
      ctx.moveTo(topEnd - band, top);
      ctx.lineTo(topEnd, top);
    });
  }

  /** The full left half with very short sides. */
  private fullPicture(half: Half): Sprite {
    const { x0, x1, topY0, topY1, footY0, footY1, left, top, corner } = half;
    const width = x1 - x0 + SIDE;
    const height = topY1 - topY0 + SIDE + footY1 - footY0;
    return this.picture('full', width, height, ctx => {
      const bottom = half.bottom - (footY0 - topY1 - SIDE);
      const far = x1 + SIDE + half.reach;
      ctx.translate(-x0, -topY0);
      ctx.moveTo(far, bottom);
      ctx.arcTo(left, bottom, left, top, corner);
      ctx.arcTo(left, top, far, top, corner);
      ctx.lineTo(far, top);
    });
  }

  /** Paints a line as light with a bright core, or takes the known picture. */
  private picture(
    name: string,
    width: number,
    height: number,
    trace: (ctx: Ctx) => void
  ): Sprite {
    const color = this.fever ? GOLD : CHARGE_COLOR;
    const key = `${name}|${color}`;
    let picture = this.pictures.get(key);
    if (!picture) {
      picture = paintSprite(width, height, ctx => {
        const band = this.half?.band ?? 0;
        trace(ctx);
        ctx.lineCap = 'round';
        ctx.strokeStyle = color;
        setAlpha(ctx, this.fever ? 0.14 : 0.08);
        for (const part of GLOW) {
          ctx.lineWidth = band * part;
          ctx.stroke();
        }
        setAlpha(ctx, 0.95);
        ctx.lineWidth = band * CORE;
        ctx.stroke();
      });
      this.pictures.set(key, picture);
    }
    return picture;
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
