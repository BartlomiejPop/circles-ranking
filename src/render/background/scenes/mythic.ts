import { createGlow, drawCentred, setAlpha } from '../canvas';
import { TAU } from '../math';
import type { SceneFactory } from '../types';

/**
 * Nested star shapes, from the inside out. Each corner joins the corner
 * `skip` places further, so `skip: 1` is a plain polygon. A small `skip`
 * keeps the lines out of the middle.
 */
const SHAPES = [
  { corners: 3, skip: 1 },
  { corners: 6, skip: 2 },
  { corners: 4, skip: 1 },
  { corners: 8, skip: 2 },
  { corners: 6, skip: 1 },
  { corners: 12, skip: 3 },
  { corners: 9, skip: 2 },
] as const;
const MIRRORS = 12;
const SHARDS = 4;
const GLOW_SHAPE = 3;

function addStarShape(
  ctx: CanvasRenderingContext2D,
  corners: number,
  skip: number,
  radius: number,
  rotation: number
): void {
  for (let i = 0; i < corners; i++) {
    const from = rotation + (i / corners) * TAU;
    const to = rotation + ((i + skip) / corners) * TAU;
    ctx.moveTo(Math.cos(from) * radius, Math.sin(from) * radius);
    ctx.lineTo(Math.cos(to) * radius, Math.sin(to) * radius);
  }
}

/** Stage 10: a kaleidoscope of glass shards and turning star shapes. */
export const createMythic: SceneFactory = palette => {
  const colors = [palette.accent, palette.accentAlt] as const;
  const aura = createGlow(palette.accent, 256);
  const jewel = createGlow(palette.accentAlt);

  function drawShards(
    ctx: CanvasRenderingContext2D,
    reach: number,
    time: number,
    alpha: number
  ): void {
    for (let shard = 0; shard < SHARDS; shard++) {
      const t = time * 0.23 + shard * 1.9;
      const inner = reach * (0.22 + shard * 0.17 + 0.06 * Math.sin(t));
      const outer = inner + reach * (0.2 + 0.07 * Math.sin(t * 1.4 + 1));
      const open = 0.16 + 0.12 * Math.sin(t * 0.8);
      const lean = 0.2 * Math.sin(t * 1.1 + 2);
      ctx.beginPath();
      for (let i = 0; i < MIRRORS; i++) {
        const base = (i / MIRRORS) * TAU + time * 0.03;
        const side = i % 2 === 0 ? 1 : -1;
        const tip = base + side * lean;
        const edge = base + side * (lean + open);
        ctx.moveTo(Math.cos(base) * inner, Math.sin(base) * inner);
        ctx.lineTo(Math.cos(tip) * outer, Math.sin(tip) * outer);
        ctx.lineTo(
          Math.cos(edge) * (inner + outer) * 0.5,
          Math.sin(edge) * (inner + outer) * 0.5
        );
        ctx.closePath();
      }
      ctx.fillStyle = colors[shard % 2 === 0 ? 0 : 1];
      setAlpha(ctx, 0.1 * alpha);
      ctx.fill();
    }
  }

  return {
    resize() {},
    update() {},
    draw(ctx, { width, height, minSide, time, alpha }) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.translate(width / 2, height / 2);
      setAlpha(ctx, 0.12 * alpha);
      drawCentred(ctx, aura, 0, 0, width * 1.2, height * 1.2);

      const reach = Math.hypot(width, height) / 2;
      drawShards(ctx, reach, time, alpha);

      const step = (reach - minSide * 0.2) / (SHAPES.length - 1);
      SHAPES.forEach(({ corners, skip }, index) => {
        const breath = 1 + 0.03 * Math.sin(time * 0.7 + index);
        const radius = (minSide * 0.2 + index * step) * breath;
        const turn = index % 2 === 0 ? 1 : -1;
        const rotation = (turn * time * 0.22) / (1 + index * 0.35);
        ctx.beginPath();
        addStarShape(ctx, corners, skip, radius, rotation);
        ctx.strokeStyle = colors[index % 2 === 0 ? 0 : 1];
        setAlpha(ctx, 0.06 * alpha);
        ctx.lineWidth = 7;
        ctx.stroke();
        setAlpha(ctx, 0.28 * alpha);
        ctx.lineWidth = 1.5;
        ctx.stroke();

        if (index !== GLOW_SHAPE) return;
        setAlpha(ctx, 0.55 * alpha);
        for (let i = 0; i < corners; i++) {
          const angle = rotation + (i / corners) * TAU;
          drawCentred(
            ctx,
            jewel,
            Math.cos(angle) * radius,
            Math.sin(angle) * radius,
            minSide * 0.05
          );
        }
      });
    },
  };
};
