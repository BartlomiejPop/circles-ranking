import {
  createCurtain,
  createTwinkle,
  drawCentred,
  setAlpha,
  type Sprite,
} from '../canvas';
import { countForArea, fill, random, TAU } from '../math';
import type { SceneFactory } from '../types';

const HILL_STEPS = 32;

interface Ribbon {
  sprite: Sprite;
  /** Foot of the ribbon and its height, as parts of the canvas height. */
  y: number;
  height: number;
  pace: number;
  waves: number;
  phase: number;
}

/** Stage 6: curtains of polar light over dark hills. */
export const createAurora: SceneFactory = ({ accent, accentAlt }) => {
  const green = createCurtain(accent, accentAlt);
  const violet = createCurtain(accentAlt, accent);
  const star = createTwinkle('#d9fff0');
  const ribbons: Ribbon[] = [
    { sprite: violet, y: 0.4, height: 0.42, pace: 0.21, waves: 5, phase: 1 },
    { sprite: green, y: 0.55, height: 0.5, pace: -0.27, waves: 6.5, phase: 3 },
    { sprite: green, y: 0.74, height: 0.44, pace: 0.33, waves: 4.2, phase: 5 },
  ];
  const stars = fill(50, () => ({
    x: Math.random(),
    y: random(0, 0.8),
    size: random(4, 12),
    phase: random(0, TAU),
  }));
  let strips = 40;

  return {
    resize(width, height) {
      strips = countForArea(width, height, 22_000, 26, 56);
    },
    update() {},
    draw(ctx, { width, height, time, alpha }) {
      ctx.globalCompositeOperation = 'lighter';
      for (const { x, y, size, phase } of stars) {
        setAlpha(ctx, (0.4 + 0.3 * Math.sin(time * 1.3 + phase)) * alpha);
        drawCentred(ctx, star, x * width, y * height, size);
      }

      const step = width / strips;
      for (const { sprite, y, height: tall, pace, waves, phase } of ribbons) {
        for (let i = -1; i <= strips; i++) {
          const across = i / strips;
          const flow = across * waves + time * pace + phase;
          const foot = y + 0.07 * Math.sin(flow) + 0.035 * Math.sin(flow * 2.3);
          const reach = tall * (0.8 + 0.2 * Math.sin(flow * 1.7 + time * 0.4));
          // Bright folds that walk along the ribbon.
          const fold = 0.55 + 0.45 * Math.sin(flow * 3.1 - time * 0.7);
          setAlpha(ctx, (0.05 + 0.15 * fold) * alpha);
          ctx.drawImage(
            sprite,
            i * step - step,
            (foot - reach) * height,
            step * 3,
            reach * height
          );
        }
      }

      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#02110e';
      for (let layer = 0; layer < 2; layer++) {
        setAlpha(ctx, (0.35 + layer * 0.25) * alpha);
        ctx.beginPath();
        ctx.moveTo(0, height);
        for (let i = 0; i <= HILL_STEPS; i++) {
          const across = i / HILL_STEPS;
          const top =
            0.13 -
            layer * 0.055 +
            0.03 * Math.sin(across * 9 + layer * 2) +
            0.012 * Math.sin(across * 23 + layer * 5);
          ctx.lineTo(across * width, height * (1 - top));
        }
        ctx.lineTo(width, height);
        ctx.fill();
      }
    },
  };
};
