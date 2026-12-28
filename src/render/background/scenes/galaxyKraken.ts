import {
  cacheGradient,
  createGlow,
  drawCentred,
  setAlpha,
  type Sprite,
} from '../canvas';
import { clamp01, fill, fract, lerp, random, smoothstep, TAU } from '../math';
import type { SceneFactory, SceneFrame } from '../types';
import { paintPicture } from './finaleShared';
import { noise, reveal, solid, traceShape, type Point } from './midShared';

type Ctx = CanvasRenderingContext2D;

// ----------------------------------------------------------- The tentacles

/** Points along one tentacle. They sit closer together near the thin tip. */
const JOINTS = 46;

const alongAt = (i: number): number => 1 - (1 - i / (JOINTS - 1)) ** 1.35;

/** A smooth line through values that have the same distance. */
function follow(keys: readonly number[], t: number): number {
  const at = clamp01(t) * (keys.length - 1);
  const i = Math.min(Math.floor(at), keys.length - 2);
  const key = (index: number): number =>
    keys[Math.min(Math.max(index, 0), keys.length - 1)] ?? 0;
  const [a, b, c, d] = [key(i - 1), key(i), key(i + 1), key(i + 2)];
  const f = at - i;
  return (
    0.5 *
    (2 * b +
      (c - a) * f +
      (2 * a - 5 * b + 4 * c - d) * f * f +
      (3 * b - a - 3 * c + d) * f * f * f)
  );
}

class Tentacle {
  readonly x = new Float32Array(JOINTS);
  readonly y = new Float32Array(JOINTS);
  /** Half of the thickness. */
  readonly half = new Float32Array(JOINTS);
  private readonly normalX = new Float32Array(JOINTS);
  private readonly normalY = new Float32Array(JOINTS);

  /** `angleAt` gives the direction: 0 is up and a positive angle is right. */
  grow(
    x: number,
    y: number,
    length: number,
    half: number,
    angleAt: (s: number) => number
  ): void {
    let before = 0;
    for (let i = 0; i < JOINTS; i++) {
      const s = alongAt(i);
      const angle = angleAt((s + before) / 2);
      x += Math.sin(angle) * (s - before) * length;
      y -= Math.cos(angle) * (s - before) * length;
      before = s;
      this.x[i] = x;
      this.y[i] = y;
    }
    this.finish(half);
  }

  /** Call it after a change of the points. */
  finish(half: number): void {
    for (let i = 0; i < JOINTS; i++) {
      const a = Math.max(i - 1, 0);
      const b = Math.min(i + 1, JOINTS - 1);
      const dx = this.x[b]! - this.x[a]!;
      const dy = this.y[b]! - this.y[a]!;
      const length = Math.hypot(dx, dy) || 1;
      this.normalX[i] = -dy / length;
      this.normalY[i] = dx / length;
      const rest = 1 - alongAt(i);
      this.half[i] = half * (0.9 * rest ** 1.05 + 0.1 * rest ** 0.35);
    }
  }

  sideX(i: number, side: number): number {
    return this.x[i]! + this.normalX[i]! * this.half[i]! * side;
  }

  sideY(i: number, side: number): number {
    return this.y[i]! + this.normalY[i]! * this.half[i]! * side;
  }

  /** Adds a ribbon between two sides (-1 to 1) to the path. */
  trace(
    ctx: Ctx,
    sideA: number,
    sideB: number,
    from = 0,
    to = JOINTS - 1
  ): void {
    ctx.moveTo(this.sideX(from, sideA), this.sideY(from, sideA));
    for (let i = from + 1; i < to; i++) this.bend(ctx, i, i + 1, sideA);
    ctx.lineTo(this.sideX(to, sideA), this.sideY(to, sideA));
    ctx.lineTo(this.sideX(to, sideB), this.sideY(to, sideB));
    for (let i = to - 1; i > from; i--) this.bend(ctx, i, i - 1, sideB);
    ctx.lineTo(this.sideX(from, sideB), this.sideY(from, sideB));
    ctx.closePath();
  }

  private bend(ctx: Ctx, i: number, next: number, side: number): void {
    const x = this.sideX(i, side);
    const y = this.sideY(i, side);
    ctx.quadraticCurveTo(
      x,
      y,
      (x + this.sideX(next, side)) / 2,
      (y + this.sideY(next, side)) / 2
    );
  }

  traceSuckers(ctx: Ctx, side: number, from: number, to: number): void {
    let walked = 0;
    for (let i = Math.max(from, 1); i <= to; i++) {
      const stepX = this.x[i]! - this.x[i - 1]!;
      const stepY = this.y[i]! - this.y[i - 1]!;
      const step = Math.hypot(stepX, stepY);
      const half = this.half[i]!;
      if (half < 1.3) return;
      const gap = Math.max(half * 0.62, 3);
      const angle = Math.atan2(stepY, stepX);
      while (walked < step) {
        const back = step > 0 ? walked / step - 1 : 0;
        const x = this.sideX(i, side * 0.7) + stepX * back;
        const y = this.sideY(i, side * 0.7) + stepY * back;
        const long = half * 0.2;
        ctx.moveTo(x + Math.cos(angle) * long, y + Math.sin(angle) * long);
        ctx.ellipse(x, y, long, half * 0.13, angle, 0, TAU);
        walked += gap;
      }
      walked -= step;
    }
  }

  /** Dark spots on the back, as on the head. */
  traceSpots(ctx: Ctx, side: number, seed: number): void {
    for (let i = 2; i < JOINTS - 12; i++) {
      const half = this.half[i]!;
      const place = -side * lerp(-0.05, 0.62, noise(seed + i * 3.1));
      const long = half * lerp(0.1, 0.3, noise(seed + i * 5.7));
      const angle = Math.atan2(-this.normalX[i]!, this.normalY[i]!);
      const x = this.sideX(i, place);
      const y = this.sideY(i, place);
      ctx.moveTo(x + Math.cos(angle) * long, y + Math.sin(angle) * long);
      ctx.ellipse(x, y, long, long * 0.6, angle, 0, TAU);
    }
  }
}

type Layer = 'back' | 'edge' | 'front' | 'top';

interface ArmPlan {
  layer: Layer;
  /** From the left edge (a part of the width), or from the head. */
  from: 'screen' | 'head';
  x: number;
  /** In units of the head, below the bottom edge or above the top edge. */
  y: number;
  /** A part of the height for the edges, else units of the head. */
  length: number;
  half: number;
  /** Direction from the root to the tip. */
  bend: readonly number[];
  /** 1: the suckers are on the right side of the way up. */
  suckers: 1 | -1;
  wave: number;
  pace: number;
  phase: number;
  /** The crowd at which it starts to come. Below 0: always here. */
  after: number;
}

const arm = (
  layer: Layer,
  from: ArmPlan['from'],
  place: readonly [x: number, y: number],
  size: readonly [length: number, half: number],
  bend: readonly number[],
  suckers: 1 | -1,
  motion: readonly [wave: number, pace: number, phase: number],
  after = -1
): ArmPlan => ({
  layer,
  from,
  x: place[0],
  y: place[1],
  length: size[0],
  half: size[1],
  bend,
  suckers,
  wave: motion[0],
  pace: motion[1],
  phase: motion[2],
  after,
});

const ARMS: readonly ArmPlan[] = [
  arm(
    'back',
    'screen',
    [0.3, 30],
    [430, 24],
    [-0.5, -0.3, 0.1, 0.2, -0.5, -3.6],
    -1,
    [0.3, 0.7, 1],
    0.12
  ),
  arm(
    'back',
    'screen',
    [0.93, 30],
    [400, 25],
    [-0.5, -0.5, 0, 0.3, 0.9, 4],
    1,
    [0.3, 0.62, 4],
    0.16
  ),
  arm(
    'edge',
    'screen',
    [0.13, 40],
    [0.86, 40],
    [-0.42, -0.2, 0.12, 0.1, 0, 0.5, 3.5],
    1,
    [0.16, 0.55, 0],
    -1
  ),
  arm(
    'edge',
    'screen',
    [0.9, 40],
    [0.74, 38],
    [0.36, 0.16, -0.1, 0.02, 0.1, -0.5, -3.7],
    -1,
    [0.17, 0.5, 2.4],
    -1
  ),
  arm(
    'front',
    'head',
    [-90, 40],
    [450, 40],
    [-1.1, -0.95, -0.6, 0.1, 1.3, 4.4],
    1,
    [0.2, 0.8, 0.6]
  ),
  arm(
    'front',
    'head',
    [110, 40],
    [380, 37],
    [0.6, 0.95, 0.8, 0.2, -1, -4.4],
    -1,
    [0.2, 0.74, 3.1]
  ),
  arm(
    'front',
    'head',
    [-20, 34],
    [330, 35],
    [0.2, 0.75, 1.25, 1.2, 0.7, -2.6],
    1,
    [0.18, 0.9, 5]
  ),
  arm(
    'top',
    'screen',
    [0.24, 26],
    [215, 19],
    [3.3, 3.1, 2.8, 3, 4.1, 7.2],
    1,
    [0.34, 0.8, 1.7],
    0.72
  ),
  arm(
    'top',
    'screen',
    [0.56, 30],
    [150, 15],
    [3, 3.2, 3.4, 3.1, 2, -0.8],
    -1,
    [0.36, 0.95, 4.2],
    0.78
  ),
  arm(
    'top',
    'screen',
    [0.86, 26],
    [250, 21],
    [2.9, 3.1, 3.4, 3.2, 2.2, -1],
    -1,
    [0.32, 0.7, 0.4],
    0.75
  ),
];

// ------------------------------------------------------------ The pictures

const CORAL = {
  deep: '#4a1838',
  dark: '#8a2f45',
  mid: '#c4553f',
  light: '#f0906a',
  under: '#d99a86',
} as const;

function createWhirl(): Sprite {
  const radius = 360;
  return paintPicture(radius * 2, radius * 2, 1, radius, radius, ctx => {
    ctx.globalCompositeOperation = 'lighter';
    const haze = ['#ff8f6b', '#d2507a', '#1fa89c', '#1b6f9a'].map(color =>
      createGlow(color, 64)
    );
    const place = (t: number, spread: number) => {
      const turn = (Math.floor(Math.random() * 3) / 3) * TAU;
      const angle = turn + t * 5.4 + random(-1, 1) * random(0, spread);
      const reach = (0.08 + 0.86 * t) * radius;
      return { x: Math.cos(angle) * reach, y: Math.sin(angle) * reach };
    };
    for (let i = 0; i < 260; i++) {
      const t = Math.random() ** 0.7;
      const { x, y } = place(t, 0.5);
      const tint = haze[Math.min(Math.floor(t * 2.6 + random(0, 1.4)), 3)];
      ctx.globalAlpha = 0.24 * (1 - t * 0.7);
      if (tint) drawCentred(ctx, tint, x, y, random(50, 130));
    }
    for (let i = 0; i < 2600; i++) {
      const t = Math.random() ** 0.7;
      const { x, y } = place(t, 0.75);
      const size = random(0.9, 2.4);
      ctx.globalAlpha = random(0.2, 0.9) * (1 - t * t * 0.8);
      ctx.fillStyle =
        i % 3 === 0 ? '#ffc0a4' : i % 3 === 1 ? '#9ffbe9' : '#fff';
      ctx.fillRect(x, y, size, size);
    }
  });
}

/** Many soft lobes along a crooked way, so that it looks like ink in water. */
function createInk(color: string, seed: number): Sprite {
  return paintPicture(280, 180, 1, 140, 90, ctx => {
    const lobe = createGlow(color, 64);
    for (let string = 0; string < 7; string++) {
      let x = lerp(-60, 60, noise(seed + string));
      let y = lerp(-30, 30, noise(seed + string * 2.3));
      let angle = noise(seed + string * 4.1) * TAU;
      for (let i = 0; i < 16; i++) {
        angle += (noise(seed + string * 19 + i * 1.7) - 0.5) * 1.5;
        x += Math.cos(angle) * 11;
        y += Math.sin(angle) * 6;
        const edge = Math.max(Math.abs(x) / 140, Math.abs(y) / 90);
        const size = Math.min(lerp(70, 26, i / 15), (1 - edge) * 170);
        if (size < 4) break;
        ctx.globalAlpha = 0.3;
        drawCentred(ctx, lobe, x, y, size);
      }
    }
  });
}

function createRock(seed: number): Sprite {
  return paintPicture(120, 90, 2, 60, 45, ctx => {
    const outline = fill<Point>(11, i => {
      const angle = (i / 11) * TAU;
      const reach = lerp(0.72, 1.05, noise(seed + i * 2.7));
      return [Math.cos(angle) * 50 * reach, Math.sin(angle) * 32 * reach];
    });
    ctx.beginPath();
    outline.forEach(([x, y], i) =>
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)
    );
    ctx.closePath();
    const stone = ctx.createLinearGradient(-20, -40, 20, 40);
    stone.addColorStop(0, '#4b7480');
    stone.addColorStop(0.4, '#29424f');
    stone.addColorStop(1, '#0c1822');
    ctx.fillStyle = stone;
    ctx.fill();
    ctx.clip();
    // Flat faces, from a middle ridge to the edge.
    for (let i = 0; i < 11; i++) {
      const [x, y] = outline[i] as Point;
      const [nextX, nextY] = outline[(i + 1) % 11] as Point;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(nextX, nextY);
      ctx.lineTo(nextX * 0.45 + 6, nextY * 0.35 - 3);
      ctx.lineTo(x * 0.45 + 6, y * 0.35 - 3);
      ctx.fillStyle = y < 0 ? '#8fd0cf' : '#050a12';
      ctx.globalAlpha = lerp(0.06, 0.3, noise(seed + i * 7.9));
      ctx.fill();
    }
  });
}

/** An old rocket that broke in two. It points to the right. */
function createWreck(): Sprite {
  return paintPicture(170, 80, 2, 85, 40, ctx => {
    const hull = ctx.createLinearGradient(0, -20, 0, 20);
    hull.addColorStop(0, '#7fa9b0');
    hull.addColorStop(0.35, '#3d5c6b');
    hull.addColorStop(1, '#111f2c');
    const piece = (paint: () => void) => {
      ctx.fillStyle = hull;
      ctx.beginPath();
      paint();
      ctx.fill();
    };
    piece(() => {
      ctx.moveTo(8, -17);
      ctx.bezierCurveTo(36, -18, 62, -10, 78, 2);
      ctx.bezierCurveTo(60, 12, 34, 17, 4, 16);
      for (const [x, y] of [
        [12, 9],
        [3, 4],
        [13, -3],
        [5, -9],
      ] as const) {
        ctx.lineTo(x, y);
      }
      ctx.closePath();
    });
    ctx.save();
    ctx.translate(-12, 5);
    ctx.rotate(-0.24);
    piece(() => {
      ctx.moveTo(-4, -16);
      ctx.lineTo(-10, -7);
      ctx.lineTo(0, -1);
      ctx.lineTo(-8, 7);
      ctx.lineTo(-2, 16);
      ctx.lineTo(-44, 13);
      ctx.lineTo(-62, 27);
      ctx.lineTo(-56, 6);
      ctx.lineTo(-56, -6);
      ctx.lineTo(-64, -28);
      ctx.lineTo(-44, -13);
      ctx.closePath();
    });
    ctx.fillStyle = '#c4553f';
    ctx.globalAlpha = 0.7;
    ctx.fillRect(-36, -14, 6, 28);
    ctx.restore();
    ctx.fillStyle = '#0a141d';
    ctx.globalAlpha = 1;
    for (const x of [24, 36, 48]) ctx.fillRect(x, -6, 6, 5);
    ctx.fillStyle = '#52ffe0';
    ctx.globalAlpha = 0.5;
    ctx.fillRect(36, -6, 6, 5);
  });
}

const HEAD = { left: -262, top: -200, width: 480, height: 436 } as const;
const EYE = { x: 84, y: -20 } as const;

/** The face looks to the right. 0, 0 is behind the eye. */
const HEAD_SHAPE: readonly Point[] = [
  [190, 232],
  [150, 150],
  [124, 92],
  [120, 48],
  [130, 8],
  [128, -32],
  [104, -58],
  [72, -62],
  [50, -76],
  [34, -108],
  [-4, -146],
  [-66, -174],
  [-140, -178],
  [-206, -148],
  [-240, -92],
  [-232, -34],
  [-186, 10],
  [-134, 38],
  [-106, 68],
  [-106, 106],
  [-144, 160],
  [-200, 232],
];

function paintHead(): Sprite {
  const { left, top, width, height } = HEAD;
  return paintPicture(width, height, 1.7, -left, -top, ctx => {
    ctx.lineCap = 'round';
    const skin = ctx.createLinearGradient(-60, -210, 50, 190);
    skin.addColorStop(0, '#b95145');
    skin.addColorStop(0.35, '#a84743');
    skin.addColorStop(0.66, '#7d2a43');
    skin.addColorStop(1, CORAL.deep);
    ctx.beginPath();
    traceShape(ctx, HEAD_SHAPE);
    ctx.fillStyle = skin;
    ctx.fill();
    ctx.save();
    ctx.clip();

    const shadow = createGlow('#2a0a2c', 128);
    const warm = createGlow('#ff9d72', 128);
    const cold = createGlow('#3fe0d0', 128);
    ctx.globalAlpha = 0.75;
    drawCentred(ctx, shadow, -190, 40, 300, 260);
    drawCentred(ctx, shadow, -60, 60, 330, 170);
    drawCentred(ctx, shadow, 30, 190, 420, 190);
    ctx.globalAlpha = 0.5;
    drawCentred(ctx, warm, -110, -120, 260, 130);
    drawCentred(ctx, warm, 92, -30, 110, 100);

    // The skin of an octopus: patches of many sizes, small ones at the face.
    for (let i = 0; i < 190; i++) {
      const x = lerp(-240, 140, noise(i * 1.3));
      const y = lerp(-175, 170, noise(i * 2.9 + 4));
      const size = lerp(2, 10, noise(i * 4.7) ** 2) * (x > 40 ? 0.6 : 1);
      ctx.globalAlpha = lerp(0.12, 0.34, noise(i * 6.1));
      ctx.fillStyle = i % 3 === 0 ? '#e88a6c' : '#5a1836';
      ctx.beginPath();
      ctx.ellipse(x, y, size * 1.4, size * 0.85, noise(i) * TAU, 0, TAU);
      ctx.fill();
    }
    // Folds between the arms.
    ctx.strokeStyle = '#35102c';
    ctx.lineWidth = 7;
    ctx.globalAlpha = 0.35;
    ctx.beginPath();
    for (const x of [-70, -20, 34, 84]) {
      ctx.moveTo(x * 0.6 + 12, 96);
      ctx.quadraticCurveTo(x * 0.8 + 10, 140, x * 1.6, 230);
    }
    ctx.stroke();

    // Light from the sky on the mantle and the brow.
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.26;
    drawCentred(ctx, cold, -130, -210, 270, 130);
    const rim = ctx.createLinearGradient(-150, -190, -40, 60);
    rim.addColorStop(0, 'rgba(82, 230, 210, 1)');
    rim.addColorStop(1, 'rgba(82, 230, 210, 0)');
    ctx.strokeStyle = rim;
    ctx.beginPath();
    traceShape(ctx, HEAD_SHAPE);
    for (const [wide, alpha] of [
      [26, 0.1],
      [14, 0.14],
      [6, 0.22],
    ] as const) {
      ctx.lineWidth = wide;
      ctx.globalAlpha = alpha;
      ctx.stroke();
    }
    ctx.restore();

    // The siphon, the pipe that pushes the water out.
    ctx.fillStyle = '#5e1f3a';
    ctx.beginPath();
    traceShape(ctx, [
      [-62, 46],
      [-30, 30],
      [-2, 44],
      [6, 70],
      [18, 92],
      [-4, 104],
      [-26, 92],
      [-54, 78],
    ]);
    ctx.fill();
    ctx.fillStyle = '#2c0c26';
    ctx.beginPath();
    ctx.ellipse(8, 96, 12, 6, -0.45, 0, TAU);
    ctx.fill();

    paintEye(ctx);
  });
}

function paintEye(ctx: Ctx): void {
  const { x, y } = EYE;
  ctx.fillStyle = '#5c1c38';
  ctx.globalAlpha = 0.8;
  ctx.beginPath();
  ctx.moveTo(x - 36, y + 4);
  ctx.bezierCurveTo(x - 22, y - 26, x + 24, y - 28, x + 38, y - 2);
  ctx.bezierCurveTo(x + 26, y + 24, x - 18, y + 26, x - 36, y + 4);
  ctx.fill();
  ctx.globalAlpha = 1;

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x - 27, y + 3);
  ctx.bezierCurveTo(x - 14, y - 6, x + 18, y - 10, x + 31, y - 1);
  ctx.bezierCurveTo(x + 20, y + 17, x - 12, y + 19, x - 27, y + 3);
  ctx.clip();
  const iris = ctx.createLinearGradient(0, y - 8, 0, y + 16);
  iris.addColorStop(0, '#8a5a24');
  iris.addColorStop(1, '#f0c46a');
  ctx.fillStyle = iris;
  ctx.fillRect(x - 40, y - 20, 80, 50);
  // The bar is near the front corner: it looks away over the whirl.
  ctx.fillStyle = '#1a0818';
  ctx.beginPath();
  ctx.ellipse(x + 13, y + 1, 13, 4.2, -0.12, 0, TAU);
  ctx.fill();
  ctx.restore();

  // The heavy lid, and a fold below that seems to smile.
  ctx.fillStyle = '#c55a48';
  ctx.beginPath();
  ctx.moveTo(x - 34, y + 5);
  ctx.bezierCurveTo(x - 24, y - 28, x + 24, y - 32, x + 37, y - 1);
  ctx.bezierCurveTo(x + 20, y - 9, x - 12, y - 6, x - 34, y + 5);
  ctx.fill();
  ctx.strokeStyle = '#f7a883';
  ctx.globalAlpha = 0.6;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x - 22, y - 14);
  ctx.quadraticCurveTo(x + 4, y - 30, x + 28, y - 13);
  ctx.stroke();
  ctx.strokeStyle = '#3a1028';
  ctx.globalAlpha = 0.6;
  ctx.beginPath();
  ctx.moveTo(x - 24, y + 14);
  ctx.quadraticCurveTo(x + 4, y + 30, x + 30, y + 10);
  ctx.stroke();
  ctx.globalAlpha = 1;
}

const POSES = 12;
const BABY = { width: 110, height: 170, originX: 55, originY: 62 } as const;

/** One picture for each step of the swim: open arms, then a push. */
function paintBaby(pose: number, skin: string, dark: string, glow: string) {
  return paintPicture(
    BABY.width,
    BABY.height,
    1.3,
    BABY.originX,
    BABY.originY,
    ctx => {
      const beat = (pose / POSES) * TAU;
      const open = 0.5 + 0.5 * Math.cos(beat);
      ctx.globalAlpha = 0.4;
      drawCentred(ctx, createGlow(glow, 64), 0, 0, 108);
      ctx.globalAlpha = 1;
      const shade = ctx.createLinearGradient(0, -50, 0, 90);
      shade.addColorStop(0, skin);
      shade.addColorStop(1, dark);
      const limb = new Tentacle();
      const spread = [-1, 1, -0.62, 0.62, -0.2, 0.24];
      spread.forEach((side, i) => {
        limb.grow(
          side * 15,
          20,
          lerp(84, 66, open) - Math.abs(side) * 8,
          7.5,
          s =>
            Math.PI -
            side * lerp(0.15, 1.35, open) * (1 - s * 0.7) +
            side * open * 2.2 * s ** 3 +
            0.35 * s * Math.sin(beat - s * 4 + i)
        );
        ctx.fillStyle = i < 2 ? dark : shade;
        ctx.beginPath();
        limb.trace(ctx, -1, 1);
        ctx.fill();
      });
      const slim = lerp(0.9, 1.06, open);
      ctx.fillStyle = shade;
      ctx.beginPath();
      traceShape(ctx, [
        [0, -54],
        [22 * slim, -44],
        [29 * slim, -20],
        [20, 4],
        [22, 18],
        [12, 34],
        [-12, 34],
        [-22, 18],
        [-20, 4],
        [-29 * slim, -20],
        [-22 * slim, -44],
      ]);
      ctx.fill();
      // Closed eyes: nothing here may look at the player.
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#1b0a22';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-15, 13);
      ctx.quadraticCurveTo(-10, 18, -5, 14);
      ctx.moveTo(6, 14);
      ctx.quadraticCurveTo(11, 18, 16, 13);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.globalAlpha = 0.35;
      ctx.beginPath();
      ctx.moveTo(-20 * slim, -22);
      ctx.quadraticCurveTo(-18 * slim, -40, -4, -46);
      ctx.stroke();
    }
  );
}

const BABIES = [
  { after: 0.42, x: 0.2, y: 0.2, size: 0.17, lean: 0.5, skin: 0, phase: 0 },
  { after: 0.47, x: 0.78, y: 0.12, size: 0.14, lean: -0.6, skin: 1, phase: 2 },
  { after: 0.52, x: 0.6, y: 0.27, size: 0.1, lean: 0.8, skin: 0, phase: 4 },
  { after: 0.56, x: 0.36, y: 0.08, size: 0.1, lean: -0.3, skin: 1, phase: 5 },
] as const;

const WRECKS = [
  { sprite: 0, y: 0.17, size: 0.2, pace: 0.011, offset: 0.62, tilt: -0.3 },
  { sprite: 1, y: 0.1, size: 0.13, pace: 0.014, offset: 0.25, tilt: 0.2 },
  { sprite: 2, y: 0.31, size: 0.08, pace: 0.018, offset: 0.9, tilt: 1 },
  { sprite: 1, y: 0.62, size: 0.09, pace: 0.013, offset: 0.1, tilt: 2 },
  { sprite: 0, y: 0.25, size: 0.11, pace: 0.009, offset: 0.4, tilt: 0.5 },
  { sprite: 2, y: 0.04, size: 0.06, pace: 0.02, offset: 0.5, tilt: 0 },
] as const;

const INKS = [
  { sprite: 0, x: 0.05, y: 0.36, size: 1.1, alpha: 0.75 },
  { sprite: 1, x: 0.95, y: 0.6, size: 1.2, alpha: 0.75 },
  { sprite: 0, x: 0.7, y: 0.03, size: 1.1, alpha: 0.7 },
  { sprite: 1, x: 0.25, y: 0.68, size: 1, alpha: 0.6 },
] as const;

const MISTS = [
  { x: 0.1, y: 0.2, size: 1.3, alpha: 0.42 },
  { x: 0.95, y: 0.4, size: 1.2, alpha: 0.4 },
  { x: 0.6, y: 0.08, size: 1, alpha: 0.32 },
  { x: 0.1, y: 0.66, size: 1.2, alpha: 0.34 },
] as const;

const COIL_START = 13;
const COIL_TURNS = 1.8;

/** Level 18: a friendly giant rises from a whirl of stars. */
export const createGalaxyKraken: SceneFactory = palette => {
  const whirl = createWhirl();
  const inks = [createInk('#02030c', 3), createInk('#050616', 40)];
  const drifters = [createWreck(), createRock(5), createRock(21)];
  const head = paintHead();
  const teal = createGlow(palette.accentAlt, 64);
  const mist = createGlow('#0f7f86', 128);
  const ember = createGlow('#d2563f', 128);
  const shade = createGlow('#02060c', 128);
  const tentacles = ARMS.map(() => new Tentacle());
  const coil = new Tentacle();
  /** Painted when the first one comes. */
  let babies: Sprite[][] | null = null;

  const stars = fill(110, () => ({
    x: Math.random(),
    y: Math.random() ** 1.3,
    size: random(0.7, 2),
  }));
  const dust = fill(26, () => ({
    at: Math.random(),
    lane: random(0.5, 1.2),
    size: random(0.6, 1.4),
  }));

  const nearSkin = cacheGradient((ctx, _width, height) => {
    const skin = ctx.createLinearGradient(0, height * 0.1, 0, height);
    skin.addColorStop(0, '#8d3b52');
    skin.addColorStop(0.5, '#b04c47');
    skin.addColorStop(0.8, '#cf6249');
    skin.addColorStop(1, CORAL.dark);
    return skin;
  });
  const farSkin = cacheGradient((ctx, _width, height) => {
    const skin = ctx.createLinearGradient(0, height * 0.55, 0, height);
    skin.addColorStop(0, '#7a3450');
    skin.addColorStop(1, '#35163a');
    return skin;
  });

  const unitOf = ({ minSide, height }: SceneFrame): number =>
    Math.min(minSide / 480, height / 950);
  const headX = ({ width }: SceneFrame): number => width * 0.47;

  // ------------------------------------------------------------- Drawing

  function drawSky(ctx: Ctx, frame: SceneFrame): void {
    const { width, height, minSide, time, alpha, energy } = frame;
    ctx.globalCompositeOperation = 'lighter';
    const reach = Math.max(minSide, height * 0.6);
    MISTS.forEach(({ x, y, size, alpha: strength }, i) => {
      setAlpha(ctx, strength * (1 + 0.25 * energy) * alpha);
      drawCentred(
        ctx,
        mist,
        (x + 0.04 * Math.sin(time * 0.12 + i * 2)) * width,
        (y + 0.02 * Math.cos(time * 0.15 + i)) * height,
        Math.max(size * reach, width * 0.6),
        size * reach * 0.75
      );
    });
    ctx.fillStyle = '#c9fff4';
    for (let group = 0; group < 2; group++) {
      ctx.beginPath();
      for (let i = group; i < stars.length; i += 2) {
        const star = stars[i]!;
        ctx.rect(star.x * width, star.y * height, star.size, star.size);
      }
      setAlpha(ctx, (0.45 + 0.2 * Math.sin(time + group * 2.5)) * alpha);
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
    INKS.forEach(({ sprite, x, y, size, alpha: strength }, i) => {
      ctx.save();
      ctx.translate(
        (x + 0.07 * Math.sin(time * 0.1 + i * 1.7)) * width,
        (y + 0.02 * Math.sin(time * 0.17 + i)) * height
      );
      ctx.rotate(0.2 * Math.sin(time * 0.08 + i * 3));
      const swell = size * (1 + 0.08 * Math.sin(time * 0.23 + i * 2));
      setAlpha(ctx, strength * alpha);
      drawCentred(ctx, inks[sprite]!, 0, 0, reach * swell, reach * swell * 0.6);
      ctx.restore();
    });
  }

  function drawDrifters(ctx: Ctx, frame: SceneFrame): void {
    const { width, height, minSide, time, alpha } = frame;
    WRECKS.forEach(({ sprite, y, size, pace, offset, tilt }, i) => {
      const picture = drifters[sprite]!;
      const long = size * minSide * 1.25;
      const way = fract(offset + time * pace * (i % 2 === 0 ? 1 : -1));
      ctx.save();
      ctx.translate(
        lerp(-long, width + long, way),
        (y + 0.012 * Math.sin(time * 0.4 + i)) * height
      );
      ctx.rotate(tilt + time * 0.09 * (i % 2 === 0 ? 1 : -1));
      setAlpha(ctx, 0.85 * alpha);
      drawCentred(
        ctx,
        picture,
        0,
        0,
        long,
        (long * picture.height) / picture.width
      );
      ctx.restore();
    });
  }

  /** Flat and cut by the lower edge, so it is never a ring. */
  function drawWhirl(ctx: Ctx, frame: SceneFrame, near: boolean): void {
    const { width, height, minSide, time, alpha, energy } = frame;
    const span = Math.max(width * 1.4, minSide * 1.8);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.translate(width * 0.5, height * (near ? 1.04 : 0.84));
    ctx.rotate(-0.07);
    ctx.scale(1, Math.min(0.34, (height * 0.4) / span));
    if (!near) {
      setAlpha(ctx, 0.6 * alpha);
      drawCentred(ctx, ember, 0, 0, span * 0.95);
    }
    ctx.rotate(time * (near ? 0.09 : 0.06));
    setAlpha(ctx, (near ? 0.5 : 0.95) * (1 + 0.2 * energy) * alpha);
    drawCentred(ctx, whirl, 0, 0, span);
    ctx.restore();
  }

  function layArm(index: number, frame: SceneFrame, shown: number): void {
    const plan = ARMS[index]!;
    const { width, height, time, energy } = frame;
    const unit = unitOf(frame);
    const x =
      plan.from === 'head' ? headX(frame) + plan.x * unit : plan.x * width;
    // A new one slides in from its edge.
    const away = (plan.y + (1 - shown) * 160) * unit;
    const y = plan.layer === 'top' ? -away : height + away;
    const length =
      plan.layer === 'edge' ? plan.length * height : plan.length * unit;
    const beat = time * plan.pace * (1 + 0.15 * energy);
    const curl = 0.16 * Math.sin(beat * 0.8 + plan.phase * 2);
    const tip =
      plan.bend[plan.bend.length - 1]! - plan.bend[plan.bend.length - 3]!;
    tentacles[index]!.grow(
      x,
      y,
      length,
      plan.half * unit,
      s =>
        follow(plan.bend, s) +
        tip * curl * s ** 4 +
        plan.wave * (0.25 + s) * Math.sin(beat * 1.6 - s * 4.2 + plan.phase)
    );
  }

  function paintArm(
    ctx: Ctx,
    tentacle: Tentacle,
    suckers: 1 | -1,
    far: boolean,
    skin: CanvasGradient,
    alpha: number,
    from = 0,
    to = JOINTS - 1
  ): void {
    const ribbon = (color: string, a: number, b: number, strength: number) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      tentacle.trace(ctx, a * suckers, b * suckers, from, to);
      setAlpha(ctx, strength * alpha);
      ctx.fill();
    };
    ctx.fillStyle = skin;
    ctx.beginPath();
    tentacle.trace(ctx, -1, 1, from, to);
    setAlpha(ctx, alpha);
    ctx.fill();
    if (!far) {
      ribbon('#2f0d2c', 0.12, 1, 0.3);
      ribbon(CORAL.under, 0.4, 1, 0.42);
    }
    ctx.fillStyle = '#54203a';
    ctx.beginPath();
    tentacle.traceSuckers(ctx, suckers, from, to);
    setAlpha(ctx, 0.6 * alpha);
    ctx.fill();
    if (!far && from === 0) {
      ctx.fillStyle = '#5a1836';
      ctx.beginPath();
      tentacle.traceSpots(ctx, suckers, suckers * 7);
      setAlpha(ctx, 0.3 * alpha);
      ctx.fill();
    }
    ribbon('#6ff0dc', -1, far ? -0.86 : -0.9, far ? 0.3 : 0.5);
  }

  /** Teal light that runs to the tips, one arm after the other. */
  function drawTipLight(
    ctx: Ctx,
    tentacle: Tentacle,
    index: number,
    frame: SceneFrame,
    strength: number
  ): void {
    if (strength <= 0) return;
    ctx.globalCompositeOperation = 'lighter';
    const unit = unitOf(frame);
    for (let i = 24; i < JOINTS; i += 3) {
      const s = i / (JOINTS - 1);
      const wave = Math.sin(frame.time * 2.1 - s * 7 + index * 0.9);
      if (wave <= 0) continue;
      setAlpha(
        ctx,
        0.6 * wave * wave * smoothstep((s - 0.45) / 0.4) * strength
      );
      const size = (tentacle.half[i]! * 3.4 + 9 * unit) * 1.2;
      drawCentred(ctx, teal, tentacle.x[i]!, tentacle.y[i]!, size);
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  function drawArms(ctx: Ctx, frame: SceneFrame, layer: Layer): void {
    const { width, height, crowd, alpha } = frame;
    const lit = reveal(crowd, 0.7, 0.95);
    ARMS.forEach((plan, index) => {
      if (plan.layer !== layer) return;
      const shown =
        plan.after < 0 ? 1 : reveal(crowd, plan.after, plan.after + 0.18);
      if (shown <= 0) return;
      const tentacle = tentacles[index]!;
      layArm(index, frame, shown);
      const far = layer === 'back' || layer === 'top';
      const skin = (far ? farSkin : nearSkin)(ctx, width, height);
      paintArm(ctx, tentacle, plan.suckers, far, skin, solid(alpha) * shown);
      drawTipLight(ctx, tentacle, index, frame, lit * alpha);
    });
  }

  /** One more arm, with an asteroid that it found. */
  function drawCoil(ctx: Ctx, frame: SceneFrame): void {
    const { width, height, time, crowd, alpha } = frame;
    const shown = reveal(crowd, 0.14, 0.33);
    if (shown <= 0) return;
    const unit = unitOf(frame);
    const sway = Math.sin(time * 0.6);
    const rockX = width * 0.8 + sway * 8 * unit;
    const rockY =
      height - (262 + 8 * Math.sin(time * 0.8) - (1 - shown) * 260) * unit;
    const wide = 47 * unit;
    const startX = rockX + wide;
    const startY = rockY + 44 * unit;
    const rootX = width * 0.86;
    const rootY = height + 60 * unit;
    for (let i = 0; i < JOINTS; i++) {
      if (i < COIL_START) {
        const t = i / COIL_START;
        const u = 1 - t;
        const [a, b, c, d] = [u ** 3, 3 * u * u * t, 3 * u * t * t, t ** 3];
        coil.x[i] =
          a * rootX +
          b * (rootX - (30 + 14 * sway) * unit) +
          c * (startX + 6 * unit) +
          d * startX;
        coil.y[i] =
          a * rootY +
          b * (rootY - 110 * unit) +
          c * (startY + 95 * unit) +
          d * startY;
      } else {
        const q = (i - COIL_START) / (JOINTS - 1 - COIL_START);
        const angle = q * COIL_TURNS * TAU;
        const reach = wide * (1 - 0.22 * q);
        coil.x[i] = rockX + Math.cos(angle) * reach;
        coil.y[i] = startY - Math.sin(angle) * reach * 0.3 - q * 92 * unit;
      }
    }
    coil.finish(33 * unit);
    const skin = nearSkin(ctx, width, height);
    const strength = solid(alpha) * shown;
    paintArm(ctx, coil, -1, false, skin, strength);
    const rock = drifters[1]!;
    ctx.save();
    ctx.translate(rockX, rockY);
    ctx.rotate(0.1 * sway - 0.2);
    setAlpha(ctx, strength);
    drawCentred(ctx, rock, 0, 0, 122 * unit, 178 * unit);
    ctx.restore();
    // The half turns that pass in front of the rock.
    const joint = (turn: number): number =>
      Math.min(
        Math.round(
          COIL_START + (turn / COIL_TURNS) * (JOINTS - 1 - COIL_START)
        ),
        JOINTS - 1
      );
    paintArm(ctx, coil, -1, false, skin, strength, joint(0.5), joint(1));
    paintArm(ctx, coil, -1, false, skin, strength, joint(1.5), JOINTS - 1);
    drawTipLight(ctx, coil, 7, frame, reveal(crowd, 0.7, 0.95) * alpha);
  }

  function drawHead(ctx: Ctx, frame: SceneFrame): void {
    const { height, time, alpha } = frame;
    const unit = unitOf(frame);
    const breath = Math.sin(time * 0.9);
    ctx.save();
    ctx.translate(
      headX(frame),
      height - (112 + 5 * Math.sin(time * 0.5)) * unit
    );
    ctx.rotate(0.025 * Math.sin(time * 0.37));
    ctx.scale(unit * (1 - 0.012 * breath), unit * (1 + 0.02 * breath));
    setAlpha(ctx, solid(alpha));
    ctx.drawImage(head, HEAD.left, HEAD.top, HEAD.width, HEAD.height);
    // A slow blink, as old animals do.
    const blink = Math.sin(Math.PI * clamp01(fract(time / 6.5) * 9 - 7.8));
    if (blink > 0.02) {
      const { x, y } = EYE;
      ctx.fillStyle = '#b85046';
      ctx.beginPath();
      ctx.moveTo(x - 33, y + 4);
      ctx.bezierCurveTo(x - 14, y - 12, x + 18, y - 14, x + 36, y - 1);
      const low = lerp(-10, 20, blink);
      ctx.bezierCurveTo(x + 20, y + low, x - 12, y + low, x - 33, y + 4);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawBabies(ctx: Ctx, frame: SceneFrame): void {
    const { width, height, minSide, time, crowd, alpha } = frame;
    if (crowd < 0.42) return;
    babies ??= [
      fill(POSES, i => paintBaby(i, '#ff9c78', '#8a3358', '#ff7a5c')),
      fill(POSES, i => paintBaby(i, '#58d8c8', '#1b5f7c', '#2fd0c0')),
    ];
    for (const baby of BABIES) {
      const shown = reveal(crowd, baby.after, baby.after + 0.14);
      if (shown <= 0) continue;
      const beat = fract(time * 0.55 + baby.phase * 0.17);
      const pose = babies[baby.skin]![Math.floor(beat * POSES) % POSES]!;
      const tall = baby.size * Math.min(minSide, height * 0.6) * 1.35;
      const roam = time * 0.16 + baby.phase;
      // Each push moves it a little: up with the push, back while it opens.
      const push = -Math.cos(beat * TAU - 0.9) * tall * 0.09;
      const lean = baby.lean * Math.cos(roam) + 0.1 * Math.sin(time * 0.7);
      ctx.save();
      ctx.translate(
        (baby.x + 0.1 * Math.sin(roam)) * width + Math.sin(lean) * push,
        (baby.y + 0.025 * Math.sin(roam * 1.7)) * height - Math.cos(lean) * push
      );
      ctx.rotate(lean);
      const scale = tall / BABY.height;
      ctx.scale(scale, scale);
      setAlpha(ctx, 0.85 * shown * alpha);
      ctx.drawImage(
        pose,
        -BABY.originX,
        -BABY.originY,
        BABY.width,
        BABY.height
      );
      ctx.restore();
    }
  }

  /** Sparks that the whirl carries around the giant. */
  function drawDust(ctx: Ctx, frame: SceneFrame): void {
    const { width, height, time, alpha, energy } = frame;
    const unit = unitOf(frame);
    ctx.globalCompositeOperation = 'lighter';
    for (const { at, lane, size } of dust) {
      const angle = (at + time * 0.03 * (1 + 0.4 * energy)) * TAU;
      const depth = Math.sin(angle);
      setAlpha(ctx, (0.35 + 0.25 * depth) * alpha);
      drawCentred(
        ctx,
        teal,
        width * (0.5 + 0.55 * lane * Math.cos(angle)),
        height * (0.92 + 0.1 * lane * depth),
        size * (12 + 5 * depth) * unit
      );
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  return {
    resize() {},
    update() {},
    draw(ctx, frame) {
      const { width, height, alpha } = frame;
      drawSky(ctx, frame);
      drawDrifters(ctx, frame);
      drawWhirl(ctx, frame, false);
      // The middle stays dark for the target and its ring.
      setAlpha(ctx, 0.45 * alpha);
      drawCentred(
        ctx,
        shade,
        width / 2,
        height * 0.46,
        width * 1.2,
        height * 0.6
      );
      drawArms(ctx, frame, 'top');
      drawBabies(ctx, frame);
      drawArms(ctx, frame, 'back');
      drawArms(ctx, frame, 'edge');
      drawHead(ctx, frame);
      drawCoil(ctx, frame);
      drawArms(ctx, frame, 'front');
      drawWhirl(ctx, frame, true);
      drawDust(ctx, frame);
    },
  };
};
