import { mix, WHITE } from '../color';
import { TAU } from '../math';
import {
  blush,
  bothSides,
  brightRim,
  ear,
  eyes,
  inDisc,
  lock,
  noseAndMouth,
  oval,
} from './parts';
import type { AnimalFace } from './types';

/** `fur.deep` alone goes green next to the gold of the face. */
const MANE_DARK = '#9c3208';
const MANE = '#e8621a';
const MANE_LIGHT = '#ff9636';

export const lion: AnimalFace = {
  paintBack(ctx, r, fur) {
    const mane = mix(fur.deep, MANE, 0.8);
    ctx.save();
    ctx.scale(r, r);
    for (const [angle, to, bend] of [
      [-0.42, 1.68, -0.1],
      [0.42, 1.68, 0.1],
      [-0.21, 1.8, -0.06],
      [0.21, 1.8, 0.06],
      [0, 1.92, 0.05],
    ] as const) {
      lock(ctx, angle, 0.7, to, 0.24, bend, mane);
      lock(
        ctx,
        angle,
        0.7,
        to - 0.1,
        0.13,
        bend,
        mix(fur.main, MANE_LIGHT, 0.6)
      );
    }
    ctx.restore();
    bothSides(ctx, () =>
      ear(ctx, r, {
        angle: 0.82,
        reach: 1.8,
        width: 0.34,
        round: 1,
        color: fur.main,
        inner: '#8f3b1c',
      })
    );
  },
  paintHead(ctx, r, fur) {
    const dark = mix(fur.deep, MANE_DARK, 0.85);
    inDisc(ctx, r, () => {
      ctx.fillStyle = dark;
      ctx.fillRect(-1, -1, 2, 2);
      for (const [count, to, width, color] of [
        [18, 1.04, 0.15, mix(fur.deep, MANE, 0.85)],
        [15, 0.88, 0.12, mix(MANE_DARK, MANE, 0.45)],
        [13, 0.8, 0.12, mix(fur.main, MANE_LIGHT, 0.7)],
      ] as const) {
        for (let i = 0; i < count; i++) {
          const bend = 0.07 * Math.sin(i * 2.7);
          lock(ctx, ((i + 0.5) / count) * TAU, 0.4, to, width, bend, color);
        }
      }
      const face = ctx.createRadialGradient(0, -0.1, 0.05, 0, 0.1, 0.68);
      face.addColorStop(0, mix(fur.light, WHITE, 0.35));
      face.addColorStop(0.7, fur.light);
      face.addColorStop(1, mix(fur.light, fur.main, 0.75));
      ctx.fillStyle = face;
      ctx.beginPath();
      ctx.ellipse(0, 0.1, 0.66, 0.63, 0, 0, TAU);
      ctx.fill();
      // A tuft over the forehead ties the mane to the face.
      for (const [angle, to] of [
        [-0.35, 0.36],
        [0.35, 0.36],
        [0, 0.26],
      ] as const) {
        ctx.save();
        ctx.translate(0, -0.72);
        ctx.rotate(Math.PI);
        lock(ctx, angle, 0, to, 0.13, 0, mix(fur.deep, MANE, 0.8));
        ctx.restore();
      }
      for (const side of [-1, 1]) {
        oval(ctx, side * 0.16, 0.43, 0.23, 0.18, WHITE);
      }
      oval(ctx, 0, 0.6, 0.13, 0.09, WHITE);
    });
    brightRim(ctx, r, fur.main);
    blush(ctx, r * 0.76, '#ff6a3d', 0.42);
    eyes(ctx, r, { x: 0.3, y: -0.02, size: 0.14 });
    noseAndMouth(ctx, r, 0.27, '#7a2f24', 0.17);
  },
};
