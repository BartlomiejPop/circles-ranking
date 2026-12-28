import { mix, WHITE } from '../color';
import { TAU } from '../math';
import { bothSides, ear, eyes, furBall, noseAndMouth, oval } from './parts';
import type { AnimalFace, Fur } from './types';

type Ctx = CanvasRenderingContext2D;

const STRIPE = '#1c1016';
const CREAM = '#fffaf0';

const orange = (fur: Fur): Fur => ({
  light: mix(fur.light, '#ffc45a', 0.5),
  main: mix(fur.main, '#ff9a1f', 0.6),
  deep: mix(fur.deep, '#f77a0a', 0.6),
  edge: fur.edge,
});

export const tiger: AnimalFace = {
  paintBack(ctx, r) {
    bothSides(ctx, () => {
      ear(ctx, r, {
        angle: 0.72,
        reach: 1.86,
        width: 0.46,
        round: 1,
        color: STRIPE,
      });
      oval(ctx, r * 1.05, -r * 1.2, r * 0.21, r * 0.17, WHITE, 0.72);
    });
  },
  paintHead(ctx, r, fur) {
    furBall(ctx, r, orange(fur));
    for (const side of [-1, 1]) {
      oval(ctx, side * r * 0.38, -r * 0.2, r * 0.23, r * 0.2, CREAM);
      oval(ctx, side * r * 0.21, r * 0.44, r * 0.3, r * 0.25, CREAM);
    }
    oval(ctx, 0, r * 0.68, r * 0.24, r * 0.18, CREAM);
    stripes(ctx, r);
    eyes(ctx, r, { x: 0.36, y: -0.07, size: 0.155 });
    noseAndMouth(ctx, r, 0.3, '#ff6f7f', 0.16);
  },
};

function stripes(ctx: Ctx, r: number): void {
  ctx.save();
  // Inside the bright rim of the head.
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.95, 0, TAU);
  ctx.clip();
  ctx.fillStyle = STRIPE;
  bothSides(ctx, () => {
    ctx.beginPath();
    // Forehead: one line down and three bows across it.
    ctx.moveTo(0, -r);
    ctx.lineTo(r * 0.07, -r);
    ctx.lineTo(0, -r * 0.26);
    for (const [y, width] of [
      [-0.8, 0.4],
      [-0.6, 0.32],
      [-0.42, 0.18],
    ] as const) {
      ctx.moveTo(-r * 0.01, (y - 0.02) * r);
      ctx.quadraticCurveTo(
        width * 0.6 * r,
        (y - 0.02) * r,
        width * r,
        (y - 0.1) * r
      );
      ctx.quadraticCurveTo(
        width * 0.6 * r,
        (y + 0.1) * r,
        -r * 0.01,
        (y + 0.1) * r
      );
    }
    // Cheeks: wedges that come in from the rim.
    for (const [y, tip, tipY] of [
      [-0.32, 0.68, -0.18],
      [0.04, 0.62, 0.1],
      [0.4, 0.6, 0.32],
    ] as const) {
      ctx.moveTo(r, (y - 0.1) * r);
      ctx.quadraticCurveTo(r * 0.82, (y - 0.07) * r, tip * r, tipY * r);
      ctx.quadraticCurveTo(r * 0.84, (y + 0.12) * r, r, (y + 0.11) * r);
    }
    ctx.fill();
  });
  ctx.restore();
}
