import {
  cacheGradient,
  createGlow,
  drawCentred,
  setAlpha,
  strokeSoftCircle,
} from '../canvas';
import { countForArea, fract } from '../math';
import { withAlpha } from '../palette';
import type { SceneFactory } from '../types';

const RINGS = 6;

/** Two short beats and a rest, 0 to 1. */
function heartbeat(time: number): number {
  const t = fract(time * 0.7);
  const beat = (at: number) => Math.exp(-(((t - at) * 14) ** 2));
  return beat(0.15) + 0.6 * beat(0.38);
}

/** Stage 2: a heartbeat. Wide rings from the centre and a sound meter below. */
export const createPulse: SceneFactory = palette => {
  const glow = createGlow(palette.accent);
  const barFill = cacheGradient((ctx, _width, height) => {
    const gradient = ctx.createLinearGradient(0, height * 0.72, 0, height);
    gradient.addColorStop(0, withAlpha(palette.accentAlt, 0.9));
    gradient.addColorStop(1, withAlpha(palette.accent, 0.25));
    return gradient;
  });
  let bars = 24;

  return {
    resize(width, height) {
      bars = countForArea(width, height, 22_000, 18, 56);
    },
    update() {},
    draw(ctx, { width, height, minSide, time, reducedMotion, alpha }) {
      const beat = reducedMotion ? 0.4 : heartbeat(time);
      const x = width / 2;
      const y = height / 2;
      ctx.globalCompositeOperation = 'lighter';
      setAlpha(ctx, (0.1 + 0.08 * beat) * alpha);
      drawCentred(ctx, glow, x, y, minSide * (1.2 + 0.15 * beat));

      const reach = Math.hypot(width, height) / 2;
      for (let i = 0; i < RINGS; i++) {
        const progress = fract(time * 0.09 + i / RINGS);
        ctx.strokeStyle = i % 2 === 0 ? palette.accent : palette.accentAlt;
        // Wide and faint, so that nobody takes one for a timer ring.
        strokeSoftCircle(
          ctx,
          x,
          y,
          (0.12 + progress * 0.95) * reach,
          minSide * (0.005 + progress * 0.018),
          0.17 * Math.sin(Math.PI * progress) * alpha
        );
      }

      const step = width / bars;
      ctx.fillStyle = barFill(ctx, width, height);
      setAlpha(ctx, 0.24 * alpha);
      ctx.beginPath();
      for (let i = 0; i < bars; i++) {
        const wave =
          0.5 +
          0.28 * Math.sin(time * 2.1 + i * 0.7) +
          0.22 * Math.sin(time * 3.3 - i * 1.3);
        const barHeight = height * (0.02 + wave * (0.08 + 0.09 * beat));
        ctx.rect((i + 0.18) * step, height - barHeight, step * 0.64, barHeight);
      }
      ctx.fill();
    },
  };
};
