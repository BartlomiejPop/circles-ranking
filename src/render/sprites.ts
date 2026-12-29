/**
 * Pictures that are painted once and then only copied. Gradients and glows are
 * too slow to paint again in each frame.
 */
import { BONUS_COLORS } from '../core/config';
import type { BonusKind } from '../core/types';
import { hslToHex, ICE, INK, mix, WHITE, withAlpha } from './color';
import { drawIcon } from './icons';
import { TAU } from './math';

type Ctx = CanvasRenderingContext2D;
export type Sprite = HTMLCanvasElement;

const GLOW_PX = 96;
const VIGNETTE_PX = 256;
const RAINBOW_PX = 256;
const EDGE_PX = 64;
const MAX_SPRITES = 180;
const COLD_TINT = '#5fb4ff';
const TRACK_COLOR = withAlpha(INK, 0.68);
const OUTLINE_COLOR = withAlpha(INK, 0.92);

/** The orb picture is larger than the orb, so that the rim is not cut. */
export const ORB_MARGIN = 1.08;

/** Paints with the origin in the centre of a new square canvas. */
function paint(sizePx: number, draw: (ctx: Ctx, half: number) => void): Sprite {
  const canvas = document.createElement('canvas');
  const size = Math.max(2, Math.ceil(sizePx));
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.translate(size / 2, size / 2);
    draw(ctx, size / 2);
  }
  return canvas;
}

function paintRadial(
  ctx: Ctx,
  half: number,
  innerRadius: number,
  outerRadius: number,
  stops: readonly (readonly [number, string])[]
): void {
  const gradient = ctx.createRadialGradient(
    0,
    0,
    innerRadius,
    0,
    0,
    outerRadius
  );
  for (const [offset, color] of stops) gradient.addColorStop(offset, color);
  ctx.fillStyle = gradient;
  ctx.fillRect(-half, -half, half * 2, half * 2);
}

interface OrbColors {
  light: string;
  main: string;
  deep: string;
  edge: string;
  bounce: string;
}

function paintOrb(ctx: Ctx, r: number, colors: OrbColors): void {
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.clip();

  const body = ctx.createRadialGradient(
    -r * 0.3,
    -r * 0.38,
    r * 0.04,
    0,
    0,
    r * 1.05
  );
  body.addColorStop(0, colors.light);
  body.addColorStop(0.36, colors.main);
  body.addColorStop(0.76, colors.deep);
  body.addColorStop(1, colors.edge);
  ctx.fillStyle = body;
  ctx.fillRect(-r, -r, r * 2, r * 2);

  // Light that comes back from below gives the ball its depth.
  const bounce = ctx.createRadialGradient(0, r * 0.95, 0, 0, r * 0.95, r * 0.9);
  bounce.addColorStop(0, withAlpha(colors.bounce, 0.7));
  bounce.addColorStop(1, withAlpha(colors.bounce, 0));
  ctx.fillStyle = bounce;
  ctx.fillRect(-r, -r, r * 2, r * 2);

  const gloss = ctx.createLinearGradient(0, -r * 0.9, 0, -r * 0.05);
  gloss.addColorStop(0, withAlpha(WHITE, 0.72));
  gloss.addColorStop(1, withAlpha(WHITE, 0));
  ctx.fillStyle = gloss;
  ctx.beginPath();
  ctx.ellipse(0, -r * 0.48, r * 0.66, r * 0.42, 0, 0, TAU);
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = withAlpha(WHITE, 0.92);
  ctx.beginPath();
  ctx.ellipse(-r * 0.4, -r * 0.54, r * 0.15, r * 0.08, -0.65, 0, TAU);
  ctx.fill();

  ctx.strokeStyle = withAlpha(WHITE, 0.28);
  ctx.lineWidth = r * 0.16;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.9, 0, TAU);
  ctx.stroke();
  ctx.strokeStyle = withAlpha(WHITE, 0.95);
  ctx.lineWidth = r * 0.06;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.97, 0, TAU);
  ctx.stroke();
}

function paintRainbow(ctx: Ctx, half: number, innerPart: number): void {
  const segments = 72;
  const inner = half * innerPart;
  ctx.lineWidth = half - inner;
  for (let i = 0; i < segments; i++) {
    const from = (i / segments) * TAU;
    ctx.strokeStyle = hslToHex((i / segments) * 360, 1, 0.6);
    ctx.beginPath();
    // The small overlap hides the seams.
    ctx.arc(0, 0, (half + inner) / 2, from, from + TAU / segments + 0.01);
    ctx.stroke();
  }
}

export class SpriteStore {
  private readonly sprites = new Map<string, Sprite>();
  private pixelRatio = 1;

  setPixelRatio(pixelRatio: number): void {
    if (pixelRatio === this.pixelRatio) return;
    this.pixelRatio = pixelRatio;
    this.sprites.clear();
  }

  clear(): void {
    this.sprites.clear();
  }

  /** A small light with a white core. */
  spark(color: string): Sprite {
    return this.get(`spark|${color}`, () =>
      paint(GLOW_PX, (ctx, half) =>
        paintRadial(ctx, half, 0, half, [
          [0, WHITE],
          [0.14, withAlpha(color, 1)],
          [0.32, withAlpha(color, 0.42)],
          [0.6, withAlpha(color, 0.12)],
          [1, withAlpha(color, 0)],
        ])
      )
    );
  }

  /** A soft light without a core. */
  glow(color: string): Sprite {
    return this.get(`glow|${color}`, () =>
      paint(GLOW_PX, (ctx, half) =>
        paintRadial(ctx, half, 0, half, [
          [0, withAlpha(color, 0.9)],
          [0.4, withAlpha(color, 0.5)],
          [0.7, withAlpha(color, 0.14)],
          [1, withAlpha(color, 0)],
        ])
      )
    );
  }

  /** A soft dark disc. It keeps a circle clear of the scene behind it. */
  shade(): Sprite {
    return this.get('shade', () =>
      paint(GLOW_PX, (ctx, half) =>
        paintRadial(ctx, half, 0, half, [
          [0, withAlpha('#000000', 0.55)],
          // Still dark below the timer ring.
          [0.72, withAlpha('#000000', 0.48)],
          [1, withAlpha('#000000', 0)],
        ])
      )
    );
  }

  /**
   * A light along the four edges of a square: full colour at the edge, clear
   * inside. Two pixels in the middle of each side are for stretching.
   */
  frame(color: string): Sprite {
    return this.get(`frame|${color}`, () =>
      paint(EDGE_PX * 2 + 2, (ctx, half) => {
        // The soft sides of two neighbours then add up to a full corner.
        ctx.globalCompositeOperation = 'lighter';
        for (let side = 0; side < 4; side++) {
          ctx.rotate(Math.PI / 2);
          const fade = ctx.createLinearGradient(0, -half, 0, -1);
          fade.addColorStop(0, withAlpha(color, 1));
          fade.addColorStop(0.4, withAlpha(color, 0.42));
          fade.addColorStop(1, withAlpha(color, 0));
          ctx.fillStyle = fade;
          // Cut at an angle, so that the corners are not twice as bright.
          ctx.beginPath();
          ctx.moveTo(-half, -half);
          ctx.lineTo(half, -half);
          ctx.lineTo(1, -1);
          ctx.lineTo(-1, -1);
          ctx.fill();
        }
      })
    );
  }

  /** Clear in the centre, full colour in the corners. Stretch it to the screen. */
  vignette(color: string): Sprite {
    return this.get(`vignette|${color}`, () =>
      paint(VIGNETTE_PX, (ctx, half) =>
        paintRadial(ctx, half, half * 0.55, half * 1.42, [
          [0, withAlpha(color, 0)],
          [0.3, withAlpha(color, 0.16)],
          [0.55, withAlpha(color, 0.5)],
          [1, withAlpha(color, 1)],
        ])
      )
    );
  }

  /** The tint and the icy edge of a freeze, in one picture for the screen. */
  frost(): Sprite {
    return this.get('frost', () =>
      paint(VIGNETTE_PX, (ctx, half) => {
        ctx.globalAlpha = 0.12;
        ctx.fillStyle = COLD_TINT;
        ctx.fillRect(-half, -half, half * 2, half * 2);
        ctx.globalAlpha = 0.55;
        stamp(ctx, this.vignette(ICE), 0, 0, half);
      })
    );
  }

  /** The dark track of the timer ring. Its picture is `half` wide each way. */
  track(radius: number, width: number, half: number): Sprite {
    const scale = this.pixelRatio;
    return this.get(`track|${this.toPixels(radius)}`, () =>
      paint(half * 2 * scale, ctx => {
        ctx.scale(scale, scale);
        const ring = (r: number, lineWidth: number, color: string): void => {
          ctx.strokeStyle = color;
          ctx.lineWidth = lineWidth;
          ctx.beginPath();
          ctx.arc(0, 0, r, 0, TAU);
          ctx.stroke();
        };
        ring(radius, width, TRACK_COLOR);
        ring(radius - width / 2, 1.5, OUTLINE_COLOR);
        ring(radius + width / 2, 1.5, OUTLINE_COLOR);
      })
    );
  }

  /** A thin colour wheel line at the edge. */
  rainbowLine(): Sprite {
    return this.get('rainbowLine', () =>
      paint(RAINBOW_PX, (ctx, half) => paintRainbow(ctx, half, 0.97))
    );
  }

  /** The plain ball of a target. */
  orb(hue: number, radius: number): Sprite {
    const r = this.toPixels(radius);
    return this.get(`orb|${hue}|${r}`, () =>
      paint(r * 2 * ORB_MARGIN, ctx =>
        paintOrb(ctx, r, {
          light: hslToHex(hue, 1, 0.86),
          main: hslToHex(hue, 0.96, 0.63),
          deep: hslToHex(hue + 10, 0.88, 0.46),
          edge: hslToHex(hue + 22, 0.85, 0.28),
          bounce: hslToHex(hue + 30, 1, 0.72),
        })
      )
    );
  }

  bonusOrb(kind: BonusKind, radius: number): Sprite {
    const r = this.toPixels(radius);
    const color = BONUS_COLORS[kind];
    return this.get(`bonus|${kind}|${r}`, () =>
      paint(r * 2 * ORB_MARGIN, ctx => {
        paintOrb(ctx, r, {
          light: mix(color, WHITE, 0.7),
          main: color,
          deep: mix(color, INK, 0.22),
          edge: mix(color, INK, 0.55),
          bounce: color,
        });
        // The light copy below the dark icon makes it look pressed in.
        ctx.translate(0, r * 0.045);
        drawIcon(ctx, kind, r * 0.5, withAlpha(WHITE, 0.55));
        ctx.translate(0, -r * 0.045);
        drawIcon(ctx, kind, r * 0.5, '#141838');
      })
    );
  }

  private toPixels(radius: number): number {
    return Math.max(1, Math.round(radius * this.pixelRatio));
  }

  private get(key: string, create: () => Sprite): Sprite {
    const known = this.sprites.get(key);
    if (known) return known;
    if (this.sprites.size >= MAX_SPRITES) {
      const oldest = this.sprites.keys().next().value;
      if (oldest !== undefined) this.sprites.delete(oldest);
    }
    const sprite = create();
    this.sprites.set(key, sprite);
    return sprite;
  }
}

/** Copies a sprite with its centre on a point. `half` is half of the width. */
export function stamp(
  ctx: Ctx,
  sprite: Sprite,
  x: number,
  y: number,
  half: number
): void {
  ctx.drawImage(sprite, x - half, y - half, half * 2, half * 2);
}
