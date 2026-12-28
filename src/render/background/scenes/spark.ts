import {
  createGlow,
  createTail,
  createTwinkle,
  drawCentred,
  setAlpha,
} from '../canvas';
import { countForArea, fill, fract, random, TAU } from '../math';
import type { SceneFactory } from '../types';

const MAX_SPARKS = 80;

/** Stage 1: small stars with a tail that shoot up from a glowing floor. */
export const createSpark: SceneFactory = palette => {
  const floor = createGlow(palette.accentAlt);
  const looks = [palette.accent, palette.accentAlt].map(color => ({
    star: createTwinkle(color),
    tail: createTail(color),
  }));
  const sparks = fill(MAX_SPARKS, index => {
    const depth = random(0.35, 1);
    return {
      look: looks[index % 3 === 0 ? 1 : 0],
      x: Math.random(),
      y: Math.random(),
      depth,
      rise: depth * random(0.09, 0.17),
      phase: random(0, TAU),
    };
  });
  let count = MAX_SPARKS;

  return {
    resize(width, height) {
      count = countForArea(width, height, 14_000, 24, MAX_SPARKS);
    },
    update() {},
    draw(ctx, { width, height, minSide, time, speed, alpha }) {
      ctx.globalCompositeOperation = 'lighter';
      setAlpha(ctx, 0.25 * alpha);
      drawCentred(ctx, floor, width / 2, height, width * 1.5, height * 0.7);

      const unit = minSide / 700 + 0.5;
      for (let i = 0; i < count; i++) {
        const spark = sparks[i];
        if (!spark?.look) break;
        const progress = fract(spark.y + time * spark.rise);
        const x =
          (spark.x + Math.sin(time * 0.8 + spark.phase) * 0.012) * width;
        const y = (1.05 - progress * 1.15) * height;
        const twinkle = 0.65 + 0.35 * Math.sin(time * 5 + spark.phase);
        // A spark burns out on its way up.
        const strength = (1 - progress) ** 0.7 * spark.depth * alpha;
        const tail = (26 + 60 * speed) * spark.depth * unit;
        setAlpha(ctx, 0.32 * strength);
        ctx.drawImage(spark.look.tail, x - unit, y, 2 * unit, tail);
        setAlpha(ctx, 0.75 * strength * twinkle);
        drawCentred(ctx, spark.look.star, x, y, 24 * spark.depth * unit);
      }
    },
  };
};
