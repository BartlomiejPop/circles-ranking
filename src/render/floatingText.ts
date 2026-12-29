import { FONTS } from '../core/config';
import { INK, withAlpha } from './color';
import { approach, clamp, easeOutBack, easeOutCubic } from './math';

const MAX_TEXTS = 24;
const POP_MS = 150;
const MAX_LIFE_MS = 800;
/** The alpha of a text that is over the target. */
const DIMMED = 0.35;
const OUTLINE = withAlpha(INK, 0.7);

/** The round place that a text must not hide. */
export interface KeepClear {
  x: number;
  y: number;
  radius: number;
}

export interface FloatingText {
  text: string;
  x: number;
  y: number;
  size: number;
  color: string;
  lifeMs?: number;
  /** How far the text goes up, in pixels. */
  rise?: number;
  font?: 'display' | 'body';
}

interface LiveText {
  text: string;
  x: number;
  y: number;
  color: string;
  font: string;
  outline: number;
  halfWidth: number;
  halfHeight: number;
  lifeMs: number;
  rise: number;
  ageMs: number;
  /** Where the text is now. */
  nowX: number;
  nowY: number;
  dim: number;
}

export class FloatingTexts {
  private texts: LiveText[] = [];

  add(options: FloatingText): void {
    if (this.texts.length >= MAX_TEXTS) this.texts.shift();
    const { text, x, y, color, rise = 46 } = options;
    const size = Math.round(options.size);
    const isDisplay = (options.font ?? 'display') === 'display';
    this.texts.push({
      text,
      x,
      y,
      color,
      font: isDisplay
        ? `${size}px ${FONTS.display}`
        : `800 ${size}px ${FONTS.body}`,
      outline: size * 0.18,
      // An estimate is enough to keep the text on the screen.
      halfWidth: text.length * size * 0.4,
      halfHeight: size * 0.7,
      lifeMs: Math.min(options.lifeMs ?? 750, MAX_LIFE_MS),
      rise,
      ageMs: 0,
      nowX: x,
      nowY: y,
      dim: 1,
    });
  }

  clear(): void {
    this.texts.length = 0;
  }

  update(
    dtMs: number,
    width: number,
    height: number,
    keepClear: KeepClear | null
  ): void {
    if (this.texts.length === 0) return;
    for (const text of this.texts) {
      const isNew = text.ageMs === 0;
      text.ageMs += dtMs;
      const rise =
        text.rise * easeOutCubic(Math.min(1, text.ageMs / text.lifeMs));
      text.nowX = keepInside(text.x, text.halfWidth, width);
      text.nowY = keepInside(text.y - rise, text.halfHeight, height);
      const goal = keepClear && covers(text, keepClear) ? DIMMED : 1;
      text.dim = isNew ? goal : approach(text.dim, goal, dtMs, 50);
    }
    this.texts = this.texts.filter(text => text.ageMs < text.lifeMs);
  }

  draw(ctx: CanvasRenderingContext2D): void {
    if (this.texts.length === 0) return;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = OUTLINE;
    for (const item of this.texts) {
      const t = item.ageMs / item.lifeMs;
      const grown = 0.5 + 0.5 * easeOutBack(Math.min(1, item.ageMs / POP_MS));
      // The browser keeps the letters of each size, so use few sizes.
      const pop = Math.round(grown * 20) / 20;
      ctx.save();
      ctx.translate(item.nowX, item.nowY);
      // A scale keeps the font string the same, so the browser parses it once.
      ctx.scale(pop, pop);
      ctx.globalAlpha = Math.min(1, (1 - t) * 2.5) * item.dim;
      ctx.font = item.font;
      ctx.lineWidth = item.outline;
      ctx.strokeText(item.text, 0, 0);
      ctx.fillStyle = item.color;
      ctx.fillText(item.text, 0, 0);
      ctx.restore();
    }
    ctx.restore();
  }
}

/** True when the box of the text touches the circle. */
function covers(text: LiveText, { x, y, radius }: KeepClear): boolean {
  const dx = Math.max(0, Math.abs(x - text.nowX) - text.halfWidth);
  const dy = Math.max(0, Math.abs(y - text.nowY) - text.halfHeight);
  return dx * dx + dy * dy < radius * radius;
}

function keepInside(value: number, half: number, size: number): number {
  return size > half * 2 ? clamp(value, half, size - half) : size / 2;
}
