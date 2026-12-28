import { INK, mix, WHITE, withAlpha } from '../color';
import { TAU } from '../math';
import { blush, bothSides, furBall, NOSE_DARK, oval } from './parts';
import type { AnimalFace, Fur } from './types';

type Ctx = CanvasRenderingContext2D;

const SNOW = '#fff8ef';
const RUST = '#f0480c';
const SOCK = '#33161a';

/** Redder than the cat and the tiger, which have almost the same hue. */
const red = (fur: Fur): Fur => ({
  light: mix(fur.light, '#ff9a4a', 0.6),
  main: mix(fur.main, RUST, 0.45),
  deep: mix(fur.deep, RUST, 0.5),
  edge: fur.edge,
});

export const fox: AnimalFace = {
  paintBack(ctx, r, fur) {
    const { main } = red(fur);
    bothSides(ctx, () => bigEar(ctx, r, main));
  },
  paintHead(ctx, r, fur) {
    furBall(ctx, r, red(fur));
    whiteCheeks(ctx, r);
    bothSides(ctx, () => almondEye(ctx, r));
    muzzle(ctx, r);
  },
};

function bigEar(ctx: Ctx, r: number, color: string): void {
  const outline = (): void => {
    ctx.beginPath();
    ctx.moveTo(r * 0.08, -r * 0.7);
    ctx.quadraticCurveTo(r * 0.5, -r * 1.55, r * 1.12, -r * 1.7);
    ctx.quadraticCurveTo(r * 1.34, -r * 1.05, r * 0.95, -r * 0.2);
    ctx.closePath();
  };
  ctx.save();
  outline();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.clip();
  ctx.fillStyle = SNOW;
  ctx.beginPath();
  ctx.moveTo(r * 0.4, -r * 0.7);
  ctx.quadraticCurveTo(r * 0.7, -r * 1.35, r * 1.02, -r * 1.5);
  ctx.quadraticCurveTo(r * 1.12, -r * 1.05, r * 0.85, -r * 0.4);
  ctx.fill();
  oval(ctx, r * 1.14, -r * 1.72, r * 0.6, r * 0.46, SOCK, 0.6);
  ctx.restore();
  outline();
  ctx.strokeStyle = withAlpha(WHITE, 0.75);
  ctx.lineWidth = r * 0.04;
  ctx.lineJoin = 'round';
  ctx.stroke();
}

/** The red fur between them makes the long, narrow muzzle of a fox. */
function whiteCheeks(ctx: Ctx, r: number): void {
  ctx.save();
  // Inside the bright rim of the head.
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.95, 0, TAU);
  ctx.clip();
  ctx.fillStyle = SNOW;
  bothSides(ctx, () => {
    ctx.beginPath();
    ctx.moveTo(-r * 0.01, r * 0.62);
    ctx.quadraticCurveTo(r * 0.16, r * 0.4, r * 0.2, r * 0.16);
    ctx.quadraticCurveTo(r * 0.62, r * 0.3, r * 1.02, -r * 0.3);
    ctx.lineTo(r * 1.1, r * 1.1);
    ctx.lineTo(-r * 0.01, r * 1.1);
    ctx.fill();
  });
  ctx.restore();
}

function almondEye(ctx: Ctx, r: number): void {
  ctx.save();
  ctx.translate(r * 0.42, -r * 0.03);
  ctx.rotate(-0.22);
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.moveTo(-r * 0.2, r * 0.05);
  ctx.bezierCurveTo(
    -r * 0.16,
    -r * 0.26,
    r * 0.12,
    -r * 0.28,
    r * 0.31,
    -r * 0.1
  );
  ctx.bezierCurveTo(r * 0.2, r * 0.24, -r * 0.12, r * 0.28, -r * 0.2, r * 0.05);
  ctx.fill();
  ctx.restore();
}

function muzzle(ctx: Ctx, r: number): void {
  for (const side of [-1, 1]) {
    const x = side * r * 0.42;
    oval(ctx, x - r * 0.05, -r * 0.1, r * 0.075, r * 0.08, WHITE);
    oval(
      ctx,
      x + r * 0.05,
      r * 0.05,
      r * 0.03,
      r * 0.03,
      withAlpha(WHITE, 0.8)
    );
  }
  blush(ctx, r, '#ff6f91', 0.32);
  ctx.strokeStyle = withAlpha(INK, 0.75);
  ctx.lineWidth = Math.max(1.5, r * 0.04);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-r * 0.17, r * 0.7);
  ctx.quadraticCurveTo(-r * 0.08, r * 0.8, 0, r * 0.7);
  ctx.quadraticCurveTo(r * 0.08, r * 0.8, r * 0.17, r * 0.7);
  ctx.stroke();
  oval(ctx, 0, r * 0.55, r * 0.15, r * 0.115, NOSE_DARK);
  oval(ctx, -r * 0.04, r * 0.51, r * 0.05, r * 0.03, withAlpha(WHITE, 0.8));
}
