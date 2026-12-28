import { WHITE } from '../color';
import {
  blush,
  bothSides,
  ear,
  eyes,
  furBall,
  noseAndMouth,
  oval,
  whiskers,
} from './parts';
import type { AnimalFace } from './types';

export const rabbit: AnimalFace = {
  paintBack(ctx, r, fur) {
    bothSides(ctx, () =>
      ear(ctx, r, {
        angle: 0.32,
        reach: 2.02,
        width: 0.25,
        round: 0.75,
        color: fur.main,
        inner: '#ffd9e6',
      })
    );
  },
  paintHead(ctx, r, fur) {
    furBall(ctx, r, fur);
    for (const side of [-1, 1]) {
      oval(ctx, side * r * 0.17, r * 0.38, r * 0.23, r * 0.19, WHITE);
    }
    // Two front teeth.
    ctx.fillStyle = WHITE;
    ctx.fillRect(-r * 0.08, r * 0.42, r * 0.16, r * 0.17);
    blush(ctx, r);
    whiskers(ctx, r);
    eyes(ctx, r);
    noseAndMouth(ctx, r);
  },
};
