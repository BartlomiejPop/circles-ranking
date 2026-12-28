import { createGlow, drawCentred, setAlpha } from '../canvas';
import { countForArea, fill, random } from '../math';
import type { SceneFactory } from '../types';

const MAX_STARS = 260;
const NEAR = 0.06;
/** Canvas size to perspective: a star with `x` 1 and `z` 1 is this far out. */
const LENS = 0.28;
/** Wide enough to fill the canvas with the most distant stars. */
const FIELD = 1.9;
/** Stars with a similar distance share one path. */
const DEPTH_BANDS = 4;

interface Star {
  /** From the centre, before the perspective. */
  x: number;
  y: number;
  /** `NEAR` to 1. */
  z: number;
}

function place(star: Star, z: number): void {
  star.x = random(-FIELD, FIELD);
  star.y = random(-FIELD, FIELD);
  star.z = z;
}

/** Stage 8: a flight through the stars. The faster, the longer the streaks. */
export const createHyperspace: SceneFactory = palette => {
  const nebula = createGlow('#5b3bff', 256);
  const stars = fill<Star>(MAX_STARS, () => {
    const star = { x: 0, y: 0, z: 1 };
    place(star, random(NEAR, 1));
    return star;
  });
  let count = MAX_STARS;

  return {
    resize(width, height) {
      count = countForArea(width, height, 4_200, 90, MAX_STARS);
    },
    update({ dt }) {
      for (let i = 0; i < count; i++) {
        const star = stars[i];
        if (!star) break;
        star.z -= dt * 0.26;
        const offset = Math.max(Math.abs(star.x), Math.abs(star.y));
        const gone = (offset * LENS) / Math.max(star.z, NEAR) > 0.62;
        if (star.z <= NEAR || gone) place(star, random(0.85, 1));
      }
    },
    draw(ctx, { width, height, minSide, time, speed, reducedMotion, alpha }) {
      const x = width / 2;
      const y = height / 2;
      ctx.globalCompositeOperation = 'lighter';
      const drift = Math.sin(time * 0.13) * 0.12;
      setAlpha(ctx, 0.34 * alpha);
      drawCentred(
        ctx,
        nebula,
        x + drift * width,
        y * 0.9,
        width * 1.3,
        height * 1.1
      );
      setAlpha(ctx, 0.24 * alpha);
      drawCentred(ctx, nebula, x * 0.5, height * 0.85, minSide * 1.3);

      const streak = reducedMotion ? 0.008 : 0.012 + 0.09 * speed;
      const scaleX = width * LENS;
      const scaleY = height * LENS;
      ctx.lineCap = 'round';
      for (let band = 0; band < DEPTH_BANDS; band++) {
        const closeness = (band + 1) / DEPTH_BANDS;
        ctx.beginPath();
        for (let i = 0; i < count; i++) {
          const star = stars[i];
          if (!star) break;
          const starBand = Math.min(
            Math.floor((1 - star.z) * DEPTH_BANDS),
            DEPTH_BANDS - 1
          );
          if (starBand !== band) continue;
          const tail = star.z + streak;
          ctx.moveTo(
            x + (star.x / tail) * scaleX,
            y + (star.y / tail) * scaleY
          );
          ctx.lineTo(
            x + (star.x / star.z) * scaleX,
            y + (star.y / star.z) * scaleY
          );
        }
        ctx.strokeStyle = band % 2 === 0 ? palette.accent : palette.accentAlt;
        ctx.lineWidth = 0.8 + closeness * 1.7;
        setAlpha(ctx, (0.16 + 0.4 * closeness) * alpha);
        ctx.stroke();
      }
    },
  };
};
