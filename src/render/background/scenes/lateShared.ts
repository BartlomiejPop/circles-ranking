import { pixelRatio } from '../../pixelRatio';
import { setAlpha, type Sprite } from '../canvas';
import { clamp01, fract, lerp, random, smoothstep } from '../math';
import { paintSoon } from '../paintQueue';
import { PoseTimer } from '../poseTimer';
import { withAlpha } from '../palette';

/** `sharp` makes a corner in an outline that is smooth in all other points. */
export type Point = readonly [x: number, y: number, sharp?: 1];

const MAX_BAKED_PIXELS = 4_000_000;

/** Paints once, in CSS pixels, with enough real pixels for a sharp edge. */
export function bake(
  width: number,
  height: number,
  paint: (ctx: CanvasRenderingContext2D) => void
): Sprite {
  const canvas = document.createElement('canvas');
  const area = Math.max(width * height, 1);
  const ratio = Math.min(pixelRatio(), Math.sqrt(MAX_BAKED_PIXELS / area));
  canvas.width = Math.max(Math.ceil(width * ratio), 1);
  canvas.height = Math.max(Math.ceil(height * ratio), 1);
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.scale(ratio, ratio);
    paintSoon(canvas, () => paint(ctx));
  }
  return canvas;
}

/**
 * Alpha for things that hide what is behind them. The brightness of the scene
 * is a bit below 1 in normal play, and an animal must not look like glass.
 */
export function solid(alpha: number): number {
  return clamp01(alpha * 1.3);
}

/** 0 to 1: a guest of the scene that is fully here when `crowd` is at `full`. */
export function arrive(crowd: number, full: number): number {
  return smoothstep((crowd - full + 0.2) / 0.18);
}

/**
 * The points in clockwise order. Shapes of one path that overlap must turn the
 * same way, or the overlap becomes a hole.
 */
function clockwise(points: readonly Point[]): readonly Point[] {
  let area = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i] as Point;
    const b = points[(i + 1) % points.length] as Point;
    area += a[0] * b[1] - b[0] * a[1];
  }
  return area < 0 ? [...points].reverse() : points;
}

/** Adds a closed smooth outline through the points. */
export function addBlob(
  ctx: CanvasRenderingContext2D,
  outline: readonly Point[]
): void {
  const points = clockwise(outline);
  const count = points.length;
  const at = (i: number) => points[(i + count) % count] as Point;
  ctx.moveTo(at(0)[0], at(0)[1]);
  for (let i = 0; i < count; i++) {
    const before = at(i - 1);
    const from = at(i);
    const to = at(i + 1);
    const after = at(i + 2);
    const out = from[2] ? 0 : 1 / 6;
    const into = to[2] ? 0 : 1 / 6;
    ctx.bezierCurveTo(
      from[0] + (to[0] - before[0]) * out,
      from[1] + (to[1] - before[1]) * out,
      to[0] - (after[0] - from[0]) * into,
      to[1] - (after[1] - from[1]) * into,
      to[0],
      to[1]
    );
  }
  ctx.closePath();
}

/** `addBlob` with small tufts of hair that lean to `leanX`, `leanY`. */
export function addFurryBlob(
  ctx: CanvasRenderingContext2D,
  outline: readonly Point[],
  tuft: number,
  leanX: number,
  leanY: number
): void {
  const points = clockwise(outline);
  addBlob(ctx, points);
  const count = points.length;
  for (let i = 0; i < count; i++) {
    const a = points[i] as Point;
    const b = points[(i + 1) % count] as Point;
    if (a[2] || b[2]) continue;
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const length = Math.hypot(dx, dy) || 1;
    const steps = Math.max(Math.round(length / (tuft * 1.6)), 1);
    for (let k = 0; k < steps; k++) {
      const t = k / steps;
      const x = a[0] + dx * t;
      const y = a[1] + dy * t;
      const size = tuft * (0.7 + 0.5 * fract((i * 7 + k * 3) * 0.37));
      const outX = dy / length;
      const outY = -dx / length;
      ctx.moveTo(x - outX * tuft, y - outY * tuft);
      ctx.lineTo(x + (outX + leanX) * size, y + (outY + leanY) * size);
      ctx.lineTo(
        x + (dx / steps) * 1.1 - outX * tuft,
        y + (dy / steps) * 1.1 - outY * tuft
      );
      ctx.closePath();
    }
  }
}

/** Adds a soft tube along the joints. `widths` has one value for each joint. */
export function addLimb(
  ctx: CanvasRenderingContext2D,
  joints: readonly Point[],
  widths: readonly number[]
): void {
  const last = joints.length - 1;
  const left: Point[] = [];
  const right: Point[] = [];
  for (let i = 0; i <= last; i++) {
    const from = joints[Math.max(i - 1, 0)] as Point;
    const to = joints[Math.min(i + 1, last)] as Point;
    const [x, y] = joints[i] as Point;
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1;
    const half = (widths[i] ?? 0) / 2;
    const nx = (-(to[1] - from[1]) / length) * half;
    const ny = ((to[0] - from[0]) / length) * half;
    left.push([x + nx, y + ny]);
    right.push([x - nx, y - ny]);
  }
  addBlob(ctx, [...left, ...right.reverse()]);
}

/** The measures of a walking animal that looks to the right. Ground is y = 0. */
export interface Build {
  shoulder: Point;
  hip: Point;
  /** From the body to the foot, four widths. */
  front: readonly number[];
  hind: readonly number[];
  /** Length of a paw. A hoof is short and has a flat sole. */
  foot: number;
  hoof?: boolean;
  /** Half of a step, and how high a foot goes. */
  stride: number;
  lift: number;
}

function addFoot(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  { foot, hoof }: Build
): void {
  if (hoof) {
    addBlob(ctx, [
      [x - foot * 0.42, y - foot * 0.9, 1],
      [x + foot * 0.42, y - foot * 0.9, 1],
      [x + foot * 0.85, y, 1],
      [x - foot * 0.45, y, 1],
    ]);
    return;
  }
  addBlob(ctx, [
    [x - foot * 0.45, y - foot * 0.1],
    [x - foot * 0.35, y - foot * 0.6],
    [x + foot * 0.3, y - foot * 0.62],
    [x + foot * 0.85, y - foot * 0.3],
    [x + foot * 0.8, y],
    [x - foot * 0.2, y],
  ]);
}

/**
 * Adds the front and the hind leg of one side.
 * @param phase one step cycle for each 1.
 * @param pace 0 stands, 1 walks.
 */
export function addLegs(
  ctx: CanvasRenderingContext2D,
  build: Build,
  phase: number,
  pace: number
): void {
  const { shoulder, hip, front, hind, stride, lift } = build;
  for (const isFront of [false, true]) {
    const cycle = fract(phase + (isFront ? 0.25 : 0));
    const swing = cycle > 0.62 ? (cycle - 0.62) / 0.38 : 0;
    const reach =
      swing > 0 ? -Math.cos(Math.PI * swing) : 1 - (2 * cycle) / 0.62;
    const up = Math.sin(Math.PI * swing) * pace;
    const [x, y] = isFront ? shoulder : hip;
    // A standing animal keeps its feet a little apart.
    const stand = phase % 1 >= 0.5 ? 0.35 : -0.2;
    const footX =
      x + stride * lerp(stand, reach, pace) + (isFront ? 0 : -stride * 0.25);
    const footY = -up * lift;
    const fall = footY - y;
    const shift = footX - x;
    const joints: Point[] = isFront
      ? [
          [x, y],
          [x + shift * 0.3 - 3, y + fall * 0.4],
          [x + shift * 0.72 + up * lift * 0.7, y + fall * 0.7],
          [footX, footY - build.foot * 0.35],
        ]
      : [
          [x, y],
          [x + shift * 0.35 + 6 + up * lift * 0.6, y + fall * 0.38],
          [x + shift * 0.8 - 6 - up * lift * 0.2, y + fall * 0.7],
          [footX, footY - build.foot * 0.35],
        ];
    addLimb(ctx, joints, isFront ? front : hind);
    addFoot(ctx, footX, footY, build);
  }
}

/** Short hairs. It goes over a flat colour, inside the shape only. */
function createFur(): Sprite {
  return bake(256, 256, ctx => {
    ctx.lineCap = 'round';
    for (let i = 0; i < 1500; i++) {
      const x = random(-10, 256);
      const y = random(-10, 256);
      const length = random(6, 15);
      const drop = random(1, 6);
      ctx.strokeStyle = i % 2 === 0 ? '#ffffff' : '#000000';
      setAlpha(ctx, random(0.08, 0.3));
      ctx.lineWidth = random(0.6, 1.5);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x - length * 0.6, y, x - length, y + drop);
      ctx.stroke();
    }
  });
}

let fur: Sprite | null = null;

export interface Part {
  color: string;
  /** Adds to the path. The caller begins and fills it. */
  shape(ctx: CanvasRenderingContext2D): void;
}

export interface Coat {
  rim: string;
  /** Where the light comes from, in units. Also the width of the rim. */
  light: readonly [x: number, y: number];
  /** The colour of the shadow at the feet, and its strength. */
  shade: string;
  shadeStrength: number;
  furStrength: number;
}

export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/**
 * An animal that is painted on its own small canvas first. So its parts become
 * one shape with one rim light, and it can fade as one thing.
 */
export class Puppet {
  private readonly canvas = document.createElement('canvas');
  private readonly ctx = this.canvas.getContext('2d');
  private readonly timer = new PoseTimer();
  private readonly box: Box;
  private readonly coat: Coat;
  private unit = 1;
  private scale = 1;
  private shade: CanvasGradient | null = null;

  constructor(box: Box, coat: Coat) {
    this.box = box;
    this.coat = coat;
  }

  /** @param unit CSS pixels for each unit of the animal. */
  resize(unit: number): void {
    const { box, canvas, coat, ctx } = this;
    const wide = box.right - box.left;
    this.unit = unit;
    this.timer.reset();
    this.scale = Math.min(unit * pixelRatio(), 900 / wide);
    canvas.width = Math.max(Math.ceil(wide * this.scale), 1);
    canvas.height = Math.max(Math.ceil((box.bottom - box.top) * this.scale), 1);
    if (!ctx) return;
    this.shade = ctx.createLinearGradient(0, box.top, 0, box.bottom);
    this.shade.addColorStop(0, withAlpha(coat.shade, 0));
    this.shade.addColorStop(0.35, withAlpha(coat.shade, 0));
    this.shade.addColorStop(1, withAlpha(coat.shade, coat.shadeStrength));
  }

  /** @param details eyes and marks, after the light and the fur. */
  paint(
    parts: readonly Part[],
    details?: (ctx: CanvasRenderingContext2D) => void
  ): void {
    const { box, canvas, coat, ctx, scale } = this;
    if (!ctx || !this.timer.isDue()) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(scale, 0, 0, scale, -box.left * scale, -box.top * scale);
    ctx.fillStyle = coat.rim;
    ctx.beginPath();
    for (const part of parts) part.shape(ctx);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-atop';
    ctx.translate(-coat.light[0], -coat.light[1]);
    parts.forEach((part, i) => {
      // Neighbours with one colour share a fill, which is the slow step.
      if (part.color !== parts[i - 1]?.color) ctx.beginPath();
      part.shape(ctx);
      if (part.color === parts[i + 1]?.color) return;
      ctx.fillStyle = part.color;
      ctx.fill();
    });
    ctx.translate(coat.light[0], coat.light[1]);
    const wide = box.right - box.left;
    const tall = box.bottom - box.top;
    fur ??= createFur();
    setAlpha(ctx, coat.furStrength);
    ctx.drawImage(fur, box.left, box.top, wide, wide);
    setAlpha(ctx, 1);
    if (this.shade) {
      ctx.fillStyle = this.shade;
      ctx.fillRect(box.left, box.top, wide, tall);
    }
    ctx.globalCompositeOperation = 'source-over';
    details?.(ctx);
  }

  /** @param facing 1 looks to the right, -1 to the left. */
  draw(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    alpha: number,
    facing: 1 | -1 = 1
  ): void {
    const { box, unit } = this;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(unit * facing, unit);
    setAlpha(ctx, alpha);
    ctx.drawImage(
      this.canvas,
      box.left,
      box.top,
      box.right - box.left,
      box.bottom - box.top
    );
    ctx.restore();
  }
}

/** Runs `shape` in the space of a head: moved, turned and scaled. */
export function inSpace(
  ctx: CanvasRenderingContext2D,
  origin: Point,
  angle: number,
  scale: number,
  shape: () => void
): void {
  ctx.save();
  ctx.translate(origin[0], origin[1]);
  ctx.rotate(angle);
  ctx.scale(scale, scale);
  shape();
  ctx.restore();
}
