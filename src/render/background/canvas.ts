import { clamp01, TAU } from './math';
import { paintSoon } from './paintQueue';
import { withAlpha } from './palette';

/** A canvas ignores an alpha outside 0 to 1, so clamp it here. */
export function setAlpha(ctx: CanvasRenderingContext2D, alpha: number): void {
  ctx.globalAlpha = clamp01(alpha);
}

export type Sprite = HTMLCanvasElement;

export function paintSprite(
  width: number,
  height: number,
  paint: (ctx: CanvasRenderingContext2D) => void
): Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) paintSoon(canvas, () => paint(ctx));
  return canvas;
}

function paintGlow(
  ctx: CanvasRenderingContext2D,
  size: number,
  color: string,
  strength: number
): void {
  const half = size / 2;
  const gradient = ctx.createRadialGradient(half, half, 0, half, half, half);
  // Close to a Gaussian curve: no visible edge, so it never looks like a target.
  gradient.addColorStop(0, withAlpha(color, strength));
  gradient.addColorStop(0.25, withAlpha(color, strength * 0.66));
  gradient.addColorStop(0.5, withAlpha(color, strength * 0.25));
  gradient.addColorStop(0.75, withAlpha(color, strength * 0.05));
  gradient.addColorStop(1, withAlpha(color, 0));
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
}

/** A round, soft light. */
export function createGlow(color: string, size = 128): Sprite {
  return paintSprite(size, size, ctx => paintGlow(ctx, size, color, 1));
}

/** A small star with four points. */
export function createTwinkle(color: string): Sprite {
  const size = 64;
  return paintSprite(size, size, ctx => {
    ctx.globalCompositeOperation = 'lighter';
    paintGlow(ctx, size, color, 0.45);
    for (const [scaleX, scaleY] of [
      [1, 0.09],
      [0.09, 1],
    ] as const) {
      ctx.save();
      ctx.translate(size / 2, size / 2);
      ctx.scale(scaleX, scaleY);
      ctx.translate(-size / 2, -size / 2);
      paintGlow(ctx, size, '#ffffff', 1);
      ctx.restore();
    }
  });
}

/** A tail: bright at the top, gone at the bottom. */
export function createTail(color: string): Sprite {
  return paintSprite(4, 64, ctx => {
    const gradient = ctx.createLinearGradient(0, 0, 0, 64);
    gradient.addColorStop(0, withAlpha(color, 1));
    gradient.addColorStop(1, withAlpha(color, 0));
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 4, 64);
  });
}

/** One strip of an aurora: soft sides, a bright foot and a long fade up. */
export function createCurtain(color: string, topColor: string): Sprite {
  const width = 32;
  const height = 128;
  return paintSprite(width, height, ctx => {
    const gradient = ctx.createLinearGradient(0, 0, 0, height);
    gradient.addColorStop(0, withAlpha(topColor, 0));
    gradient.addColorStop(0.45, withAlpha(topColor, 0.35));
    gradient.addColorStop(0.85, withAlpha(color, 1));
    gradient.addColorStop(1, withAlpha(color, 0));
    ctx.fillStyle = gradient;
    for (let x = 0; x < width; x++) {
      const side = Math.sin((Math.PI * (x + 0.5)) / width);
      ctx.globalAlpha = side * side;
      ctx.fillRect(x, 0, 1, height);
    }
  });
}

/** Colour at the edges and a clear centre. Stretch it over the canvas. */
export function createVignette(color: string): Sprite {
  const size = 256;
  const half = size / 2;
  return paintSprite(size, size, ctx => {
    const gradient = ctx.createRadialGradient(
      half,
      half,
      half * 0.55,
      half,
      half,
      half * Math.SQRT2
    );
    gradient.addColorStop(0, withAlpha(color, 0));
    gradient.addColorStop(0.5, withAlpha(color, 0.35));
    gradient.addColorStop(1, withAlpha(color, 1));
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);
  });
}

/**
 * Several layers of colour as one picture, for the whole canvas. A phone pays
 * for each layer that covers the screen.
 */
export function mergeLayers(
  paint: (ctx: CanvasRenderingContext2D, size: number) => void
): Sprite {
  return paintSprite(256, 256, ctx => paint(ctx, 256));
}

/** A vertical bar of light with soft sides. */
export function createLightBar(color: string): Sprite {
  return paintSprite(128, 4, ctx => {
    const gradient = ctx.createLinearGradient(0, 0, 128, 0);
    gradient.addColorStop(0, withAlpha(color, 0));
    gradient.addColorStop(0.5, withAlpha(color, 1));
    gradient.addColorStop(1, withAlpha(color, 0));
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 128, 4);
  });
}

/** All hues from left to right. The two ends are the same colour. */
export function createRainbow(): Sprite {
  return paintSprite(360, 1, ctx => {
    for (let hue = 0; hue < 360; hue++) {
      ctx.fillStyle = `hsl(${hue}, 95%, 70%)`;
      ctx.fillRect(hue, 0, 1, 1);
    }
  });
}

/** Draws a sprite with its centre at a point. */
export function drawCentred(
  ctx: CanvasRenderingContext2D,
  sprite: Sprite,
  x: number,
  y: number,
  width: number,
  height = width
): void {
  ctx.drawImage(sprite, x - width / 2, y - height / 2, width, height);
}

type GradientSource = (
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number
) => CanvasGradient;

/** Keeps a gradient until the size or the context changes. */
export function cacheGradient(build: GradientSource): GradientSource {
  let gradient: CanvasGradient | null = null;
  let lastCtx: CanvasRenderingContext2D | null = null;
  let lastWidth = 0;
  let lastHeight = 0;
  return (ctx, width, height) => {
    if (
      !gradient ||
      ctx !== lastCtx ||
      width !== lastWidth ||
      height !== lastHeight
    ) {
      gradient = build(ctx, width, height);
      lastCtx = ctx;
      lastWidth = width;
      lastHeight = height;
    }
    return gradient;
  };
}

export interface Ray {
  angle: number;
  /** Half of the opening angle. */
  spread: number;
}

/** Fills a fan of rays with the current fill style, as one path. */
export function fillRays(
  ctx: CanvasRenderingContext2D,
  rays: readonly Ray[],
  x: number,
  y: number,
  length: number,
  rotation: number
): void {
  ctx.beginPath();
  for (const ray of rays) {
    const angle = ray.angle + rotation;
    ctx.moveTo(x, y);
    ctx.lineTo(
      x + Math.cos(angle - ray.spread) * length,
      y + Math.sin(angle - ray.spread) * length
    );
    ctx.lineTo(
      x + Math.cos(angle + ray.spread) * length,
      y + Math.sin(angle + ray.spread) * length
    );
    ctx.closePath();
  }
  ctx.fill();
}

/** Strokes a circle twice: a wide faint line and a thin one, like a glow. */
export function strokeSoftCircle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  lineWidth: number,
  alpha: number
): void {
  ctx.beginPath();
  ctx.arc(x, y, Math.max(radius, 0), 0, TAU);
  setAlpha(ctx, alpha * 0.35);
  ctx.lineWidth = lineWidth * 3;
  ctx.stroke();
  setAlpha(ctx, alpha * 0.65);
  ctx.lineWidth = lineWidth;
  ctx.stroke();
}

const RAY_SCALE = 0.5;

/**
 * A fan of rays as a picture. As shapes, the rays are large and slow on a
 * phone. The light can move as one piece only.
 */
export class RayPicture {
  private sprite: Sprite | null = null;
  private margin = 0;
  private width = 0;
  private height = 0;

  /** `paint` draws in canvas coordinates. `turn` is the largest rotation. */
  resize(
    width: number,
    height: number,
    turn: number,
    paint: (ctx: CanvasRenderingContext2D) => void
  ): void {
    this.margin = Math.ceil(turn * Math.hypot(width, height) * 1.1);
    this.width = width + this.margin * 2;
    this.height = height + this.margin * 2;
    this.sprite = paintSprite(
      Math.max(Math.ceil(this.width * RAY_SCALE), 1),
      Math.max(Math.ceil(this.height * RAY_SCALE), 1),
      ctx => {
        ctx.scale(RAY_SCALE, RAY_SCALE);
        ctx.translate(this.margin, this.margin);
        paint(ctx);
      }
    );
  }

  /** Draws the rays, turned around a point. */
  draw(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    rotation: number
  ): void {
    if (!this.sprite) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rotation);
    ctx.drawImage(
      this.sprite,
      -x - this.margin,
      -y - this.margin,
      this.width,
      this.height
    );
    ctx.restore();
  }
}

const LINE = { length: 24, width: 3, margin: 1 } as const;

/** A short line with round ends, for `drawLine`. */
export function createLine(color: string): Sprite {
  const { length, width, margin } = LINE;
  return paintSprite(length + margin * 2, width + margin * 2, ctx => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(margin + width / 2, margin + width / 2);
    ctx.lineTo(margin + length - width / 2, margin + width / 2);
    ctx.stroke();
  });
}

/**
 * Draws a picture of a line to the right of a point. Many small pictures are
 * fast; one shape with many lines all over the screen is slow on a phone.
 */
export function drawLine(
  ctx: CanvasRenderingContext2D,
  line: Sprite,
  x: number,
  y: number,
  length: number,
  width: number
): void {
  const across = (width * LINE.margin) / LINE.width;
  const long = length + width;
  const along = (long * LINE.margin) / LINE.length;
  ctx.drawImage(
    line,
    x - width / 2 - along,
    y - width / 2 - across,
    long + along * 2,
    width + across * 2
  );
}

/** Draws a picture of a line from one point to another. */
export function drawLineBetween(
  ctx: CanvasRenderingContext2D,
  line: Sprite,
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  width: number
): void {
  ctx.save();
  ctx.translate(fromX, fromY);
  ctx.rotate(Math.atan2(toY - fromY, toX - fromX));
  drawLine(ctx, line, 0, 0, Math.hypot(toX - fromX, toY - fromY), width);
  ctx.restore();
}

/** A small solid disc, for snow and dust. */
export function createDot(color: string): Sprite {
  return paintSprite(12, 12, ctx => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(6, 6, 5, 0, TAU);
    ctx.fill();
  });
}

/** The width of the picture of a dot with this radius. */
export const dotSize = (radius: number): number => (radius * 12) / 5;
