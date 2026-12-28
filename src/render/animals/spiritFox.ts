import { INK, WHITE, withAlpha } from '../color';
import {
  blush,
  bothSides,
  brightRim,
  ear,
  inDisc,
  lock,
  NOSE_DARK,
  noseAndMouth,
  oval,
  shadeFeet,
} from './parts';
import type { AnimalFace } from './types';

type Ctx = CanvasRenderingContext2D;

const RED = '#e8204e';

/** The tip curls away from the ears, and has its own colour like a real fox. */
function tail(
  ctx: Ctx,
  angle: number,
  reach: number,
  width: number,
  light: string,
  tip: string
): void {
  const bend = Math.sign(angle) * 0.26;
  const fill = ctx.createLinearGradient(0, -1.35, 0, -reach);
  fill.addColorStop(0, WHITE);
  fill.addColorStop(0.3, light);
  fill.addColorStop(0.5, tip);
  fill.addColorStop(1, RED);
  lock(ctx, angle, 0.8, reach + 0.05, width + 0.04, bend, WHITE);
  lock(ctx, angle, 0.8, reach, width, bend, fill);
}

/** One narrow eye on the right side, in radii. */
function foxEye(ctx: Ctx): void {
  ctx.fillStyle = RED;
  ctx.beginPath();
  ctx.moveTo(0.17, 0.08);
  ctx.quadraticCurveTo(0.38, -0.32, 0.76, -0.14);
  ctx.quadraticCurveTo(0.7, 0.2, 0.42, 0.2);
  ctx.quadraticCurveTo(0.26, 0.2, 0.17, 0.08);
  ctx.fill();
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.moveTo(0.2, 0.08);
  ctx.quadraticCurveTo(0.4, -0.3, 0.64, -0.05);
  ctx.quadraticCurveTo(0.62, 0.18, 0.42, 0.18);
  ctx.quadraticCurveTo(0.28, 0.18, 0.2, 0.08);
  ctx.fill();
}

export const spiritFox: AnimalFace = {
  paintBack(ctx, r, fur) {
    ctx.save();
    ctx.scale(r, r);
    // The outer tails first, so that the one in the middle is in front.
    for (const [angle, reach, width] of [
      [1.24, 1.8, 0.27],
      [0.92, 1.92, 0.27],
      [0.14, 1.84, 0.22],
    ] as const) {
      tail(ctx, -angle, reach, width, fur.light, fur.main);
      tail(ctx, angle, reach, width, fur.light, fur.main);
    }
    tail(ctx, 0, 2.02, 0.17, fur.light, fur.main);
    ctx.restore();
    bothSides(ctx, () =>
      ear(ctx, r, {
        angle: 0.56,
        reach: 2.08,
        width: 0.38,
        round: 0.1,
        color: WHITE,
        inner: RED,
      })
    );
    shadeFeet(ctx, r);
  },
  paintHead(ctx, r, fur) {
    inDisc(ctx, r, () => {
      const neck = ctx.createLinearGradient(0, 0, 0, 1);
      neck.addColorStop(0, fur.light);
      neck.addColorStop(1, fur.main);
      ctx.fillStyle = neck;
      ctx.fillRect(-1, -1, 2, 2);
      // A wide mask with a pointed chin: round cheeks make it a cat.
      ctx.fillStyle = WHITE;
      ctx.beginPath();
      ctx.moveTo(0, -1.1);
      ctx.lineTo(1.1, -1.1);
      ctx.lineTo(1.1, 0.3);
      ctx.lineTo(0.8, 0.36);
      ctx.lineTo(0.78, 0.54);
      ctx.lineTo(0.56, 0.54);
      ctx.quadraticCurveTo(0.3, 0.88, 0, 0.9);
      ctx.quadraticCurveTo(-0.3, 0.88, -0.56, 0.54);
      ctx.lineTo(-0.78, 0.54);
      ctx.lineTo(-0.8, 0.36);
      ctx.lineTo(-1.1, 0.3);
      ctx.lineTo(-1.1, -1.1);
      ctx.fill();

      lock(ctx, 0, 0.3, 0.86, 0.09, 0, RED);
      bothSides(ctx, () => {
        ctx.save();
        ctx.translate(0.17, -0.36);
        lock(ctx, 0.35, 0, 0.36, 0.065, 0.05, RED);
        ctx.restore();
        // Paint strokes on the cheek, thick at the edge and thin inside.
        ctx.fillStyle = RED;
        for (const y of [0.18, 0.36]) {
          ctx.beginPath();
          ctx.moveTo(0.42, y + 0.09);
          ctx.quadraticCurveTo(0.7, y + 0.08, 0.98, y - 0.16);
          ctx.lineTo(0.94, y + 0.02);
          ctx.quadraticCurveTo(0.7, y + 0.17, 0.42, y + 0.09);
          ctx.fill();
        }
        foxEye(ctx);
      });
      // The light is on the same side in both eyes.
      for (const x of [-0.46, 0.38]) {
        oval(ctx, x, -0.04, 0.075, 0.075, WHITE);
        oval(ctx, x + 0.13, 0.05, 0.03, 0.03, withAlpha(WHITE, 0.85));
      }
    });
    brightRim(ctx, r, fur.main);
    blush(ctx, r * 0.62, fur.main, 0.62);
    noseAndMouth(ctx, r, 0.52, NOSE_DARK, 0.11);
  },
};
