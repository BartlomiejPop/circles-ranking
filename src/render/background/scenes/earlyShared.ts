import { pixelRatio } from '../../pixelRatio';
import { setAlpha, type Sprite } from '../canvas';
import { fract, lerp, smoothstep, TAU } from '../math';
import { paintSoon } from '../paintQueue';
import { withAlpha } from '../palette';

export type Point = readonly [x: number, y: number];

const CURVE_STEPS = 10;
/** Keeps the memory of the sprites small on a big screen. */
const MAX_LAYER_WIDTH = 2048;
const MAX_FRAME_WIDTH = 420;

/** A number from 0 to 1 that is always the same for the same index. */
export function hash(index: number): number {
  return fract(Math.sin(index * 127.1 + 11.7) * 43758.5453);
}

/** 0 to 1: how far the group `step` (1, 2 or 3) of extra animals came in. */
export function arrival(crowd: number, step: number): number {
  return smoothstep((crowd * 3 - step + 0.85) / 0.75);
}

/** Alpha of ground and animals: solid in normal play, so nothing shows through. */
export function solid(alpha: number): number {
  return alpha * 1.3;
}

/** A canvas that is `width` x `height` CSS pixels large. */
export function createLayer(
  width: number,
  height: number,
  paint: (ctx: CanvasRenderingContext2D) => void
): Sprite {
  const scale = Math.min(pixelRatio(), MAX_LAYER_WIDTH / Math.max(width, 1));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(Math.ceil(width * scale), 1);
  canvas.height = Math.max(Math.ceil(height * scale), 1);
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.scale(canvas.width / width, canvas.height / height);
    paintSoon(canvas, () => paint(ctx));
  }
  return canvas;
}

export function verticalGradient(
  ctx: CanvasRenderingContext2D,
  top: number,
  bottom: number,
  from: string,
  to: string
): CanvasGradient {
  const gradient = ctx.createLinearGradient(0, top, 0, bottom);
  gradient.addColorStop(0, from);
  gradient.addColorStop(1, to);
  return gradient;
}

function spline(a: number, b: number, c: number, d: number, t: number): number {
  return (
    b +
    0.5 *
      t *
      (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)))
  );
}

function trace(
  ctx: CanvasRenderingContext2D,
  outline: readonly Point[],
  color: string | CanvasGradient
): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  for (const [x, y] of outline) ctx.lineTo(x, y);
  ctx.closePath();
  ctx.fill();
}

/** Fills a smooth closed shape through the points. */
export function blob(
  ctx: CanvasRenderingContext2D,
  points: readonly Point[],
  color: string | CanvasGradient
): void {
  const outline: Point[] = [];
  const at = (i: number): Point =>
    points[(i + points.length) % points.length] as Point;
  for (let i = 0; i < points.length; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let step = 0; step < CURVE_STEPS; step++) {
      const t = step / CURVE_STEPS;
      outline.push([
        spline(a[0], b[0], c[0], d[0], t),
        spline(a[1], b[1], c[1], d[1], t),
      ]);
    }
  }
  trace(ctx, outline, color);
}

/** Fills a shape with straight edges, such as an ear. */
export function wedge(
  ctx: CanvasRenderingContext2D,
  points: readonly Point[],
  color: string
): void {
  trace(ctx, points, color);
}

/**
 * Fills a limb, a body or a tail: a smooth line with its own half-width at
 * each point. `fur` is the length of the hair; it lies towards the last point,
 * or towards the first one when it is negative.
 */
export function tube(
  ctx: CanvasRenderingContext2D,
  spine: readonly Point[],
  widths: readonly number[],
  color: string | CanvasGradient,
  fur = 0
): void {
  const last = spine.length - 1;
  const at = (i: number): Point =>
    spine[Math.min(Math.max(i, 0), last)] as Point;
  const widthAt = (i: number): number =>
    widths[Math.min(Math.max(i, 0), last)] ?? 1;
  const total = last * CURVE_STEPS;
  const line: [x: number, y: number, half: number][] = [];
  for (let step = 0; step <= total; step++) {
    const i = Math.min(Math.floor(step / CURVE_STEPS), last - 1);
    const t = step / CURVE_STEPS - i;
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    line.push([
      spline(a[0], b[0], c[0], d[0], t),
      spline(a[1], b[1], c[1], d[1], t),
      Math.max(
        spline(widthAt(i - 1), widthAt(i), widthAt(i + 1), widthAt(i + 2), t),
        0.2
      ),
    ]);
  }
  const left: Point[] = [];
  const right: Point[] = [];
  const lean = Math.sign(fur);
  let angle = 0;
  const cap = (
    from: number,
    x: number,
    y: number,
    half: number,
    hair: number
  ): Point[] =>
    Array.from({ length: 7 }, (_, i) => {
      const turn = from + (Math.PI * (i + 1)) / 8;
      const far = half + (i % 2 ? 0 : hair * (0.7 + hash(i)));
      return [x + Math.cos(turn) * far, y + Math.sin(turn) * far];
    });
  let startCap: Point[] = [];
  line.forEach(([x, y, half], i) => {
    const before = line[Math.max(i - 1, 0)]!;
    const after = line[Math.min(i + 1, total)]!;
    angle = Math.atan2(after[1] - before[1], after[0] - before[0]);
    if (i === 0)
      startCap = cap(angle + Math.PI / 2, x, y, half, Math.max(-fur, 0));
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    for (const side of [-1, 1]) {
      const hair = i % 2 === 1 ? Math.abs(fur) * (0.5 + hash(i * 2 + side)) : 0;
      const out = (half + hair * 0.6) * side;
      (side < 0 ? left : right).push([
        x - sin * out + cos * hair * lean,
        y + cos * out + sin * hair * lean,
      ]);
    }
  });
  const [endX, endY, endHalf] = line[total]!;
  const endCap = cap(
    angle - Math.PI / 2,
    endX,
    endY,
    endHalf,
    Math.max(fur, 0)
  );
  trace(ctx, [...left, ...endCap, ...right.reverse(), ...startCap], color);
}

/** The knee between two joints. `bend` is 1 or -1: the side it points to. */
export function knee(
  from: Point,
  to: Point,
  upper: number,
  lower: number,
  bend: number
): Point {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const distance = Math.max(Math.hypot(dx, dy), 0.01);
  const reach = Math.min(
    Math.max(distance, Math.abs(upper - lower) + 0.01),
    upper + lower
  );
  const along = (upper * upper - lower * lower + reach * reach) / (2 * reach);
  const off = Math.sqrt(Math.max(upper * upper - along * along, 0)) * bend;
  const ux = dx / distance;
  const uy = dy / distance;
  return [from[0] + ux * along + uy * off, from[1] + uy * along - ux * off];
}

/** Where a paw is in a step. It touches the ground at 0 and leaves at `duty`. */
export function pawStep(
  phase: number,
  duty: number,
  stride: number,
  lift: number
): Point {
  const p = fract(phase);
  if (p < duty) return [stride * (0.5 - p / duty), 0];
  const swing = (p - duty) / (1 - duty);
  return [
    stride * (0.5 - Math.cos(Math.PI * swing) * 0.5 - 0.5),
    -lift * Math.sin(Math.PI * swing),
  ];
}

interface FlipbookOptions {
  frames: number;
  /** The space around the origin that the animal needs, in its own units. */
  box: readonly [left: number, top: number, right: number, bottom: number];
  /** Colour of the light on the top edges. */
  rim: string;
  rimAlpha: number;
  /** Colour of the shade at the feet. */
  shade: string;
  paint: (ctx: CanvasRenderingContext2D, phase: number) => void;
}

/**
 * The frames of one looped motion, each painted when it is first needed. The
 * parts of an animal overlap, so only a finished picture can be transparent.
 */
export class Flipbook {
  private readonly pages: (Sprite | undefined)[] = [];
  private unit = 1;

  constructor(private readonly options: FlipbookOptions) {}

  /** `unit` is the largest size of one animal unit in CSS pixels. */
  resize(unit: number): void {
    if (unit === this.unit) return;
    this.unit = unit;
    this.pages.length = 0;
  }

  /** The caller sets the alpha. `unit` can be smaller than in `resize`. */
  draw(
    ctx: CanvasRenderingContext2D,
    phase: number,
    x: number,
    y: number,
    unit: number,
    flip = false,
    angle = 0
  ): void {
    const { frames, box } = this.options;
    const index = Math.floor(fract(phase) * frames) % frames;
    const page = (this.pages[index] ??= this.paintPage(index / frames));
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(flip ? -unit : unit, unit);
    ctx.drawImage(page, box[0], box[1], box[2] - box[0], box[3] - box[1]);
    ctx.restore();
  }

  private paintPage(phase: number): Sprite {
    const { box, paint, rim, rimAlpha, shade } = this.options;
    const [left, top, right, bottom] = box;
    const width = right - left;
    const height = bottom - top;
    const scale = Math.min(this.unit * pixelRatio(), MAX_FRAME_WIDTH / width);
    const make = (draw: (ctx: CanvasRenderingContext2D) => void): Sprite => {
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(Math.ceil(width * scale), 1);
      canvas.height = Math.max(Math.ceil(height * scale), 1);
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.scale(canvas.width / width, canvas.height / height);
        ctx.translate(-left, -top);
        draw(ctx);
      }
      return canvas;
    };
    const body = make(ctx => {
      paint(ctx, phase);
      ctx.globalCompositeOperation = 'source-atop';
      ctx.fillStyle = verticalGradient(
        ctx,
        top * 0.6,
        0,
        withAlpha(shade, 0),
        withAlpha(shade, 0.6)
      );
      ctx.fillRect(left, top, width, height);
    });
    const light = make(ctx => {
      ctx.drawImage(body, left, top, width, height);
      ctx.globalCompositeOperation = 'destination-out';
      ctx.drawImage(body, left - 0.5, top + 1.3, width, height);
      ctx.globalCompositeOperation = 'source-in';
      // Thin legs would be all light, so it fades towards the feet.
      ctx.fillStyle = verticalGradient(
        ctx,
        top * 0.5,
        0,
        rim,
        withAlpha(rim, 0.25)
      );
      ctx.fillRect(left, top, width, height);
    });
    const page = make(ctx => {
      ctx.drawImage(body, left, top, width, height);
      setAlpha(ctx, rimAlpha);
      ctx.drawImage(light, left, top, width, height);
    });
    // Safari on a phone frees canvas memory late, and it has a hard limit.
    body.width = 0;
    light.width = 0;
    return page;
  }
}

/** Draws a layer that repeats from left to right, moved by `offset` pixels. */
export function drawScrolling(
  ctx: CanvasRenderingContext2D,
  layer: Sprite,
  offset: number,
  y: number,
  width: number,
  height: number
): void {
  const x = -fract(offset / width) * width;
  ctx.drawImage(layer, x, y, width + 1, height);
  ctx.drawImage(layer, x + width, y, width + 1, height);
}

/** A part of a scrolling layer that is not empty, in CSS pixels. */
export interface Part {
  from: number;
  to: number;
  top: number;
  bottom: number;
}

/**
 * Like `drawScrolling`, but only for the given parts, above the line `bottom`.
 * A phone pays for empty pixels too. A part can go over the end of the layer.
 */
export function drawScrollingParts(
  ctx: CanvasRenderingContext2D,
  layer: Sprite,
  parts: readonly Part[],
  offset: number,
  bottom: number,
  width: number,
  height: number
): void {
  const ratio = pixelRatio();
  if (layer.height !== Math.ceil(height * ratio)) {
    // The pixels do not match, so a cut could show as a thin line.
    drawScrolling(ctx, layer, offset, 0, width, height);
    return;
  }
  const scroll = fract(offset / width) * width;
  const stretch = (width + 1) / width;
  for (const part of parts) {
    const top = Math.round(part.top * ratio);
    const rows = Math.round(Math.min(part.bottom, bottom) * ratio) - top;
    if (rows <= 0) continue;
    for (const tile of [-1, 0, 1]) {
      const from = Math.max(part.from + tile * width, 0);
      const to = Math.min(part.to + tile * width, width);
      if (to <= from) continue;
      for (const shift of [0, width]) {
        const x = from * stretch - scroll + shift;
        const wide = (to - from) * stretch;
        if (x >= width || x + wide <= 0) continue;
        ctx.drawImage(
          layer,
          (from / width) * layer.width,
          top,
          ((to - from) / width) * layer.width,
          rows,
          x,
          top / ratio,
          wide,
          rows / ratio
        );
      }
    }
  }
}

/** A slow wave between 0 and 1. */
export function wave(time: number, seconds: number, phase = 0): number {
  return 0.5 + 0.5 * Math.sin((time / seconds) * TAU + phase);
}

export function mixPoint(a: Point, b: Point, t: number): Point {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
}
