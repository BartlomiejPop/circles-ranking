import { createGlow, drawCentred, setAlpha } from '../canvas';
import { countForArea, fill, fract, random, TAU } from '../math';
import type { SceneFactory } from '../types';

const MAX_DROPS = 170;
const SLANT = 0.16;
const BOLT_POINTS = 12;
const BOLT_SECONDS = 0.55;
/** Far, middle and near rain. Each layer is one path. */
const LAYERS = [
  { length: 0.045, speed: 0.85, width: 1, alpha: 0.2 },
  { length: 0.075, speed: 1.25, width: 1.5, alpha: 0.28 },
  { length: 0.12, speed: 1.75, width: 2.2, alpha: 0.3 },
] as const;

/** Stage 5: slanted rain, low clouds and now and then a bolt of lightning. */
export const createStorm: SceneFactory = palette => {
  const cloud = createGlow(palette.accent);
  const flash = createGlow(palette.accentAlt);
  const clouds = fill(7, index => ({
    x: index / 7,
    y: random(-0.02, 0.09),
    size: random(0.5, 0.9),
    phase: random(0, TAU),
  }));
  const drops = fill(MAX_DROPS, () => ({ x: Math.random(), y: Math.random() }));
  const bolt = fill(BOLT_POINTS, () => ({ x: 0, y: 0 }));
  const branch = { from: 5, x: 0, y: 0 };
  let count = MAX_DROPS;
  let boltAge = BOLT_SECONDS;
  let nextBoltIn = random(1.5, 3);

  function strike(): void {
    // Only near the sides: the middle belongs to the targets.
    const left = Math.random() < 0.5;
    let x = left ? random(0.06, 0.2) : random(0.8, 0.94);
    const length = random(0.45, 0.72);
    bolt.forEach((point, index) => {
      point.x = x;
      point.y = (index / (BOLT_POINTS - 1)) * length;
      x += random(-0.028, 0.028);
    });
    const root = bolt[branch.from];
    branch.x = (root?.x ?? 0) + (left ? 0.07 : -0.07);
    branch.y = (root?.y ?? 0) + 0.14;
    boltAge = 0;
  }

  function drawBolt(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    alpha: number
  ): void {
    // One smooth fade and no flicker, which is safer for the eyes.
    const strength = (1 - boltAge / BOLT_SECONDS) ** 2 * alpha;
    const first = bolt[0];
    const root = bolt[branch.from];
    if (!first || !root) return;
    setAlpha(ctx, 0.3 * strength);
    drawCentred(ctx, flash, first.x * width, 0, width * 0.9, height * 1.3);
    ctx.beginPath();
    ctx.moveTo(first.x * width, first.y * height);
    for (const point of bolt) ctx.lineTo(point.x * width, point.y * height);
    ctx.moveTo(root.x * width, root.y * height);
    ctx.lineTo(branch.x * width, branch.y * height);
    ctx.strokeStyle = palette.accentAlt;
    setAlpha(ctx, 0.25 * strength);
    ctx.lineWidth = 9;
    ctx.stroke();
    setAlpha(ctx, 0.9 * strength);
    ctx.lineWidth = 2.2;
    ctx.stroke();
  }

  return {
    resize(width, height) {
      count = countForArea(width, height, 6_500, 50, MAX_DROPS);
    },
    update({ dt, reducedMotion }) {
      boltAge = Math.min(boltAge + dt, BOLT_SECONDS);
      if (reducedMotion) {
        boltAge = BOLT_SECONDS;
        return;
      }
      nextBoltIn -= dt;
      if (nextBoltIn > 0) return;
      nextBoltIn = random(3.5, 8);
      strike();
    },
    draw(ctx, { width, height, time, speed, alpha }) {
      ctx.globalCompositeOperation = 'lighter';
      for (const { x, y, size, phase } of clouds) {
        const across = fract(x + time * 0.012) * 1.6 - 0.3;
        setAlpha(ctx, (0.17 + 0.04 * Math.sin(time * 0.5 + phase)) * alpha);
        drawCentred(
          ctx,
          cloud,
          across * width,
          y * height,
          size * width,
          size * height * 0.55
        );
      }

      ctx.strokeStyle = palette.accent;
      ctx.lineCap = 'round';
      // Slow rain has short drops, so a freeze shows them hang in the air.
      const stretch = 0.25 + 0.75 * Math.min(speed, 1.4);
      LAYERS.forEach((layer, index) => {
        const length = layer.length * stretch * height;
        ctx.beginPath();
        for (let i = index; i < count; i += LAYERS.length) {
          const drop = drops[i];
          if (!drop) break;
          const y = (fract(drop.y + time * layer.speed) * 1.2 - 0.1) * height;
          const x = (drop.x * 1.3 - 0.15) * width - (y - height / 2) * SLANT;
          ctx.moveTo(x, y);
          ctx.lineTo(x + length * SLANT, y - length);
        }
        ctx.lineWidth = layer.width;
        setAlpha(ctx, layer.alpha * alpha);
        ctx.stroke();
      });

      if (boltAge < BOLT_SECONDS) drawBolt(ctx, width, height, alpha);
    },
  };
};
