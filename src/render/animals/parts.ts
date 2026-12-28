/** Shared parts, so that all animals look like one family. */
import { INK, mix, WHITE, withAlpha } from '../color';
import { TAU } from '../math';
import type { Fur } from './types';

type Ctx = CanvasRenderingContext2D;

export const NOSE_PINK = '#ff7f9f';
export const NOSE_DARK = '#2a1a22';

/** Draws the same part on the left (`side` -1, mirrored) and on the right (1). */
export function bothSides(ctx: Ctx, draw: (side: -1 | 1) => void): void {
  for (const side of [-1, 1] as const) {
    ctx.save();
    ctx.scale(side, 1);
    draw(side);
    ctx.restore();
  }
}

export function oval(
  ctx: Ctx,
  x: number,
  y: number,
  radiusX: number,
  radiusY: number,
  color: string,
  rotation = 0
): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, radiusX, radiusY, rotation, 0, TAU);
  ctx.fill();
}

/**
 * The base of each head: a round, soft body with short fur at the rim, a light
 * from above and a bright edge that keeps it clear of the scene.
 */
export function furBall(ctx: Ctx, r: number, fur: Fur): void {
  const body = ctx.createRadialGradient(0, -r * 0.35, r * 0.1, 0, 0, r * 1.02);
  body.addColorStop(0, fur.light);
  body.addColorStop(0.45, fur.main);
  body.addColorStop(0.85, fur.deep);
  body.addColorStop(1, mix(fur.deep, fur.edge, 0.5));
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.fill();
  furRing(ctx, r * 0.93, r * 0.13, withAlpha(fur.light, 0.5), 44);
  ctx.strokeStyle = withAlpha(WHITE, 0.9);
  ctx.lineWidth = r * 0.05;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.975, 0, TAU);
  ctx.stroke();
}

/** Short hairs that point out, on a circle. Use it for rims and manes. */
export function furRing(
  ctx: Ctx,
  radius: number,
  length: number,
  color: string,
  hairs: number,
  lineWidth = length * 0.32
): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = 0; i < hairs; i++) {
    const angle = (i / hairs) * TAU;
    // The hairs lean a little, and their length changes: it looks soft.
    const lean = angle + 0.07 * Math.sin(i * 2.4);
    const inner = radius - length * (0.75 + 0.25 * Math.sin(i * 5.1));
    ctx.moveTo(Math.cos(angle) * inner, Math.sin(angle) * inner);
    ctx.lineTo(Math.cos(lean) * radius, Math.sin(lean) * radius);
  }
  ctx.stroke();
}

/** Two big shiny eyes. `x`, `y` and `size` are parts of `r`. */
export function eyes(
  ctx: Ctx,
  r: number,
  {
    x = 0.36,
    y = -0.06,
    size = 0.17,
    color = INK,
  }: { x?: number; y?: number; size?: number; color?: string } = {}
): void {
  for (const side of [-1, 1]) {
    const cx = side * x * r;
    const cy = y * r;
    oval(ctx, cx, cy, size * r, size * r * 1.18, color);
    // The light comes from the same side for both eyes.
    oval(
      ctx,
      cx - size * r * 0.3,
      cy - size * r * 0.42,
      size * r * 0.4,
      size * r * 0.44,
      WHITE
    );
    oval(
      ctx,
      cx + size * r * 0.32,
      cy + size * r * 0.5,
      size * r * 0.18,
      size * r * 0.18,
      withAlpha(WHITE, 0.8)
    );
  }
}

/** A small nose and a smile below it. `y` is a part of `r`. */
export function noseAndMouth(
  ctx: Ctx,
  r: number,
  y = 0.24,
  color = NOSE_PINK,
  size = 0.11
): void {
  const top = y * r;
  const w = size * r;
  ctx.strokeStyle = withAlpha(INK, 0.75);
  ctx.lineWidth = Math.max(1.5, r * 0.04);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, top + w * 0.7);
  ctx.lineTo(0, top + w * 1.4);
  ctx.moveTo(-w * 1.5, top + w * 1.4);
  ctx.quadraticCurveTo(-w * 0.8, top + w * 2.5, 0, top + w * 1.4);
  ctx.quadraticCurveTo(w * 0.8, top + w * 2.5, w * 1.5, top + w * 1.4);
  ctx.stroke();

  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-w, top - w * 0.4);
  ctx.quadraticCurveTo(0, top - w * 0.9, w, top - w * 0.4);
  ctx.quadraticCurveTo(w * 0.7, top + w * 0.6, 0, top + w * 0.85);
  ctx.quadraticCurveTo(-w * 0.7, top + w * 0.6, -w, top - w * 0.4);
  ctx.fill();
}

export function blush(ctx: Ctx, r: number, color = '#ff6f91', y = 0.24): void {
  for (const side of [-1, 1]) {
    oval(
      ctx,
      side * r * 0.62,
      y * r,
      r * 0.15,
      r * 0.09,
      withAlpha(color, 0.5)
    );
  }
}

export function whiskers(ctx: Ctx, r: number, color = WHITE, y = 0.3): void {
  ctx.strokeStyle = withAlpha(color, 0.85);
  ctx.lineWidth = Math.max(1.2, r * 0.028);
  ctx.lineCap = 'round';
  bothSides(ctx, () => {
    ctx.beginPath();
    for (const step of [-1, 0, 1]) {
      ctx.moveTo(r * 0.45, (y + step * 0.07) * r);
      ctx.lineTo(r * 0.88, (y + step * 0.17) * r);
    }
    ctx.stroke();
  });
}

/**
 * An ear, a horn or a tail tip on the right side. Its foot is on the rim of the
 * head at `angle` (0 is straight up, in radians) and it points out to `reach`
 * radii. `round` goes from 0 (a sharp point) to 1 (a round end).
 */
export function ear(
  ctx: Ctx,
  r: number,
  options: {
    angle: number;
    reach: number;
    width: number;
    round: number;
    color: string;
    inner?: string;
  }
): void {
  const { angle, reach, width, round, color, inner } = options;
  ctx.save();
  ctx.rotate(angle);
  const shape = (scale: number, tip: number, fill: string): void => {
    const w = width * r * scale;
    const foot = -r * 0.7;
    const top = -r * tip;
    const bulge = w * (0.35 + 0.75 * round);
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(-w, foot);
    ctx.bezierCurveTo(-w * 1.1, top * 0.75, -bulge * round, top, 0, top);
    ctx.bezierCurveTo(bulge * round, top, w * 1.1, top * 0.75, w, foot);
    ctx.closePath();
    ctx.fill();
  };
  shape(1, reach, color);
  ctx.strokeStyle = withAlpha(WHITE, 0.75);
  ctx.lineWidth = r * 0.04;
  ctx.stroke();
  if (inner) shape(0.55, reach - 0.14, inner);
  ctx.restore();
}

/** Draws in units of `r`, and nothing goes over the edge of the circle. */
export function inDisc(ctx: Ctx, r: number, draw: () => void): void {
  ctx.save();
  ctx.scale(r, r);
  ctx.beginPath();
  ctx.arc(0, 0, 1, 0, TAU);
  ctx.clip();
  draw();
  ctx.restore();
}

/** The bright edge of `furBall`, for heads that cover it. */
export function brightRim(
  ctx: Ctx,
  r: number,
  glow: string,
  strength = 0.55
): void {
  ctx.strokeStyle = withAlpha(glow, strength);
  ctx.lineWidth = r * 0.13;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.92, 0, TAU);
  ctx.stroke();
  ctx.strokeStyle = withAlpha(WHITE, 0.95);
  ctx.lineWidth = r * 0.05;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.975, 0, TAU);
  ctx.stroke();
}

/**
 * A lock of hair that points away from the centre. `angle` 0 is straight up,
 * `bend` moves the tip to the side. It leaves its path open for a stroke.
 */
export function lock(
  ctx: Ctx,
  angle: number,
  from: number,
  to: number,
  width: number,
  bend: number,
  fill: string | CanvasGradient
): void {
  const mid = from + (to - from) * 0.6;
  ctx.save();
  ctx.rotate(angle);
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(-width * 0.7, -from);
  ctx.bezierCurveTo(
    -width * 1.3,
    -mid,
    bend * 0.4 - width * 0.5,
    -to * 0.95,
    bend,
    -to
  );
  ctx.bezierCurveTo(
    bend * 0.6 + width * 0.6,
    -to * 0.92,
    width * 1.3,
    -mid,
    width * 0.7,
    -from
  );
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * Makes the feet of the back parts darker. Light parts under the timer ring
 * would make its empty part hard to read.
 */
export function shadeFeet(ctx: Ctx, r: number): void {
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  const shade = ctx.createRadialGradient(0, 0, r * 1.3, 0, 0, r * 1.5);
  shade.addColorStop(0, withAlpha(INK, 0.6));
  shade.addColorStop(1, withAlpha(INK, 0));
  ctx.fillStyle = shade;
  ctx.fillRect(-r * 1.5, -r * 1.5, r * 3, r * 3);
  ctx.restore();
}
