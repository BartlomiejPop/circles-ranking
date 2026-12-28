import { createGlow, setAlpha } from './canvas';
import { TAU } from './math';

/** Large enough that a browser does not move the canvas to the slow CPU path. */
const SIZE = 400;
const BLENDS = [
  // On the visible canvas.
  'source-over',
  'lighter',
  // Only inside the pictures that a scene makes.
  'source-atop',
  'destination-in',
  'destination-out',
  'destination-over',
] as const;
/** The program for a gradient depends on the number of its colours. */
const COLOR_COUNTS = [2, 3, 5, 9];

type Paint = string | CanvasGradient;
type Draw = (ctx: CanvasRenderingContext2D, paint: Paint) => void;
type MakePaint = (ctx: CanvasRenderingContext2D) => Paint;
type Step = (ctx: CanvasRenderingContext2D) => void;

const PAINTS: readonly MakePaint[] = [
  () => '#ffffff',
  ...COLOR_COUNTS.flatMap((count): MakePaint[] => [
    ctx => addColors(ctx.createLinearGradient(0, 0, 0, SIZE), count),
    ctx =>
      addColors(ctx.createRadialGradient(200, 200, 0, 200, 200, 200), count),
  ]),
];

/**
 * A browser compiles a graphics program when a kind of drawing first needs it.
 * That can stop the picture for 0.1 to 0.2 seconds, so do it on the menu and
 * not at the start of a level. This draws samples on one small canvas: all the
 * scenes together would need too much memory on a phone.
 */
export class WarmUp {
  private readonly steps: Step[] = BLENDS.flatMap(blend => {
    const stepFor =
      (draw: Draw, makePaint: MakePaint): Step =>
      ctx => {
        ctx.globalCompositeOperation = blend;
        draw(ctx, makePaint(ctx));
      };
    return [
      stepFor(drawPictures, () => '#ffffff'),
      ...[drawFills, drawLines, drawClipped].flatMap(draw =>
        PAINTS.map(makePaint => stepFor(draw, makePaint))
      ),
    ];
  });
  private ctx: CanvasRenderingContext2D | null = null;

  /** Does one small step. Call it in each frame of the menu. */
  draw(screen: CanvasRenderingContext2D): void {
    const step = this.steps.shift();
    if (!step) {
      this.ctx = null;
      return;
    }
    this.ctx ??= createContext();
    const { ctx } = this;
    if (!ctx) return;
    ctx.save();
    step(ctx);
    ctx.restore();
    // A browser can skip a canvas that never shows. This is too faint to see.
    screen.save();
    setAlpha(screen, 0.004);
    screen.drawImage(ctx.canvas, 0, 0, 2, 2);
    screen.restore();
  }
}

function createContext(): CanvasRenderingContext2D | null {
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  return canvas.getContext('2d');
}

function addColors(gradient: CanvasGradient, count: number): CanvasGradient {
  for (let i = 0; i < count; i++) {
    const color = `rgba(${i * 25}, 120, 200, ${1 - i / count})`;
    gradient.addColorStop(i / (count - 1), color);
  }
  return gradient;
}

/** A shape with inward corners, as most animals have. */
function traceStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number
): void {
  ctx.beginPath();
  for (let i = 0; i < 12; i++) {
    const reach = i % 2 === 0 ? radius : radius * 0.5;
    const angle = (i / 12) * TAU;
    const pointX = x + reach * Math.cos(angle);
    const pointY = y + reach * Math.sin(angle);
    ctx.quadraticCurveTo(x + reach, y - reach / 2, pointX, pointY);
  }
  ctx.closePath();
}

function drawPictures(ctx: CanvasRenderingContext2D): void {
  const picture = createGlow('#ffffff', 256);
  for (const alpha of [1, 0.5]) {
    setAlpha(ctx, alpha);
    ctx.drawImage(picture, 0, 0);
    ctx.drawImage(picture, 10, 10, 40, 40);
    ctx.drawImage(picture, 0, 0, 100, 100, 50.5, 50.5, 300, 300);
    ctx.save();
    ctx.transform(0.9, 0.4, -0.3, 0.8, 100, 20);
    ctx.drawImage(picture, 0, 0);
    ctx.drawImage(picture, 0, 0, 100, 100, 0, 0, 60, 60);
    ctx.restore();
  }
}

function drawFills(ctx: CanvasRenderingContext2D, paint: Paint): void {
  ctx.fillStyle = paint;
  for (const alpha of [1, 0.5]) {
    setAlpha(ctx, alpha);
    ctx.fillRect(5, 5, 300, 300);
    for (const radius of [3, 20, 180]) {
      ctx.beginPath();
      ctx.arc(200, 200, radius, 0, TAU);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(200, 200, radius, radius / 2, 0.5, 0, TAU);
      ctx.fill();
      traceStar(ctx, 200, 200, radius);
      ctx.fill();
    }
  }
}

function drawLines(ctx: CanvasRenderingContext2D, paint: Paint): void {
  ctx.strokeStyle = paint;
  for (const width of [0.6, 2, 14]) {
    ctx.lineWidth = width;
    for (const cap of ['butt', 'round'] as const) {
      ctx.lineCap = cap;
      ctx.beginPath();
      ctx.moveTo(20, 30);
      ctx.lineTo(300, 200);
      ctx.stroke();
      traceStar(ctx, 200, 200, 150);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(200, 200, 90, 0, TAU);
      ctx.stroke();
    }
  }
}

function drawClipped(ctx: CanvasRenderingContext2D, paint: Paint): void {
  const picture = createGlow('#ffffff', 256);
  traceStar(ctx, 200, 200, 190);
  ctx.clip();
  ctx.drawImage(picture, 0, 0);
  ctx.fillStyle = paint;
  ctx.fillRect(0, 0, SIZE, SIZE);
  traceStar(ctx, 180, 180, 150);
  ctx.fill();
  ctx.strokeStyle = paint;
  ctx.lineWidth = 3;
  ctx.stroke();
}
