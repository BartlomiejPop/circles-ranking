import { mix, WHITE, withAlpha } from '../color';
import {
  blush,
  bothSides,
  brightRim,
  ear,
  eyes,
  furBall,
  inDisc,
  lock,
  NOSE_DARK,
  oval,
} from './parts';
import type { AnimalFace } from './types';

type Ctx = CanvasRenderingContext2D;

const BROWN = '#b9753f';
const BROWN_LIGHT = '#e3aa6c';
const CREAM = '#fff1d8';
const BONE = '#fff0c4';

/** The right antler, in radii. The part near the head is in both pictures. */
function antlerPath(ctx: Ctx): void {
  ctx.beginPath();
  ctx.moveTo(0.24, -0.66);
  ctx.bezierCurveTo(0.3, -1.15, 0.98, -1.1, 1.0, -1.74);
  ctx.moveTo(0.42, -1.08);
  ctx.quadraticCurveTo(0.24, -1.4, 0.3, -1.92);
  ctx.moveTo(0.74, -1.3);
  ctx.quadraticCurveTo(0.6, -1.55, 0.66, -1.88);
  ctx.moveTo(0.9, -1.42);
  ctx.quadraticCurveTo(1.12, -1.36, 1.36, -1.46);
}

function antler(ctx: Ctx, glow: string): void {
  ctx.lineCap = 'round';
  for (const [width, color] of [
    [0.3, withAlpha(glow, 0.22)],
    [0.2, withAlpha(glow, 0.55)],
    [0.13, BONE],
  ] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    antlerPath(ctx);
    ctx.stroke();
  }
}

export const stag: AnimalFace = {
  paintBack(ctx, r, fur) {
    bothSides(ctx, () => {
      ear(ctx, r, {
        angle: 1.2,
        reach: 1.86,
        width: 0.27,
        round: 0.25,
        color: BROWN_LIGHT,
        inner: '#ffd3c0',
      });
      ctx.scale(r, r);
      antler(ctx, fur.main);
    });
  },
  paintHead(ctx, r, fur) {
    furBall(ctx, r, fur);
    inDisc(ctx, r, () => {
      // The thick, bright neck fur on both sides of the narrow muzzle.
      bothSides(ctx, () => {
        for (const [angle, to, color] of [
          [1.75, 1.0, fur.main],
          [2.1, 1.02, fur.light],
          [2.45, 1.0, mix(fur.light, WHITE, 0.6)],
          [2.8, 1.04, fur.light],
        ] as const) {
          lock(ctx, angle, 0.3, to, 0.2, 0.06, color);
        }
      });
      const coat = ctx.createLinearGradient(0, -1, 0, 0.8);
      coat.addColorStop(0, BROWN);
      coat.addColorStop(0.5, BROWN_LIGHT);
      coat.addColorStop(1, CREAM);
      ctx.fillStyle = coat;
      ctx.beginPath();
      ctx.moveTo(0, -1.1);
      ctx.bezierCurveTo(0.75, -1.1, 0.98, -0.45, 0.8, 0.05);
      ctx.bezierCurveTo(0.68, 0.34, 0.42, 0.36, 0.36, 0.62);
      ctx.bezierCurveTo(0.3, 0.92, -0.3, 0.92, -0.36, 0.62);
      ctx.bezierCurveTo(-0.42, 0.36, -0.68, 0.34, -0.8, 0.05);
      ctx.bezierCurveTo(-0.98, -0.45, -0.75, -1.1, 0, -1.1);
      ctx.fill();
      for (const side of [-1, 1]) {
        oval(ctx, side * 0.4, 0.0, 0.25, 0.28, CREAM);
      }
      oval(ctx, 0, 0.56, 0.32, 0.27, CREAM);
      for (const [x, y, size] of [
        [0, -0.36, 0.07],
        [0.15, -0.5, 0.055],
        [-0.15, -0.5, 0.055],
        [0, -0.63, 0.05],
        [0.5, -0.46, 0.05],
        [-0.5, -0.46, 0.05],
      ] as const) {
        oval(ctx, x, y, size, size, WHITE);
      }
      bothSides(ctx, () => antler(ctx, fur.main));
    });
    brightRim(ctx, r, fur.main);
    blush(ctx, r * 0.9, '#ff7d6b', 0.3);
    eyes(ctx, r, { x: 0.42, y: 0, size: 0.16 });
    oval(ctx, 0, r * 0.47, r * 0.16, r * 0.11, NOSE_DARK);
    oval(ctx, -r * 0.05, r * 0.43, r * 0.05, r * 0.025, withAlpha(WHITE, 0.8));
    ctx.strokeStyle = withAlpha(NOSE_DARK, 0.7);
    ctx.lineWidth = Math.max(1.3, r * 0.035);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-r * 0.12, r * 0.66);
    ctx.quadraticCurveTo(0, r * 0.76, r * 0.12, r * 0.66);
    ctx.stroke();
  },
};
