import { INK, mix, WHITE, withAlpha } from '../color';
import { TAU } from '../math';
import { bothSides, furBall, NOSE_DARK, noseAndMouth, oval } from './parts';
import type { AnimalFace, Fur } from './types';

type Ctx = CanvasRenderingContext2D;

const FROST = '#f1f6ff';
const SLATE = '#5d6f92';
const AMBER = '#ffd45c';

/** Grey-blue, but still a little of the hue of the circle. */
const grey = (fur: Fur): Fur => ({
  light: mix(fur.light, '#c9d6ee', 0.7),
  main: mix(fur.main, '#8fa3c8', 0.75),
  deep: mix(fur.deep, SLATE, 0.75),
  edge: fur.edge,
});

export const wolf: AnimalFace = {
  paintBack(ctx, r, fur) {
    const { main, deep } = grey(fur);
    bothSides(ctx, () => tallEar(ctx, r, main, mix(deep, INK, 0.45)));
  },
  paintHead(ctx, r, fur) {
    const coat = grey(fur);
    furBall(ctx, r, coat);
    mask(ctx, r);
    bothSides(ctx, () => proudEye(ctx, r, mix(coat.deep, INK, 0.5)));
    for (const side of [-1, 1]) {
      oval(
        ctx,
        side * r * 0.42 - r * 0.06,
        -r * 0.05,
        r * 0.06,
        r * 0.065,
        WHITE
      );
    }
    noseAndMouth(ctx, r, 0.36, NOSE_DARK, 0.15);
  },
};

function tallEar(ctx: Ctx, r: number, color: string, inner: string): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(r * 0.06, -r * 0.7);
  ctx.quadraticCurveTo(r * 0.24, -r * 1.5, r * 0.62, -r * 1.96);
  ctx.quadraticCurveTo(r * 1.02, -r * 1.35, r * 0.94, -r * 0.35);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = withAlpha(WHITE, 0.75);
  ctx.lineWidth = r * 0.04;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.fillStyle = inner;
  ctx.beginPath();
  ctx.moveTo(r * 0.3, -r * 0.7);
  ctx.quadraticCurveTo(r * 0.42, -r * 1.42, r * 0.62, -r * 1.74);
  ctx.quadraticCurveTo(r * 0.84, -r * 1.3, r * 0.76, -r * 0.5);
  ctx.fill();
}

/** Light brows and cheeks with points of fur; the dark fur goes down to the nose. */
function mask(ctx: Ctx, r: number): void {
  ctx.save();
  // Inside the bright rim of the head.
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.95, 0, TAU);
  ctx.clip();
  ctx.fillStyle = FROST;
  bothSides(ctx, () => {
    ctx.beginPath();
    ctx.moveTo(-r * 0.01, r * 0.26);
    ctx.lineTo(r * 0.12, r * 0.2);
    ctx.quadraticCurveTo(r * 0.1, -r * 0.2, r * 0.3, -r * 0.42);
    ctx.quadraticCurveTo(r * 0.62, -r * 0.5, r * 0.74, -r * 0.16);
    ctx.lineTo(r * 0.66, r * 0.1);
    ctx.lineTo(r * 0.92, r * 0.12);
    ctx.lineTo(r * 0.74, r * 0.32);
    ctx.lineTo(r * 0.9, r * 0.44);
    ctx.lineTo(r * 0.62, r * 0.56);
    ctx.lineTo(r * 0.66, r * 0.8);
    ctx.lineTo(r * 0.36, r * 0.78);
    ctx.lineTo(r * 0.2, r * 1.1);
    ctx.lineTo(-r * 0.01, r * 1.1);
    ctx.fill();
  });
  ctx.restore();
}

/** The brow makes it proud, the big pupil keeps it kind. */
function proudEye(ctx: Ctx, r: number, brow: string): void {
  ctx.save();
  ctx.translate(r * 0.42, r * 0.01);
  oval(ctx, 0, r * 0.01, r * 0.215, r * 0.225, INK);
  oval(ctx, 0, r * 0.02, r * 0.175, r * 0.185, AMBER);
  oval(ctx, -r * 0.01, r * 0.02, r * 0.12, r * 0.135, INK);
  ctx.fillStyle = brow;
  ctx.beginPath();
  ctx.moveTo(-r * 0.22, -r * 0.2);
  ctx.quadraticCurveTo(0, -r * 0.27, r * 0.28, -r * 0.27);
  ctx.quadraticCurveTo(r * 0.02, -r * 0.42, -r * 0.22, -r * 0.2);
  ctx.fill();
  ctx.restore();
}
