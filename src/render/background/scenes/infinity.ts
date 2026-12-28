import type { StagePalette } from '../../../core/stages';
import {
  createGlow,
  createRainbow,
  drawCentred,
  setAlpha,
  type Sprite,
} from '../canvas';
import { fill, fract, TAU } from '../math';
import type { SceneFactory } from '../types';
import { createHyperspace } from './hyperspace';
import { createMythic } from './mythic';
import { createNova } from './nova';

const HUES = 24;
const BEADS = 120;

/** Stage 11: the last stages together, in all colours, with a sign of light. */
export const createInfinity: SceneFactory = palette => {
  // White parts, so that the rainbow below gives them their colour.
  const white: StagePalette = {
    ...palette,
    accent: '#ffffff',
    accentAlt: '#ffffff',
  };
  const parts = [
    { scene: createNova(white, 10), strength: 0.4 },
    { scene: createHyperspace(white), strength: 0.95 },
    { scene: createMythic(white), strength: 0.5 },
  ];
  const rainbow = createRainbow();
  const centreShade = createGlow('#000000');
  const beads = fill<Sprite>(HUES, index =>
    createGlow(hueToHex((index / HUES) * 360), 64)
  );

  return {
    resize(width, height) {
      for (const { scene } of parts) scene.resize(width, height);
    },
    update(frame) {
      for (const { scene } of parts) scene.update(frame);
    },
    draw(ctx, frame) {
      const { width, height, minSide, time, alpha } = frame;
      for (const { scene, strength } of parts) {
        frame.alpha = alpha * strength;
        ctx.save();
        scene.draw(ctx, frame);
        ctx.restore();
      }
      frame.alpha = alpha;

      ctx.globalCompositeOperation = 'multiply';
      setAlpha(ctx, alpha);
      // Whole pixels, so that no seam shows where the two copies meet.
      const offset = Math.round(fract(time * 0.035) * width);
      ctx.drawImage(rainbow, offset - width, 0, width, height);
      ctx.drawImage(rainbow, offset, 0, width, height);

      // The middle is for the targets, so all parts are darker there.
      ctx.globalCompositeOperation = 'source-over';
      setAlpha(ctx, 0.65 * alpha);
      drawCentred(
        ctx,
        centreShade,
        width / 2,
        height / 2,
        width * 1.3,
        height * 1.3
      );

      ctx.globalCompositeOperation = 'lighter';
      const reach = Math.min(width * 0.4, height * 0.62);
      const size = minSide * 0.075;
      for (let i = 0; i < BEADS; i++) {
        const along = i / BEADS;
        const angle = along * TAU;
        const sin = Math.sin(angle);
        const cos = Math.cos(angle);
        const scale = reach / (1 + sin * sin);
        const sprite = beads[Math.floor(fract(along + time * 0.06) * HUES)];
        if (!sprite) continue;
        const wave = 0.5 + 0.5 * Math.sin(angle * 2 - time * 1.8);
        setAlpha(ctx, (0.13 + 0.2 * wave) * alpha);
        drawCentred(
          ctx,
          sprite,
          width / 2 + cos * scale,
          height / 2 + sin * cos * scale * 1.15,
          size * (0.8 + 0.4 * wave)
        );
      }
    },
  };
};

/** A bright, clear colour of the hue, as `#rrggbb`. */
function hueToHex(hue: number): string {
  const channel = (offset: number) => {
    const k = (offset + hue / 30) % 12;
    const value = 0.62 - 0.38 * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(value * 255)
      .toString(16)
      .padStart(2, '0');
  };
  return `#${channel(0)}${channel(8)}${channel(4)}`;
}
