import {
  cacheGradient,
  createGlow,
  createTwinkle,
  drawCentred,
  fillRays,
  setAlpha,
  strokeSoftCircle,
} from '../canvas';
import { countForArea, fill, fract, random, TAU } from '../math';
import { withAlpha } from '../palette';
import type { SceneFactory } from '../types';

const MAX_DUST = 120;
const SUN_Y = 1.08;
const RAYS = 15;
const SHOCKS = 3;

/** Stage 9: a huge sun under the bottom edge, its rays, and gold dust. */
export const createSupernova: SceneFactory = palette => {
  const corona = createGlow(palette.accent, 256);
  const heart = createGlow(palette.accentAlt, 256);
  const glitter = createTwinkle(palette.accent);
  const rays = fill(RAYS, index => ({
    angle: -Math.PI + ((index + 0.5) / RAYS) * Math.PI,
    spread: random(0.025, 0.07),
  }));
  const rayFill = cacheGradient((ctx, width, height) => {
    const x = width / 2;
    const y = height * SUN_Y;
    const reach = Math.hypot(width / 2, height * SUN_Y);
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, reach);
    gradient.addColorStop(0, withAlpha(palette.accent, 0.95));
    gradient.addColorStop(0.5, withAlpha(palette.accent, 0.45));
    gradient.addColorStop(1, withAlpha(palette.accentAlt, 0.05));
    return gradient;
  });
  const dust = fill(MAX_DUST, () => ({
    x: Math.random(),
    y: Math.random(),
    rise: random(0.02, 0.075),
    size: random(10, 32),
    phase: random(0, TAU),
  }));
  let count = MAX_DUST;

  return {
    resize(width, height) {
      count = countForArea(width, height, 9_500, 36, MAX_DUST);
    },
    update() {},
    draw(ctx, { width, height, minSide, time, alpha }) {
      const x = width / 2;
      const y = height * SUN_Y;
      const reach = Math.hypot(width / 2, y);
      ctx.globalCompositeOperation = 'lighter';

      ctx.fillStyle = rayFill(ctx, width, height);
      // Low, because the targets of this stage are gold too.
      setAlpha(ctx, 0.14 * alpha);
      fillRays(ctx, rays, x, y, reach, Math.sin(time * 0.21) * 0.14);
      setAlpha(ctx, 0.09 * alpha);
      fillRays(ctx, rays, x, y, reach, Math.sin(time * 0.16 + 2) * 0.2);

      const swell = 1 + 0.05 * Math.sin(time * 1.3);
      setAlpha(ctx, 0.4 * alpha);
      drawCentred(ctx, heart, x, y, width * 1.4 * swell, height * 0.7 * swell);
      setAlpha(ctx, 0.6 * alpha);
      drawCentred(ctx, corona, x, y, width * 0.8 * swell, height * 0.4);

      ctx.strokeStyle = palette.accent;
      for (let i = 0; i < SHOCKS; i++) {
        const progress = fract(time * 0.11 + i / SHOCKS);
        strokeSoftCircle(
          ctx,
          x,
          y,
          (0.15 + progress * 0.9) * reach,
          minSide * (0.004 + progress * 0.01),
          0.18 * Math.sin(Math.PI * progress) * alpha
        );
      }

      const unit = minSide / 900 + 0.45;
      for (let i = 0; i < count; i++) {
        const grain = dust[i];
        if (!grain) break;
        const progress = fract(grain.y + time * grain.rise);
        // The dust spreads out from the sun on its way up.
        const spread = 0.75 + 0.45 * progress;
        const across =
          0.5 +
          (grain.x - 0.5) * spread * 1.2 +
          Math.sin(time * 0.7 + grain.phase) * 0.015;
        const glint = 0.5 + 0.5 * Math.sin(time * 3 + grain.phase);
        setAlpha(
          ctx,
          0.8 * glint * glint * Math.sin(Math.PI * progress) * alpha
        );
        drawCentred(
          ctx,
          glitter,
          across * width,
          (1.02 - progress * 1.04) * height,
          grain.size * unit
        );
      }
    },
  };
};
