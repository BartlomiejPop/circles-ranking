import {
  cacheGradient,
  createGlow,
  createTwinkle,
  drawCentred,
  setAlpha,
} from '../canvas';
import { fill, fract, random, TAU } from '../math';
import { withAlpha } from '../palette';
import type { SceneFactory } from '../types';

const HORIZON = 0.6;
const ROWS = 14;
const COLUMNS = 13;
const SUN_SLITS = 6;

/** Stage 3: a synthwave road that runs to a sun on the horizon. */
export const createNeon: SceneFactory = palette => {
  const haze = createGlow(palette.accent);
  const star = createTwinkle(palette.accentAlt);
  const stars = fill(36, () => ({
    x: Math.random(),
    y: random(0, HORIZON * 0.85),
    size: random(5, 14),
    phase: random(0, TAU),
  }));
  const gridStroke = cacheGradient((ctx, _width, height) => {
    const gradient = ctx.createLinearGradient(0, height * HORIZON, 0, height);
    gradient.addColorStop(0, withAlpha(palette.accent, 0.1));
    gradient.addColorStop(0.35, withAlpha(palette.accent, 0.7));
    gradient.addColorStop(1, withAlpha(palette.accentAlt, 1));
    return gradient;
  });
  const sunFill = cacheGradient((ctx, _width, height) => {
    const gradient = ctx.createLinearGradient(
      0,
      height * (HORIZON - 0.3),
      0,
      height * HORIZON
    );
    gradient.addColorStop(0, withAlpha('#ffd76b', 1));
    gradient.addColorStop(1, withAlpha(palette.accent, 0.8));
    return gradient;
  });

  function drawSun(
    ctx: CanvasRenderingContext2D,
    x: number,
    horizon: number,
    radius: number
  ): void {
    // Slices of a half disc. The gaps get wider near the horizon.
    ctx.beginPath();
    for (let i = 0; i < SUN_SLITS; i++) {
      const top = radius * (1 - i / SUN_SLITS);
      const gap = (radius / SUN_SLITS) * (0.08 + 0.09 * i);
      const bottom = radius * (1 - (i + 1) / SUN_SLITS) + gap;
      const topHalf = Math.sqrt(Math.max(radius ** 2 - top ** 2, 0));
      const bottomHalf = Math.sqrt(Math.max(radius ** 2 - bottom ** 2, 0));
      const middle = (top + bottom) / 2;
      const middleHalf = Math.sqrt(Math.max(radius ** 2 - middle ** 2, 0));
      // The control point puts the curve through the middle of the arc.
      const control = 2 * middleHalf - (topHalf + bottomHalf) / 2;
      ctx.moveTo(x - topHalf, horizon - top);
      ctx.lineTo(x + topHalf, horizon - top);
      ctx.quadraticCurveTo(
        x + control,
        horizon - middle,
        x + bottomHalf,
        horizon - bottom
      );
      ctx.lineTo(x - bottomHalf, horizon - bottom);
      ctx.quadraticCurveTo(
        x - control,
        horizon - middle,
        x - topHalf,
        horizon - top
      );
    }
    ctx.fill();
  }

  return {
    resize() {},
    update() {},
    draw(ctx, { width, height, minSide, time, alpha }) {
      const x = width / 2;
      const horizon = height * HORIZON;
      const floor = height - horizon;
      ctx.globalCompositeOperation = 'lighter';

      for (const { x: starX, y: starY, size, phase } of stars) {
        setAlpha(ctx, (0.35 + 0.25 * Math.sin(time * 1.4 + phase)) * alpha);
        drawCentred(ctx, star, starX * width, starY * height, size);
      }

      setAlpha(ctx, 0.2 * alpha);
      ctx.fillStyle = sunFill(ctx, width, height);
      drawSun(ctx, x, horizon, minSide * 0.27);

      setAlpha(ctx, 0.45 * alpha);
      drawCentred(ctx, haze, x, horizon, width * 1.6, height * 0.32);

      ctx.beginPath();
      const scroll = fract(time * 0.9);
      for (let row = 0; row < ROWS; row++) {
        const y = horizon + floor * ((row + scroll) / ROWS) ** 2.4;
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
      }
      const spacing = Math.max(width, height) * 0.17;
      for (let column = -COLUMNS; column <= COLUMNS; column++) {
        ctx.moveTo(x + column * spacing * 0.12, horizon);
        ctx.lineTo(x + column * spacing, height);
      }
      ctx.strokeStyle = gridStroke(ctx, width, height);
      setAlpha(ctx, 0.13 * alpha);
      ctx.lineWidth = 5;
      ctx.stroke();
      setAlpha(ctx, 0.42 * alpha);
      ctx.lineWidth = 1.4;
      ctx.stroke();
    },
  };
};
