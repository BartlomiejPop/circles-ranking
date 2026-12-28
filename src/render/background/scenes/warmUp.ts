import { createGlow, drawCentred, setAlpha } from '../canvas';
import { countForArea, fill, fract, random, TAU } from '../math';
import type { SceneFactory } from '../types';

const MAX_ORBS = 24;

/** Stage 0: large blurred lights that float up slowly. */
export const createWarmUp: SceneFactory = palette => {
  const sprites = [createGlow(palette.accent), createGlow(palette.accentAlt)];
  const orbs = fill(MAX_ORBS, index => ({
    sprite: sprites[index % sprites.length] as HTMLCanvasElement,
    x: Math.random(),
    y: Math.random(),
    size: random(0.22, 0.62),
    rise: random(0.008, 0.024),
    phase: random(0, TAU),
    alpha: random(0.1, 0.24),
  }));
  let count = MAX_ORBS;

  return {
    resize(width, height) {
      count = countForArea(width, height, 50_000, 10, MAX_ORBS);
    },
    update() {},
    draw(ctx, { width, height, minSide, time, alpha }) {
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < count; i++) {
        const orb = orbs[i];
        if (!orb) break;
        // The path is longer than the screen, so that an orb never pops.
        const y = 1.35 - fract(orb.y + time * orb.rise) * 1.7;
        const x = orb.x + Math.sin(time * 0.17 + orb.phase) * 0.05;
        const breath = 0.75 + 0.25 * Math.sin(time * 0.6 + orb.phase);
        setAlpha(ctx, orb.alpha * breath * alpha);
        drawCentred(ctx, orb.sprite, x * width, y * height, orb.size * minSide);
      }
    },
  };
};
