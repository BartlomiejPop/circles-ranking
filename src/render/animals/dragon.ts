import { GOLD, INK, mix, WHITE, withAlpha } from '../color';
import { TAU } from '../math';
import {
  blush,
  bothSides,
  brightRim,
  inDisc,
  lock,
  oval,
  shadeFeet,
} from './parts';
import type { AnimalFace, Fur } from './types';

type Ctx = CanvasRenderingContext2D;

const NIGHT = '#1b1050';
const NEBULA_PINK = '#ff5fc8';
const NEBULA_BLUE = '#4fc3ff';

/** Angle, distance and size. The large ones are where the face is not. */
const STARS = [
  [-0.12, 0.84, 0.075],
  [0.62, 0.8, 0.05],
  [-0.72, 0.78, 0.06],
  [1.2, 0.86, 0.08],
  [-1.3, 0.84, 0.07],
  [1.75, 0.82, 0.045],
  [-1.85, 0.86, 0.05],
  [2.35, 0.85, 0.075],
  [-2.4, 0.83, 0.06],
  [2.85, 0.84, 0.045],
  [-2.95, 0.87, 0.055],
  [0.28, 0.9, 0.035],
  [-0.45, 0.9, 0.035],
  [0.92, 0.9, 0.035],
  [-1.02, 0.9, 0.035],
  [2.05, 0.9, 0.035],
  [-2.12, 0.9, 0.035],
] as const;

function star(ctx: Ctx, x: number, y: number, size: number, color = WHITE) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y - size);
  for (let i = 0; i < 4; i++) {
    const angle = (i / 4) * TAU;
    ctx.quadraticCurveTo(
      x,
      y,
      x + Math.cos(angle) * size,
      y + Math.sin(angle) * size
    );
  }
  ctx.quadraticCurveTo(x, y, x, y - size);
  ctx.fill();
}

/** The right horn, in radii. */
function horn(ctx: Ctx): void {
  const outline = (): void => {
    ctx.beginPath();
    ctx.moveTo(0.28, -0.62);
    ctx.bezierCurveTo(0.4, -1.2, 0.55, -1.55, 1.02, -1.76);
    ctx.bezierCurveTo(1.0, -1.45, 0.78, -1.2, 0.68, -0.62);
    ctx.closePath();
  };
  const ivory = ctx.createLinearGradient(0.3, -0.7, 0.95, -1.75);
  ivory.addColorStop(0, '#d98a1e');
  ivory.addColorStop(0.5, GOLD);
  ivory.addColorStop(1, '#fffbe0');
  outline();
  ctx.strokeStyle = withAlpha(INK, 0.55);
  ctx.lineWidth = 0.09;
  ctx.stroke();
  ctx.fillStyle = ivory;
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.strokeStyle = withAlpha('#a3560c', 0.75);
  ctx.lineWidth = 0.045;
  ctx.beginPath();
  for (const [x, y] of [
    [0.3, -0.78],
    [0.34, -0.96],
    [0.4, -1.42],
    [0.52, -1.58],
  ] as const) {
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + 0.25, y + 0.08, x + 0.5, y + 0.22);
  }
  ctx.stroke();
  ctx.restore();
}

function galaxy(ctx: Ctx, fur: Fur): void {
  ctx.fillStyle = mix(NIGHT, fur.deep, 0.15);
  ctx.fillRect(-1, -1, 2, 2);
  for (const [x, y, size, color] of [
    [-0.75, -0.5, 0.75, NEBULA_PINK],
    [0.8, -0.35, 0.75, NEBULA_BLUE],
    [0.55, 0.8, 0.7, NEBULA_PINK],
    [-0.65, 0.75, 0.7, NEBULA_BLUE],
    [0, -0.95, 0.6, fur.main],
  ] as const) {
    const cloud = ctx.createRadialGradient(x, y, 0, x, y, size);
    cloud.addColorStop(0, withAlpha(color, 0.55));
    cloud.addColorStop(1, withAlpha(color, 0));
    ctx.fillStyle = cloud;
    ctx.fillRect(-1, -1, 2, 2);
  }
}

function dragonEye(ctx: Ctx, x: number, y: number): void {
  oval(ctx, x, y, 0.22, 0.25, INK);
  const iris = ctx.createLinearGradient(0, y - 0.2, 0, y + 0.2);
  iris.addColorStop(0, '#ff8a1f');
  iris.addColorStop(0.5, GOLD);
  iris.addColorStop(1, '#fffbc4');
  ctx.fillStyle = iris;
  ctx.beginPath();
  ctx.ellipse(x, y + 0.01, 0.185, 0.215, 0, 0, TAU);
  ctx.fill();
  oval(ctx, x, y + 0.01, 0.1, 0.18, INK);
  oval(ctx, x - 0.06, y - 0.085, 0.08, 0.085, WHITE);
  oval(ctx, x + 0.065, y + 0.1, 0.032, 0.032, WHITE);
}

export const dragon: AnimalFace = {
  paintBack(ctx, r, fur) {
    ctx.save();
    ctx.scale(r, r);
    const fill = ctx.createLinearGradient(0, -0.9, 0, -2);
    fill.addColorStop(0, NIGHT);
    fill.addColorStop(0.42, '#5a2fd0');
    fill.addColorStop(0.68, mix(NEBULA_PINK, '#9a4dff', 0.4));
    fill.addColorStop(1, fur.main);
    const tufts = [
      [1.3, 1.72, 0.26, 0.3],
      [1.08, 1.9, 0.24, 0.22],
      [0.86, 1.72, 0.2, 0.12],
      [0.2, 1.78, 0.2, 0.16],
    ] as const;
    bothSides(ctx, () => {
      for (const [angle, to, width, bend] of tufts) {
        lock(ctx, angle, 0.7, to + 0.05, width + 0.04, bend, fur.light);
        lock(ctx, angle, 0.7, to, width, bend, fill);
      }
      horn(ctx);
    });
    lock(ctx, 0, 0.7, 2.05, 0.22, 0.06, fur.light);
    lock(ctx, 0, 0.7, 2, 0.18, 0.06, fill);
    for (const [x, y, size] of [
      [0.02, -1.62, 0.1],
      [1.42, -0.68, 0.09],
      [-1.4, -0.7, 0.09],
      [-0.42, -1.52, 0.06],
      [0.45, -1.5, 0.06],
    ] as const) {
      star(ctx, x, y, size);
    }
    ctx.restore();
    shadeFeet(ctx, r);
  },
  paintHead(ctx, r, fur) {
    inDisc(ctx, r, () => {
      galaxy(ctx, fur);
      // Light edges of locks make the galaxy look like fur.
      ctx.strokeStyle = withAlpha(fur.light, 0.6);
      ctx.lineWidth = 0.028;
      for (let i = 0; i < 16; i++) {
        const bend = 0.12 * Math.sin(i * 2.3);
        const fill = withAlpha(i % 2 ? fur.main : fur.light, 0.12);
        lock(ctx, ((i + 0.5) / 16) * TAU, 0.5, 0.97, 0.13, bend, fill);
        ctx.stroke();
      }
      for (const [angle, distance, size] of STARS) {
        star(
          ctx,
          Math.sin(angle) * distance,
          -Math.cos(angle) * distance,
          size * 1.5
        );
      }
      bothSides(ctx, () => horn(ctx));

      const face = ctx.createRadialGradient(0, -0.15, 0.05, 0, 0.08, 0.74);
      face.addColorStop(0, mix(fur.light, WHITE, 0.3));
      face.addColorStop(0.55, mix(fur.light, fur.main, 0.45));
      face.addColorStop(1, fur.main);
      // Fluffy cheeks: the locks have the colour of the edge of the face.
      bothSides(ctx, () => {
        for (const [angle, to] of [
          [1.3, 0.84],
          [1.62, 0.88],
          [1.95, 0.86],
          [2.3, 0.8],
        ] as const) {
          lock(ctx, angle, 0.4, to, 0.14, -0.05, fur.main);
        }
      });
      ctx.fillStyle = face;
      ctx.beginPath();
      ctx.ellipse(0, 0.08, 0.7, 0.62, 0, 0, TAU);
      ctx.fill();

      for (const [x, to, bend, color] of [
        [-0.46, 0.4, 0.14, '#5b35c9'],
        [0.46, 0.4, -0.14, '#5b35c9'],
        [-0.24, 0.5, 0.12, '#7a4dff'],
        [0.24, 0.5, -0.12, '#7a4dff'],
        [0, 0.48, 0.05, '#a582ff'],
      ] as const) {
        ctx.save();
        ctx.translate(x, -0.9);
        ctx.rotate(Math.PI);
        lock(ctx, 0, 0, to, 0.19, bend, color);
        ctx.restore();
      }
      star(ctx, 0, -0.29, 0.2, GOLD);
      star(ctx, 0, -0.29, 0.11, WHITE);

      oval(ctx, 0, 0.44, 0.36, 0.23, mix(fur.light, WHITE, 0.55));
      for (const x of [-0.35, 0.35]) dragonEye(ctx, x, 0.03);
      for (const side of [-1, 1]) {
        oval(ctx, side * 0.11, 0.35, 0.05, 0.035, fur.edge, side * 0.5);
      }
    });
    brightRim(ctx, r, fur.light, 0.25);
    blush(ctx, r * 0.88, '#ff5f8f', 0.34);

    ctx.save();
    ctx.scale(r, r);
    ctx.lineCap = 'round';
    ctx.strokeStyle = withAlpha(INK, 0.8);
    ctx.lineWidth = 0.04;
    ctx.beginPath();
    ctx.moveTo(-0.2, 0.48);
    ctx.quadraticCurveTo(-0.1, 0.6, 0, 0.5);
    ctx.quadraticCurveTo(0.1, 0.6, 0.2, 0.48);
    ctx.stroke();
    bothSides(ctx, () => {
      ctx.fillStyle = WHITE;
      ctx.beginPath();
      ctx.moveTo(0.11, 0.54);
      ctx.lineTo(0.15, 0.64);
      ctx.lineTo(0.19, 0.5);
      ctx.fill();
      for (const [width, color] of [
        [0.085, withAlpha(INK, 0.45)],
        [0.05, '#fff3b0'],
      ] as const) {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.moveTo(0.3, 0.42);
        ctx.bezierCurveTo(0.52, 0.32, 0.6, 0.72, 0.84, 0.46);
        ctx.stroke();
      }
    });
    ctx.restore();
  },
};
