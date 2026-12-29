import {
  createGlow,
  createLine,
  drawCentred,
  drawLine,
  setAlpha,
  type Sprite,
} from '../canvas';
import { clamp01, fill, fract, random, smoothstep, TAU } from '../math';
import type { SceneFactory } from '../types';
import {
  type Coat,
  createPart,
  Crossing,
  cycleLength,
  drawQuadruped,
  type Gait,
  noise,
  paintCanvas,
  type Point,
  Puppet,
  type Quadruped,
  reveal,
  solid,
  traceBlade,
  traceShape,
} from './midShared';

const STRIPE = '#1a0f0c';
const DETAIL = 2.4;
/** The tiger from nose to tail is about 260 units long. */
const TIGER_SPAN = 290;

const PROWL: Gait = {
  stride: 46,
  lift: 11,
  duty: 0.66,
  offsets: [0, 0.75, 0.5, 0.25],
  bob: 1.3,
  pitch: 0,
};
const GALLOP: Gait = {
  stride: 92,
  lift: 30,
  duty: 0.42,
  offsets: [0, 0.5, 0.09, 0.6],
  bob: 6,
  pitch: 0.1,
};

function coatGradient(
  ctx: CanvasRenderingContext2D,
  colors: readonly [string, string, string]
): CanvasGradient {
  const gradient = ctx.createLinearGradient(0, -100, 0, 0);
  gradient.addColorStop(0, colors[0]);
  gradient.addColorStop(0.42, colors[1]);
  gradient.addColorStop(0.62, colors[2]);
  gradient.addColorStop(1, colors[1]);
  return gradient;
}

const NEAR = ['#c56a26', '#b45c22', '#a9622f'] as const;
const FAR = ['#6d3716', '#5d3015', '#53301a'] as const;

/** One stripe: wide at its root, thin at its end. */
function stripe(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  endX: number,
  endY: number,
  half: number,
  bow: number
): void {
  const midX = (x + endX) / 2 + bow;
  const midY = (y + endY) / 2;
  ctx.moveTo(x - half, y);
  ctx.quadraticCurveTo(midX - half * 0.8, midY, endX, endY);
  ctx.quadraticCurveTo(midX + half * 0.8, midY, x + half, y);
  ctx.closePath();
}

const BODY: readonly Point[] = [
  [-84, -74],
  [-76, -88],
  [-54, -95],
  [-20, -89],
  [10, -90],
  [32, -99],
  [54, -97],
  [76, -99, 1.6],
  [88, -88, 1.6],
  [86, -68, 2],
  [74, -52, 2],
  [54, -43, 1.6],
  [26, -40],
  [-4, -38, 1.5],
  [-32, -43, 1.5],
  [-56, -52],
  [-78, -58],
];

const HEAD: readonly Point[] = [
  [-12, -6],
  [-6, -17],
  [6, -22, 0.6],
  [18, -19, 0.3],
  [27, -11, 0],
  [38, -8, 0],
  [43, -3, 0],
  [42, 4, 0],
  [38, 11, 0],
  [28, 14, 0.8],
  [16, 19, 2.2],
  [2, 18, 2.4],
  [-9, 9, 1.6],
];

function createTigerLook(): Quadruped {
  const body = createPart(-95, -110, 105, -25, DETAIL, ctx => {
    ctx.fillStyle = coatGradient(ctx, ['#c56a26', '#b45c22', '#c9a982']);
    traceShape(ctx, BODY, { length: 2.2 });
    ctx.fill();
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = STRIPE;
    ctx.beginPath();
    for (let i = 0; i < 13; i++) {
      const x = -76 + i * 11.4;
      const long = 24 + 14 * noise(i + 3);
      const half = 2 + 1.4 * noise(i + 9);
      stripe(ctx, x, -104, x - 7, -88 + long, half + 1, 5);
      if (i % 3 === 1) stripe(ctx, x + 5, -100, x + 2, -76, half, 3);
      stripe(ctx, x + 6, -34, x + 4, -50 - 12 * noise(i + 20), half, -4);
    }
    ctx.fill();
  });

  const head = createPart(-26, -40, 54, 34, DETAIL * 1.4, ctx => {
    const ear = (x: number, y: number, dark: boolean): void => {
      ctx.fillStyle = dark ? '#5d3015' : '#2a1812';
      ctx.beginPath();
      ctx.moveTo(x - 7, y + 8);
      ctx.bezierCurveTo(x - 10, y - 8, x + 4, y - 13, x + 8, y + 5);
      ctx.closePath();
      ctx.fill();
      if (dark) return;
      ctx.fillStyle = '#c8b295';
      ctx.beginPath();
      ctx.moveTo(x - 3, y + 6);
      ctx.bezierCurveTo(x - 4, y - 4, x + 3, y - 7, x + 5, y + 5);
      ctx.closePath();
      ctx.fill();
    };
    ear(9, -22, true);
    const fur = ctx.createLinearGradient(0, -22, 0, 20);
    fur.addColorStop(0, '#cb7029');
    fur.addColorStop(0.55, '#b9622a');
    fur.addColorStop(1, '#c9ae8c');
    ctx.fillStyle = fur;
    traceShape(ctx, HEAD, { length: 3 });
    ctx.fill();
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = '#d5c4a8';
    traceShape(ctx, [
      [29, -2],
      [44, -1],
      [42, 14],
      [28, 16],
      [14, 20],
      [15, 8],
    ]);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(21, -12.5, 5.5, 2.4, 0.5, 0, TAU);
    ctx.fill();
    ctx.fillStyle = STRIPE;
    ctx.beginPath();
    stripe(ctx, 4, -25, 9, -12, 1.7, 3);
    stripe(ctx, 10, -25, 14, -15, 1.4, 2);
    stripe(ctx, -4, -21, 0, -6, 2, 4);
    stripe(ctx, -10, -8, 6, 0, 2, 3);
    stripe(ctx, -9, 4, 9, 7, 2, 3);
    stripe(ctx, 0, 18, 14, 9, 2, 3);
    ctx.fill();
    // The eye looks along the path, not at the player.
    ctx.beginPath();
    ctx.moveTo(17, -8.5);
    ctx.quadraticCurveTo(22, -12, 27, -6);
    ctx.quadraticCurveTo(22, -5, 17, -8.5);
    ctx.fill();
    ctx.fillStyle = '#d9b34a';
    ctx.beginPath();
    ctx.ellipse(23, -7.8, 1.9, 1.3, 0.3, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#5a2a26';
    ctx.beginPath();
    ctx.ellipse(41.5, -4.5, 3.4, 2.7, 0.5, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = STRIPE;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(41, -1);
    ctx.quadraticCurveTo(39, 6, 28, 6);
    ctx.stroke();
    ctx.globalCompositeOperation = 'source-over';
    ear(0, -21, false);
    ctx.strokeStyle = '#d5c4a8';
    ctx.globalAlpha = 0.5;
    ctx.lineWidth = 0.5;
    ctx.beginPath();
    for (let i = 0; i < 3; i++) {
      ctx.moveTo(35, 1 + i * 2);
      ctx.quadraticCurveTo(30, 6 + i * 4, 20 + i * 3, 9 + i * 6);
    }
    ctx.stroke();
  });

  return {
    body,
    head,
    neck: [78, -84],
    hind: {
      x: -60,
      y: -72,
      upper: 32,
      lower: 33,
      foot: 22,
      bend: 1,
      widths: [18, 12, 5.5, 5.5],
    },
    front: {
      x: 48,
      y: -72,
      upper: 31,
      lower: 34,
      foot: 12,
      bend: -1,
      widths: [16, 10.5, 7, 6.5],
    },
    tail: {
      x: -80,
      y: -78,
      link: 15,
      widths: [5.5, 5, 4.6, 4.4, 4.2, 4, 3.4],
      angle: 2.35,
      curl: 0.14,
      fur: 0,
    },
    pawSize: 10,
  };
}

/** One tiger with its own canvas. */
function createTiger(look: Quadruped, seed: number, detail: number) {
  const puppet = new Puppet(-185, -130, 140, 6, detail, '#ffd08a', 0.45);
  let coat: Coat | null = null;
  return {
    pose(phase: number, gait: Gait, time: number): void {
      puppet.pose(ctx => {
        coat ??= {
          near: coatGradient(ctx, NEAR),
          far: coatGradient(ctx, FAR),
          paw: '#b98a5c',
          farPaw: '#6a4a30',
          mark: STRIPE,
        };
        drawQuadruped(
          ctx,
          look,
          {
            phase,
            gait,
            walk: 1,
            time: time + seed,
            headTurn: 0.1 + 0.06 * Math.sin(time * 0.6 + seed),
          },
          coat
        );
      });
    },
    draw: puppet.draw.bind(puppet),
  };
}

/** A leaf with deep cuts, from its stalk at the left. */
function createSplitLeaf(light: string, dark: string): Sprite {
  return paintCanvas(300, 260, ctx => {
    ctx.translate(6, 130);
    const color = ctx.createLinearGradient(0, -110, 0, 120);
    color.addColorStop(0, light);
    color.addColorStop(1, dark);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(18, 0);
    for (const side of [-1, 1]) {
      const lobes = 6;
      ctx.moveTo(30, 0);
      ctx.quadraticCurveTo(-22, side * 60, 36, side * 104);
      for (let i = 0; i < lobes; i++) {
        const t = i / lobes;
        const x = 40 + t * 215;
        const reach = 116 * Math.cos(t * 1.35) + 8;
        ctx.quadraticCurveTo(
          x + 32,
          side * (reach + 6),
          x + 44,
          side * reach * 0.68
        );
        ctx.quadraticCurveTo(
          x + 26,
          side * reach * 0.45,
          x + 12,
          side * reach * 0.26
        );
        ctx.quadraticCurveTo(
          x + 36,
          side * reach * 0.42,
          x + 50,
          side * reach * 0.6
        );
      }
      ctx.lineTo(290, 0);
      ctx.closePath();
    }
    ctx.fill();
    ctx.globalCompositeOperation = 'source-atop';
    ctx.strokeStyle = light;
    ctx.globalAlpha = 0.6;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(285, 0);
    ctx.stroke();
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      for (const side of [-1, 1]) {
        ctx.moveTo(30 + i * 36, 0);
        ctx.quadraticCurveTo(52 + i * 37, side * 30, 66 + i * 38, side * 90);
      }
    }
    ctx.stroke();
  });
}

/** A frond like a feather, from its stalk at the left. */
function createFrond(light: string, dark: string): Sprite {
  return paintCanvas(320, 200, ctx => {
    ctx.translate(4, 80);
    const count = 22;
    for (let i = 0; i < count; i++) {
      const t = i / count;
      const x = 20 + t * 270;
      const y = 40 * t * t;
      const length = 85 * Math.sin(Math.PI * (0.18 + 0.78 * t));
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(side * (1.05 - 0.45 * t) + 0.2 * t);
        ctx.fillStyle = side < 0 ? light : dark;
        traceBlade(ctx, length, 6.5, 8);
        ctx.fill();
        ctx.restore();
      }
    }
    ctx.strokeStyle = light;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(160, 0, 296, 44);
    ctx.stroke();
  });
}

const createEye = (): Sprite =>
  paintCanvas(48, 28, ctx => {
    ctx.fillStyle = '#c8d860';
    ctx.beginPath();
    ctx.moveTo(2, 10);
    ctx.quadraticCurveTo(26, -2, 46, 18);
    ctx.quadraticCurveTo(20, 32, 2, 10);
    ctx.fill();
    ctx.fillStyle = '#06130e';
    ctx.beginPath();
    ctx.ellipse(26, 14, 3.4, 10, 0, 0, TAU);
    ctx.fill();
  });

/** The dark wall of trees behind everything. */
function paintForest(width: number, height: number): Sprite {
  const detail = Math.min(1, 1100 / Math.max(width, height));
  return paintCanvas(width * detail, height * detail, ctx => {
    ctx.scale(detail, detail);
    const unit = Math.min(width, height);
    const trunks = Math.ceil(width / (unit * 0.2));
    for (let layer = 0; layer < 2; layer++) {
      ctx.fillStyle = layer ? '#041a13' : '#0a3022';
      ctx.globalAlpha = layer ? 0.6 : 0.5;
      for (let i = 0; i <= trunks; i++) {
        const seed = i + layer * 40;
        const x = ((i + noise(seed) * 0.7) / trunks) * width;
        const half = unit * (0.012 + 0.022 * noise(seed + 7)) * (1 + layer);
        const lean = unit * 0.1 * (noise(seed + 13) - 0.5);
        const foot = height * 1.05;
        ctx.beginPath();
        ctx.moveTo(x - half * 0.8 + lean, 0);
        ctx.quadraticCurveTo(x - half * 0.7, foot * 0.6, x - half * 2.6, foot);
        ctx.lineTo(x + half * 2.8, foot);
        ctx.quadraticCurveTo(
          x + half * 0.7,
          foot * 0.6,
          x + half * 0.8 + lean,
          0
        );
        ctx.fill();
      }
    }
    const floor = ctx.createLinearGradient(0, height * 0.74, 0, height);
    floor.addColorStop(0, 'rgba(3, 20, 14, 0)');
    floor.addColorStop(0.35, 'rgba(3, 20, 14, 0.75)');
    floor.addColorStop(1, 'rgba(2, 12, 9, 0.95)');
    ctx.globalAlpha = 1;
    ctx.fillStyle = floor;
    ctx.fillRect(0, height * 0.74, width, height * 0.26);
  });
}

interface Leaf {
  kind: 0 | 1 | 2 | 3;
  /** Parts of the canvas; `rise` is in parts of the shorter side. */
  x: number;
  y: number;
  rise: number;
  angle: number;
  size: number;
}

const LEAVES: readonly Leaf[] = [
  { kind: 3, x: 0.2, y: 0, rise: -0.05, angle: 1.9, size: 0.5 },
  { kind: 3, x: 0.62, y: 0, rise: -0.06, angle: 1.2, size: 0.52 },
  { kind: 3, x: 0, y: 0.34, rise: 0, angle: 0.25, size: 0.36 },
  { kind: 3, x: 1, y: 0.42, rise: 0, angle: 2.9, size: 0.36 },
  { kind: 2, x: 0.42, y: 0, rise: -0.1, angle: 1.45, size: 0.4 },
  { kind: 2, x: 0, y: 0.17, rise: 0, angle: 0.5, size: 0.4 },
  { kind: 2, x: 1, y: 0.2, rise: 0, angle: 2.65, size: 0.42 },
  { kind: 0, x: 0, y: 0, rise: 0.02, angle: 0.7, size: 0.56 },
  { kind: 0, x: 1, y: 0, rise: 0, angle: 2.35, size: 0.6 },
  { kind: 1, x: 0.78, y: 0, rise: -0.08, angle: 1.75, size: 0.48 },
  { kind: 1, x: 0.24, y: 0, rise: -0.1, angle: 1.3, size: 0.46 },
];

const FLOOR_LEAVES: readonly Leaf[] = [
  { kind: 1, x: 0, y: 1, rise: 0.02, angle: -0.75, size: 0.42 },
  { kind: 1, x: 0, y: 1, rise: 0.05, angle: -0.2, size: 0.42 },
  { kind: 0, x: 1, y: 1, rise: 0.05, angle: -2.5, size: 0.36 },
  { kind: 1, x: 1, y: 1, rise: 0.05, angle: -2.95, size: 0.42 },
  { kind: 3, x: 0.38, y: 1, rise: 0.07, angle: -1.9, size: 0.24 },
  { kind: 3, x: 0.62, y: 1, rise: 0.08, angle: -1.2, size: 0.24 },
];

/** Dark places between the leaves, first for the base and then for the crowd. */
const EYES: readonly Point[] = [
  [0.13, 0.5],
  [0.87, 0.6],
  [0.72, 0.27],
  [0.24, 0.65],
  [0.9, 0.36],
  [0.09, 0.33],
  [0.66, 0.6],
  [0.4, 0.2],
];

const RUN_SECONDS = 1.7;
const RUN_DELAY = 0.7;
/** A gap in the scene clock that means: the player came back to this stage. */
const RETURN_GAP = 1;

/** Stage 6: rain in the jungle at night, and a tiger that owns the path. */
export const createJungleTiger: SceneFactory = ({ accentAlt }) => {
  const sprites = [
    createSplitLeaf('#1d6b41', '#0a3422'),
    createFrond('#1c6a3c', '#0d4128'),
    createSplitLeaf('#114a30', '#07271b'),
    createFrond('#0f422b', '#08291c'),
  ] as const;
  const aspects = [260 / 300, 200 / 320, 260 / 300, 200 / 320] as const;
  const mist = createGlow('#4fa07a');
  const spark = createGlow(accentAlt, 32);
  const eye = createEye();
  const look = createTigerLook();
  const tiger = createTiger(look, 0, DETAIL);
  const cub = createTiger(look, 2.2, 1.5);
  const second = createTiger(look, 4.1, 1.7);
  const main = new Crossing(60, TIGER_SPAN * 0.6, 1.5);
  const other = new Crossing(150, TIGER_SPAN * 0.6, 4, -1);
  const flies = fill(26, i => ({
    x: Math.random(),
    y: random(0.45, 0.95),
    phase: random(0, TAU),
    pace: random(0.25, 0.6),
    from: i < 6 ? 0 : 0.1 + 0.8 * (i / 26),
  }));
  const dropLine = createLine('#a8e0cc');
  const drops = fill(90, () => ({
    x: Math.random(),
    y: Math.random(),
    pace: random(0.9, 1.4),
  }));
  const vines = [0.09, 0.3, 0.55, 0.7, 0.93].map((x, i) => ({
    x,
    length: 0.16 + 0.2 * noise(i + 2),
    phase: i * 1.9,
  }));
  let forest: Sprite | null = null;
  let entrance = 0;
  let lastTime = Number.NEGATIVE_INFINITY;

  const drawLeaf = (
    ctx: CanvasRenderingContext2D,
    leaf: Leaf,
    index: number,
    width: number,
    height: number,
    unit: number,
    time: number
  ): void => {
    const size = leaf.size * unit;
    const sway =
      0.045 * Math.sin(time * 0.8 + index * 1.7) +
      0.015 * Math.sin(time * 2.9 + index);
    ctx.save();
    ctx.translate(leaf.x * width, leaf.y * height + leaf.rise * unit);
    ctx.rotate(leaf.angle + sway);
    // Mirror the leaves of the right side, so that they hang down too.
    if (Math.cos(leaf.angle) < 0) ctx.scale(1, -1);
    const tall = size * aspects[leaf.kind];
    ctx.drawImage(sprites[leaf.kind], 0, -tall * 0.45, size, tall);
    ctx.restore();
  };

  return {
    resize(width, height) {
      forest = width > 0 && height > 0 ? paintForest(width, height) : null;
    },
    update({ time, dt, width, minSide, energy }) {
      if (Math.abs(time - lastTime) > dt + RETURN_GAP) entrance = 0;
      lastTime = time;
      entrance += dt;
      if (entrance < RUN_DELAY + RUN_SECONDS) return;
      const span = width / (minSide * 0.0024);
      const pace = 40 + 12 * energy;
      main.update(pace * dt, dt, span + 90);
      other.update(pace * 0.8 * dt, dt, span / 0.62);
    },
    draw(ctx, { width, height, minSide, time, energy, crowd, alpha }) {
      setAlpha(ctx, alpha);
      if (forest) ctx.drawImage(forest, 0, 0, width, height);

      for (let i = 0; i < 4; i++) {
        const drift =
          fract(time * 0.012 * (1 + i * 0.3) + i * 0.29) * 1.8 - 0.4;
        setAlpha(ctx, (0.1 + 0.03 * energy) * alpha);
        drawCentred(
          ctx,
          mist,
          drift * width,
          height * (0.6 + 0.07 * i),
          minSide * 1.5,
          minSide * 0.34
        );
      }

      EYES.forEach(([x, y], i) => {
        const shown = i < 3 ? 1 : reveal(crowd, 0.05 + i * 0.09, 0.2 + i * 0.1);
        const look = time * (0.21 + 0.02 * i) + i * 0.37;
        // Open most of the time, one quick blink, then gone for a while.
        const cycle = fract(look);
        const open =
          smoothstep(cycle * 12) *
          smoothstep((0.8 - cycle) * 12) *
          (1 - smoothstep(1 - Math.abs(cycle - 0.4) * 40));
        if (shown * open < 0.02) return;
        const size = minSide * (0.026 + 0.008 * noise(i));
        const shift = Math.sin(time * 0.3 + i) * size * 0.3;
        setAlpha(ctx, 0.5 * shown * alpha);
        for (const side of [-1, 1]) {
          ctx.save();
          ctx.translate(x * width + shift + side * size * 0.85, y * height);
          ctx.scale(-side, open);
          ctx.drawImage(eye, -size / 2, -size * 0.3, size, size * 0.58);
          ctx.restore();
        }
      });

      const scale = minSide * 0.0024;
      const ground = height * 0.925;
      const secondShown = reveal(crowd, 0.75, 1);
      if (secondShown > 0.01) {
        const size = scale * 0.62;
        const span = width / size;
        second.pose(other.travelled / cycleLength(PROWL), PROWL, time);
        second.draw(
          ctx,
          other.x(span) * size,
          height * 0.815,
          size,
          secondShown * 0.6 * alpha,
          other.direction
        );
      }

      const run = clamp01((entrance - RUN_DELAY) / RUN_SECONDS);
      if (run < 1) {
        if (run > 0) {
          const size = scale * 1.25;
          const reach = width / size + TIGER_SPAN * 1.4;
          const travelled = run * reach;
          // Whole body lengths for each bound; a true stride is too fast to see.
          tiger.pose(run * RUN_SECONDS * 2.5, GALLOP, time * 2);
          tiger.draw(
            ctx,
            (travelled - TIGER_SPAN * 0.65) * size,
            ground,
            size,
            alpha,
            1
          );
        }
      } else {
        const span = width / scale + 90;
        const { direction } = main;
        const x = main.x(span) - 45;
        const cubShown = reveal(crowd, 0.4, 0.66);
        if (cubShown > 0.01) {
          const cubSize = scale * 0.5;
          cub.pose(
            (main.travelled * 2) / cycleLength(PROWL) + 0.3,
            PROWL,
            time * 1.6
          );
          cub.draw(
            ctx,
            (x - direction * 185) * scale,
            ground + scale * 5,
            cubSize,
            cubShown * alpha,
            direction
          );
        }
        tiger.pose(main.travelled / cycleLength(PROWL), PROWL, time);
        tiger.draw(ctx, x * scale, ground, scale, solid(alpha), direction);
      }

      ctx.lineCap = 'round';
      ctx.strokeStyle = '#0c3a26';
      setAlpha(ctx, 0.9 * alpha);
      ctx.lineWidth = minSide * 0.007;
      ctx.beginPath();
      for (const vine of vines) {
        const swing = Math.sin(time * 0.7 + vine.phase) * minSide * 0.03;
        ctx.moveTo(vine.x * width, -4);
        ctx.quadraticCurveTo(
          vine.x * width - swing * 0.2,
          vine.length * height * 0.6,
          vine.x * width + swing,
          vine.length * height
        );
      }
      ctx.stroke();
      ctx.fillStyle = '#17593a';
      for (const vine of vines) {
        const swing = Math.sin(time * 0.7 + vine.phase) * minSide * 0.03;
        for (let i = 1; i <= 5; i++) {
          const t = i / 5;
          ctx.save();
          ctx.translate(
            vine.x * width + swing * (t * t - 0.4 * t * (1 - t)),
            vine.length * height * (1.2 * t * (1 - t) + t * t)
          );
          ctx.rotate((i % 2 ? 0.6 : 2.5) + 0.1 * Math.sin(time * 1.6 + i));
          traceBlade(ctx, minSide * 0.06, minSide * 0.013, minSide * 0.008);
          ctx.fill();
          ctx.restore();
        }
      }

      LEAVES.forEach((leaf, i) => {
        setAlpha(ctx, (leaf.kind > 1 ? 0.75 : 1.1) * alpha);
        drawLeaf(ctx, leaf, i, width, height, minSide, time);
      });
      setAlpha(ctx, solid(alpha));
      FLOOR_LEAVES.forEach((leaf, i) =>
        drawLeaf(ctx, leaf, i + 20, width, height, minSide, time)
      );

      const dropWidth = Math.max(minSide * 0.0022, 0.8);
      setAlpha(ctx, (0.17 + 0.05 * crowd) * alpha);
      // All the drops fall at the same angle, so turn the canvas only once.
      const cos = 0.12 / Math.hypot(0.12, 1);
      const sin = cos / 0.12;
      ctx.save();
      ctx.rotate(Math.atan2(sin, cos));
      const count = 55 + 35 * crowd;
      for (let i = 0; i < count; i++) {
        const { x, y, pace } = drops[i % drops.length]!;
        const fall = fract(y + time * pace * 0.85);
        const length = minSide * 0.035 * pace;
        const left = fract(x + fall * 0.06) * width;
        const top = fall * (height + length) - length;
        drawLine(
          ctx,
          dropLine,
          left * cos + top * sin,
          top * cos - left * sin,
          length / sin,
          dropWidth
        );
      }
      ctx.restore();

      ctx.globalCompositeOperation = 'lighter';
      for (const { x, y, phase, pace, from } of flies) {
        const shown = from === 0 ? 1 : reveal(crowd, from - 0.1, from);
        if (shown < 0.01) continue;
        const blink = Math.max(Math.sin(time * pace * 3 + phase), 0);
        setAlpha(ctx, 0.6 * blink * shown * alpha);
        drawCentred(
          ctx,
          spark,
          (x + 0.05 * Math.sin(time * pace + phase)) * width,
          (y + 0.025 * Math.cos(time * pace * 1.4 + phase)) * height,
          minSide * 0.028
        );
      }
    },
  };
};
