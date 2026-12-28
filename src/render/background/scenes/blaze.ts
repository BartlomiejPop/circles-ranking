import { cacheGradient, createGlow, drawCentred, setAlpha } from '../canvas';
import { countForArea, fill, fract, random, TAU } from '../math';
import { withAlpha } from '../palette';
import type { SceneFactory } from '../types';

const MAX_EMBERS = 110;
const FLAME_LAYERS = 3;
const FLAME_STEPS = 40;
/** Deeper than the accent, so that an orange target stays clear. */
const DEEP_RED = '#c81e0a';

/** Stage 4: flames along the bottom edge and embers in the hot air. */
export const createBlaze: SceneFactory = palette => {
  const heat = createGlow(DEEP_RED);
  const sprites = [createGlow(palette.accent), createGlow(palette.accentAlt)];
  const embers = fill(MAX_EMBERS, index => ({
    sprite: sprites[index % sprites.length] as HTMLCanvasElement,
    x: Math.random(),
    y: Math.random(),
    size: random(5, 17),
    rise: random(0.07, 0.2),
    sway: random(0.01, 0.045),
    phase: random(0, TAU),
  }));
  const flameFill = cacheGradient((ctx, _width, height) => {
    const gradient = ctx.createLinearGradient(0, height * 0.8, 0, height);
    gradient.addColorStop(0, withAlpha(DEEP_RED, 0));
    gradient.addColorStop(0.55, withAlpha(DEEP_RED, 0.8));
    gradient.addColorStop(1, withAlpha(palette.accent, 0.8));
    return gradient;
  });
  let count = MAX_EMBERS;

  return {
    resize(width, height) {
      count = countForArea(width, height, 9_500, 34, MAX_EMBERS);
    },
    update() {},
    draw(ctx, { width, height, minSide, time, energy, alpha }) {
      ctx.globalCompositeOperation = 'lighter';
      const flicker = 0.92 + 0.08 * Math.sin(time * 3.1) * Math.sin(time * 1.9);
      setAlpha(ctx, 0.4 * flicker * alpha);
      drawCentred(
        ctx,
        heat,
        width / 2,
        height * 1.04,
        width * 1.7,
        height * 0.5
      );

      ctx.fillStyle = flameFill(ctx, width, height);
      for (let layer = 0; layer < FLAME_LAYERS; layer++) {
        const reach = height * (0.17 - layer * 0.04) * (0.8 + 0.35 * energy);
        setAlpha(ctx, 0.2 * alpha);
        ctx.beginPath();
        ctx.moveTo(0, height);
        for (let step = 0; step <= FLAME_STEPS; step++) {
          const across = step / FLAME_STEPS;
          const wave =
            Math.sin(across * 17 + time * (1.3 + layer * 0.5) + layer * 2) *
            Math.sin(across * 7.3 - time * 0.9 + layer * 4);
          const lick = Math.sin(across * 41 - time * 3.4 + layer);
          const tongue = 0.55 + 0.35 * wave + 0.1 * lick;
          ctx.lineTo(across * width, height - reach * tongue);
        }
        ctx.lineTo(width, height);
        ctx.fill();
      }

      const unit = minSide / 900 + 0.45;
      for (let i = 0; i < count; i++) {
        const ember = embers[i];
        if (!ember) break;
        const progress = fract(ember.y + time * ember.rise);
        // The sway grows with the height, as in rising hot air.
        const sway =
          Math.sin(time * 1.7 + ember.phase + progress * 7) *
          ember.sway *
          (0.4 + progress);
        const flash = 0.6 + 0.4 * Math.sin(time * 7 + ember.phase * 3);
        setAlpha(ctx, 0.85 * (1 - progress) * flash * alpha);
        drawCentred(
          ctx,
          ember.sprite,
          (ember.x + sway) * width,
          (1.03 - progress * 1.05) * height,
          ember.size * unit * (1.1 - progress * 0.5)
        );
      }
    },
  };
};
