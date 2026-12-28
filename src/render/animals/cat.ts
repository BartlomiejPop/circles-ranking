import { INK, mix, WHITE, withAlpha } from '../color';
import { TAU } from '../math';
import { blush, bothSides, ear, furBall, noseAndMouth, oval } from './parts';
import type { AnimalFace, Fur } from './types';

type Ctx = CanvasRenderingContext2D;

const CREAM = '#fff3dc';
const STRIPE = '#a8481a';
const EYE = '#7be04f';

/** Paler than the fox and the tiger, which have almost the same hue. */
const ginger = (fur: Fur): Fur => ({
  light: mix(fur.light, CREAM, 0.6),
  main: mix(fur.main, CREAM, 0.42),
  deep: mix(fur.deep, CREAM, 0.16),
  edge: fur.edge,
});

export const cat: AnimalFace = {
  paintBack(ctx, r, fur) {
    const { main } = ginger(fur);
    bothSides(ctx, () =>
      ear(ctx, r, {
        angle: 0.56,
        reach: 1.98,
        width: 0.5,
        round: 0.12,
        color: main,
        inner: '#ff9dba',
      })
    );
  },
  paintHead(ctx, r, fur) {
    furBall(ctx, r, ginger(fur));
    tabbyStripes(ctx, r);
    for (const side of [-1, 1]) {
      oval(ctx, side * r * 0.16, r * 0.42, r * 0.23, r * 0.18, WHITE);
    }
    blush(ctx, r, '#ff6f91', 0.3);
    longWhiskers(ctx, r);
    for (const side of [-1, 1]) slitEye(ctx, r, side);
    noseAndMouth(ctx, r, 0.31, '#ff6f91', 0.1);
  },
};

function tabbyStripes(ctx: Ctx, r: number): void {
  ctx.strokeStyle = STRIPE;
  ctx.lineCap = 'round';
  ctx.lineWidth = r * 0.1;
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.86);
  ctx.lineTo(0, -r * 0.46);
  for (const side of [-1, 1]) {
    ctx.moveTo(side * r * 0.27, -r * 0.8);
    ctx.quadraticCurveTo(
      side * r * 0.25,
      -r * 0.64,
      side * r * 0.19,
      -r * 0.54
    );
  }
  ctx.stroke();
}

function longWhiskers(ctx: Ctx, r: number): void {
  ctx.strokeStyle = withAlpha('#6b2c14', 0.85);
  ctx.lineWidth = Math.max(1.2, r * 0.03);
  ctx.lineCap = 'round';
  bothSides(ctx, () => {
    ctx.beginPath();
    for (const step of [-1, 0, 1]) {
      ctx.moveTo(r * 0.44, (0.41 + step * 0.06) * r);
      ctx.quadraticCurveTo(
        r * 0.68,
        (0.37 + step * 0.11) * r,
        r * 0.88,
        (0.4 + step * 0.15) * r
      );
    }
    ctx.stroke();
  });
}

function slitEye(ctx: Ctx, r: number, side: number): void {
  const x = side * r * 0.4;
  const y = -r * 0.06;
  oval(ctx, x, y, r * 0.235, r * 0.245, INK);
  const iris = ctx.createLinearGradient(0, y - r * 0.2, 0, y + r * 0.2);
  iris.addColorStop(0, mix(EYE, INK, 0.25));
  iris.addColorStop(1, mix(EYE, WHITE, 0.4));
  ctx.fillStyle = iris;
  ctx.beginPath();
  ctx.ellipse(x, y, r * 0.19, r * 0.2, 0, 0, TAU);
  ctx.fill();
  oval(ctx, x, y, r * 0.075, r * 0.18, INK);
  oval(ctx, x - r * 0.075, y - r * 0.085, r * 0.065, r * 0.07, WHITE);
}
