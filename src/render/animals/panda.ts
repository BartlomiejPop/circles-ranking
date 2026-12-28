import { mix, WHITE, withAlpha } from '../color';
import {
  blush,
  bothSides,
  ear,
  eyes,
  furBall,
  noseAndMouth,
  NOSE_DARK,
  oval,
} from './parts';
import type { AnimalFace, Fur } from './types';

type Ctx = CanvasRenderingContext2D;

const COAL = '#1d1a26';

/** The hue is only a soft shade near the rim: a green face is not a panda. */
const snow = (fur: Fur): Fur => ({
  light: WHITE,
  main: '#fdfdf8',
  deep: mix(fur.light, WHITE, 0.55),
  edge: fur.main,
});

export const panda: AnimalFace = {
  paintBack(ctx, r) {
    bothSides(ctx, () =>
      ear(ctx, r, {
        angle: 0.7,
        reach: 1.86,
        width: 0.46,
        round: 1,
        color: COAL,
        inner: '#4a4358',
      })
    );
  },
  paintHead(ctx, r, fur) {
    furBall(ctx, r, snow(fur));
    for (const side of [-1, 1]) {
      oval(
        ctx,
        side * r * 0.41,
        -r * 0.02,
        r * 0.25,
        r * 0.34,
        COAL,
        side * 0.55
      );
    }
    eyes(ctx, r, { x: 0.37, y: -0.06, size: 0.15, color: '#050409' });
    blush(ctx, r, '#ff6f91', 0.42);
    bamboo(ctx, r, fur);
    noseAndMouth(ctx, r, 0.32, NOSE_DARK, 0.13);
  },
};

/** A leaf in the corner of the mouth. */
function bamboo(ctx: Ctx, r: number, fur: Fur): void {
  ctx.save();
  ctx.translate(r * 0.16, r * 0.56);
  ctx.rotate(0.35);
  ctx.strokeStyle = fur.deep;
  ctx.lineWidth = r * 0.05;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(r * 0.2, 0);
  ctx.stroke();
  for (const [angle, length] of [
    [-0.45, 0.4],
    [0.3, 0.34],
  ] as const) {
    ctx.save();
    ctx.translate(r * 0.15, 0);
    ctx.rotate(angle);
    ctx.fillStyle = mix(fur.deep, fur.edge, 0.35);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(r * length * 0.4, -r * 0.13, r * length, 0);
    ctx.quadraticCurveTo(r * length * 0.4, r * 0.13, 0, 0);
    ctx.fill();
    ctx.strokeStyle = withAlpha(WHITE, 0.5);
    ctx.lineWidth = r * 0.02;
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}
