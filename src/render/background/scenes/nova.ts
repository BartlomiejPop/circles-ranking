import type { StagePalette } from '../../../core/stages';
import {
  cacheGradient,
  createGlow,
  drawCentred,
  fillRays,
  setAlpha,
  type Ray,
} from '../canvas';
import { countForArea, fill, fract, random, TAU } from '../math';
import { withAlpha } from '../palette';
import type { Scene } from '../types';

const MAX_DEBRIS = 70;
const CENTRE_Y = 0.46;

function makeRays(count: number): Ray[] {
  return fill(count, index => ({
    angle: (index / count) * TAU + random(-0.06, 0.06),
    spread: random(0.02, 0.065),
  }));
}

/** Clear at the star, strongest a little away from it, gone at the corners. */
function rayFill(color: string) {
  return cacheGradient((ctx, width, height) => {
    const x = width / 2;
    const y = height * CENTRE_Y;
    const reach = Math.hypot(width, height) * 0.62;
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, reach);
    gradient.addColorStop(0, withAlpha(color, 0.15));
    gradient.addColorStop(0.3, withAlpha(color, 0.75));
    gradient.addColorStop(1, withAlpha(color, 0));
    return gradient;
  });
}

/** Stage 7: a star with two sets of rays that turn against each other. */
export function createNova(palette: StagePalette, rayCount = 20): Scene {
  const core = createGlow(palette.accent, 256);
  const spike = createGlow(palette.accentAlt);
  const layers = [
    {
      rays: makeRays(Math.ceil(rayCount * 0.55)),
      fill: rayFill(palette.accent),
      turn: 0.09,
    },
    {
      rays: makeRays(Math.floor(rayCount * 0.45)),
      fill: rayFill(palette.accentAlt),
      turn: -0.06,
    },
  ];
  const debris = fill(MAX_DEBRIS, () => ({
    angle: random(0, TAU),
    start: Math.random(),
    pace: random(0.06, 0.15),
    size: random(5, 14),
  }));
  let count = MAX_DEBRIS;

  return {
    resize(width, height) {
      count = countForArea(width, height, 16_000, 24, MAX_DEBRIS);
    },
    update() {},
    draw(ctx, { width, height, minSide, time, alpha }) {
      const x = width / 2;
      const y = height * CENTRE_Y;
      const reach = Math.hypot(width, height) * 0.62;
      ctx.globalCompositeOperation = 'lighter';

      setAlpha(ctx, 0.2 * alpha);
      for (const layer of layers) {
        ctx.fillStyle = layer.fill(ctx, width, height);
        fillRays(ctx, layer.rays, x, y, reach, time * layer.turn);
      }

      const swell = 1 + 0.06 * Math.sin(time * 1.6);
      setAlpha(ctx, 0.22 * alpha);
      drawCentred(ctx, core, x, y, minSide * 0.95 * swell);
      setAlpha(ctx, 0.4 * alpha);
      drawCentred(ctx, spike, x, y, minSide * 1.5 * swell, minSide * 0.016);
      drawCentred(ctx, spike, x, y, minSide * 0.016, minSide * 1.1 * swell);

      for (let i = 0; i < count; i++) {
        const piece = debris[i];
        if (!piece) break;
        const progress = fract(piece.start + time * piece.pace);
        const distance = (0.1 + progress * 0.9) * reach;
        const angle = piece.angle + time * 0.03;
        setAlpha(ctx, 0.7 * Math.sin(Math.PI * progress) * alpha);
        drawCentred(
          ctx,
          spike,
          x + Math.cos(angle) * distance,
          y + Math.sin(angle) * distance,
          piece.size * (0.5 + progress)
        );
      }
    },
  };
}
