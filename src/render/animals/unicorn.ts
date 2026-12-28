import { INK, mix, WHITE, withAlpha } from '../color';
import {
  blush,
  bothSides,
  brightRim,
  ear,
  eyes,
  inDisc,
  lock,
  oval,
  shadeFeet,
} from './parts';
import type { AnimalFace } from './types';

type Ctx = CanvasRenderingContext2D;

const PINK = '#ff7fc4';
const PURPLE = '#a96bff';
const BLUE = '#5cc4ff';
const HORN_FOOT = -0.42;
const HORN_TIP = -2.06;

/** In radii. Both pictures draw it whole, so that the two halves meet. */
function horn(ctx: Ctx): void {
  const halfWidth = 0.23;
  const outline = (grow: number): void => {
    ctx.beginPath();
    ctx.moveTo(-halfWidth - grow, HORN_FOOT);
    ctx.quadraticCurveTo(0, HORN_FOOT + 0.16, halfWidth + grow, HORN_FOOT);
    ctx.lineTo(grow * 0.5, HORN_TIP);
    ctx.lineTo(-grow * 0.5, HORN_TIP);
    ctx.closePath();
  };
  ctx.fillStyle = withAlpha('#b5650a', 0.9);
  outline(0.045);
  ctx.fill();
  const gold = ctx.createLinearGradient(-halfWidth, 0, halfWidth, 0);
  gold.addColorStop(0, '#fff6c2');
  gold.addColorStop(0.45, '#ffd447');
  gold.addColorStop(1, '#f29a1f');
  ctx.save();
  outline(0);
  ctx.clip();
  ctx.fillStyle = gold;
  ctx.fillRect(-1, HORN_TIP, 2, 2);
  ctx.strokeStyle = '#c9700f';
  ctx.lineWidth = 0.05;
  ctx.beginPath();
  for (let y = HORN_FOOT; y > HORN_TIP; y -= 0.2) {
    ctx.moveTo(-0.3, y + 0.1);
    ctx.quadraticCurveTo(0, y + 0.08, 0.3, y - 0.12);
  }
  ctx.stroke();
  ctx.restore();
}

export const unicorn: AnimalFace = {
  paintBack(ctx, r, fur) {
    ctx.save();
    ctx.scale(r, r);
    for (const [angle, to, bend, color] of [
      [1.3, 1.7, 0.34, BLUE],
      [1.06, 1.82, 0.32, PURPLE],
      [0.8, 1.92, 0.3, PINK],
      [0.24, 1.78, 0.2, BLUE],
    ] as const) {
      lock(ctx, angle, 0.7, to + 0.05, 0.27, bend, WHITE);
      lock(ctx, angle, 0.7, to, 0.23, bend, color);
    }
    ctx.restore();
    bothSides(ctx, () =>
      ear(ctx, r, {
        angle: 0.58,
        reach: 1.84,
        width: 0.25,
        round: 0.2,
        color: mix(fur.light, WHITE, 0.7),
        inner: '#ffb3dc',
      })
    );
    ctx.save();
    ctx.scale(r, r);
    horn(ctx);
    ctx.restore();
    shadeFeet(ctx, r);
  },
  paintHead(ctx, r, fur) {
    inDisc(ctx, r, () => {
      const coat = ctx.createRadialGradient(-0.15, -0.15, 0.2, 0, 0, 1);
      coat.addColorStop(0, WHITE);
      coat.addColorStop(0.6, mix(fur.light, WHITE, 0.65));
      coat.addColorStop(1, fur.light);
      ctx.fillStyle = coat;
      ctx.fillRect(-1, -1, 2, 2);
      oval(ctx, 0, 0.62, 0.46, 0.32, '#ffd9ee');

      brightRim(ctx, 1, fur.light);
      // The mane falls from the horn along the right side, in waves.
      for (const [offset, color] of [
        [0, BLUE],
        [0.12, PURPLE],
        [0.24, PINK],
        [0.38, '#ffd0ec'],
      ] as const) {
        const x = 0.53 + offset;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(-0.05, -1);
        ctx.bezierCurveTo(0.2, -0.55, x + 0.08, -0.62, x + 0.08, -0.2);
        ctx.bezierCurveTo(x + 0.08, 0.05, x - 0.02, 0.1, x, 0.32);
        ctx.bezierCurveTo(x + 0.02, 0.5, x - 0.2, 0.6, x - 0.22, 1);
        ctx.lineTo(1.2, 1);
        ctx.lineTo(1.2, -1);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = withAlpha(WHITE, 0.7);
        ctx.lineWidth = 0.025;
        ctx.stroke();
      }
      // The forelock on the other side of the horn.
      for (const [angle, to, color] of [
        [1.85, 0.85, BLUE],
        [2.12, 0.82, PURPLE],
        [2.42, 0.68, PINK],
      ] as const) {
        ctx.save();
        ctx.translate(-0.02, -0.92);
        lock(ctx, -angle, 0, to, 0.17, 0.14, color);
        ctx.restore();
      }
      horn(ctx);
    });
    brightRim(ctx, r, fur.light, 0);
    blush(ctx, r * 0.85, '#ff5fae', 0.36);
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(1.3, r * 0.045);
    ctx.lineCap = 'round';
    bothSides(ctx, () => {
      ctx.beginPath();
      for (const [x, y, toX, toY] of [
        [0.47, -0.08, 0.62, -0.2],
        [0.51, 0.0, 0.69, -0.07],
        [0.52, 0.08, 0.69, 0.06],
      ] as const) {
        ctx.moveTo(x * r, y * r);
        ctx.lineTo(toX * r, toY * r);
      }
      ctx.stroke();
    });
    eyes(ctx, r, { x: 0.36, y: 0.08, size: 0.17, color: '#3a1a6b' });
    for (const side of [-1, 1]) {
      oval(ctx, side * r * 0.14, r * 0.54, r * 0.04, r * 0.055, '#c0609a');
    }
    ctx.strokeStyle = '#a84a86';
    ctx.lineWidth = Math.max(1.3, r * 0.04);
    ctx.beginPath();
    ctx.moveTo(-r * 0.15, r * 0.69);
    ctx.quadraticCurveTo(0, r * 0.83, r * 0.15, r * 0.69);
    ctx.stroke();
  },
};
