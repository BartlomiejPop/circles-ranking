import {
  cacheGradient,
  createGlow,
  drawCentred,
  fillRays,
  RayPicture,
  setAlpha,
  type Ray,
  type Sprite,
} from '../canvas';
import { clamp, fill, fract, random, TAU } from '../math';
import { withAlpha } from '../palette';
import type { SceneFactory } from '../types';
import {
  addBlob,
  addFurryBlob,
  addLegs,
  addLimb,
  arrive,
  bake,
  inSpace,
  Puppet,
  solid,
  type Build,
  type Coat,
  type Part,
  type Point,
} from './lateShared';

const HORIZON = 0.63;
const SUN_X = 0.4;
/** The largest turn of the rays, in radians. */
const RAY_TURN = 0.16;
const SUN_SLICES = 16;
const BLADES = 15;

const COAT: Coat = {
  rim: '#ffb060',
  light: [2.2, -2],
  shade: '#1c0806',
  shadeStrength: 0.75,
  furStrength: 0.25,
};

const FUR = '#8a4a22';
const FUR_FAR = '#4a2212';
const FACE = '#a86230';
const MANE = ['#3d170b', '#5a2410', '#7a3414'] as const;

const LION: Build = {
  shoulder: [42, -66],
  hip: [-50, -68],
  front: [32, 21, 14, 13],
  hind: [44, 30, 13, 12],
  foot: 16,
  stride: 20,
  lift: 11,
};
const LION_TORSO: readonly Point[] = [
  [-74, -76],
  [-64, -94],
  [-38, -99],
  [-6, -95],
  [26, -101],
  [54, -100],
  [70, -82],
  [64, -56],
  [42, -42],
  [8, -42],
  [-26, -50],
  [-54, -46],
  [-72, -58],
];
const LION_HEAD: readonly Point[] = [
  [-16, -10],
  [-6, -21],
  [8, -21],
  [18, -13],
  [33, -8],
  [39, -3],
  [37, 4],
  [35, 9],
  [33, 16],
  [20, 20],
  [4, 21],
  [-12, 12],
];
const LIONESS: Build = {
  ...LION,
  front: [24, 17, 11, 10],
  hind: [38, 25, 11, 10],
  foot: 13,
};
const LIONESS_TORSO: readonly Point[] = [
  [-72, -74],
  [-62, -90],
  [-36, -93],
  [-6, -88],
  [26, -94],
  [50, -92],
  [62, -76],
  [56, -54],
  [38, -45],
  [8, -46],
  [-26, -54],
  [-54, -48],
  [-70, -58],
];

interface Cat {
  head: Point;
  headAngle: number;
  headScale: number;
  phase: number;
  pace: number;
  time: number;
}

function addTail(
  ctx: CanvasRenderingContext2D,
  time: number,
  tuftOnly: boolean
): void {
  const sway = Math.sin(time * 1.3);
  const curl = Math.sin(time * 1.3 - 0.9);
  const joints: Point[] = [
    [-66, -84],
    [-88, -74],
    [-100 - sway * 3, -52],
    [-104 - sway * 7, -30],
    [-114 - curl * 10, -18 - curl * 5],
  ];
  if (!tuftOnly) {
    addLimb(ctx, joints, [12, 8, 6, 5, 4]);
    return;
  }
  const [x, y] = joints[4] as Point;
  addBlob(ctx, [
    [x + 9, y - 5],
    [x + 2, y - 8],
    [x - 10 - curl * 2, y - 5],
    [x - 21 - curl * 4, y - 1 - curl * 4, 1],
    [x - 8, y + 6],
    [x + 5, y + 4],
  ]);
}

function addEar(ctx: CanvasRenderingContext2D, flick: number): void {
  addBlob(ctx, [
    [-10, -14],
    [-13 - flick, -27],
    [-5 - flick, -33],
    [4, -27],
    [5, -16],
  ]);
}

/** A cat without a mane: a lioness or a cub. */
function lionessParts(cat: Cat): Part[] {
  const { head, headAngle, headScale, phase, pace, time } = cat;
  const inHead = (ctx: CanvasRenderingContext2D, shape: () => void) =>
    inSpace(ctx, head, headAngle, headScale, shape);
  return [
    { color: MANE[0], shape: ctx => addTail(ctx, time, true) },
    { color: FUR, shape: ctx => addTail(ctx, time, false) },
    {
      color: FUR_FAR,
      shape: ctx => {
        ctx.save();
        ctx.translate(5, -2);
        addLegs(ctx, LIONESS, phase + 0.5, pace);
        ctx.restore();
      },
    },
    {
      color: FUR,
      shape: ctx => {
        addFurryBlob(ctx, LIONESS_TORSO, 2, -1.2, 0.3);
        addLimb(
          ctx,
          [
            [36, -74],
            [58, -84],
            [head[0] - 2, head[1] + 2],
          ],
          [44, 36, 28 * headScale]
        );
      },
    },
    { color: FUR, shape: ctx => addLegs(ctx, LIONESS, phase, pace) },
    {
      color: FACE,
      shape: ctx =>
        inHead(ctx, () => {
          addBlob(ctx, LION_HEAD);
          addEar(ctx, Math.max(Math.sin(time * 2.1), 0) * 2);
        }),
    },
  ];
}

/** Locks of hair around the head, longer at the back and at the chest. */
function maneOutline(layer: number, time: number): Point[] {
  const locks = 13 - layer * 2;
  const size = [58, 47, 35][layer] ?? 35;
  const points: Point[] = [];
  for (let i = 0; i < locks; i++) {
    const part = i / (locks - 1);
    // From the brow, over the back of the neck, to the chest.
    const angle = -1.5 - part * 3.25;
    const low = Math.max(Math.sin(angle), 0);
    const flow =
      0.55 * Math.sin(time * 1.2 - part * 2.6) +
      0.45 * Math.sin(time * 2.4 - part * 6 + layer);
    const base = size * (0.86 + low * 0.24);
    const long = base * (1.13 + 0.05 * ((i * 2 + layer) % 3));
    const at = (turn: number, reach: number): Point => [
      Math.cos(angle + turn) * reach,
      Math.sin(angle + turn) * reach,
    ];
    const [tipX, tipY] = at(-0.24, long);
    points.push(at(0.1, base * 0.9), at(-0.06, base * 1.05), [
      tipX - 3 - flow * 5,
      tipY + 4 - flow * 2,
      1,
    ]);
  }
  // The chest is round at the front, and the brow stays free.
  points.push(
    [size * 0.36, size * 0.98],
    [size * 0.54, size * 0.68],
    [size * 0.4, size * 0.25],
    [size * 0.24, -size * 0.35]
  );
  return points;
}

function lionParts(cat: Cat): Part[] {
  const { head, headAngle, headScale, time } = cat;
  const inHead = (
    ctx: CanvasRenderingContext2D,
    turn: number,
    shape: () => void
  ) => inSpace(ctx, head, headAngle * turn, headScale, shape);
  const mane = (layer: number): Part => ({
    color: MANE[layer] ?? MANE[0],
    shape: ctx =>
      inHead(ctx, 0.5 + layer * 0.25, () => {
        ctx.translate(-8 - layer * 5, 6 - layer * 4);
        addBlob(ctx, maneOutline(layer, time));
      }),
  });
  return [
    { color: MANE[0], shape: ctx => addTail(ctx, time, true) },
    { color: FUR, shape: ctx => addTail(ctx, time, false) },
    {
      color: FUR_FAR,
      shape: ctx => {
        ctx.save();
        ctx.translate(7, -2);
        addLegs(ctx, LION, 0.5, 0);
        ctx.restore();
      },
    },
    {
      color: FUR,
      shape: ctx => addFurryBlob(ctx, LION_TORSO, 2.2, -1.2, 0.3),
    },
    { color: FUR, shape: ctx => addLegs(ctx, LION, 0, 0) },
    mane(0),
    mane(1),
    {
      color: FACE,
      shape: ctx => inHead(ctx, 1, () => addBlob(ctx, LION_HEAD)),
    },
    mane(2),
    {
      color: FACE,
      shape: ctx =>
        inHead(ctx, 1, () =>
          addEar(ctx, Math.max(Math.sin(time * 1.7), 0) * 2)
        ),
    },
  ];
}

function paintFace(ctx: CanvasRenderingContext2D, cat: Cat): void {
  inSpace(ctx, cat.head, cat.headAngle, cat.headScale, () => {
    ctx.fillStyle = '#1d0a06';
    ctx.beginPath();
    addBlob(ctx, [
      [31, -8],
      [39, -5],
      [39, 0],
      [34, -1],
    ]);
    addBlob(ctx, [
      [13, -9],
      [20, -7],
      [18, -5],
      [13, -6],
    ]);
    ctx.fill();
    ctx.strokeStyle = '#3a160b';
    ctx.lineWidth = 1.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(37, 2);
    ctx.quadraticCurveTo(31, 9, 23, 8);
    ctx.moveTo(-6, -18);
    ctx.quadraticCurveTo(-7, -26, -2, -27);
    ctx.stroke();
  });
}

function paintAcacia(ctx: CanvasRenderingContext2D, color: string): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  addLimb(
    ctx,
    [
      [100, 200],
      [98, 160],
      [104, 122],
      [92, 90],
    ],
    [15, 9, 8, 5]
  );
  addLimb(
    ctx,
    [
      [102, 132],
      [124, 104],
      [150, 76],
    ],
    [7, 5, 3]
  );
  addLimb(
    ctx,
    [
      [102, 128],
      [76, 98],
      [48, 78],
    ],
    [7, 5, 3]
  );
  addLimb(
    ctx,
    [
      [98, 100],
      [108, 80],
      [112, 52],
    ],
    [5, 4, 2]
  );
  ctx.fill();
  ctx.beginPath();
  // Flat layers of leaves: this makes the tree an acacia.
  for (const [x, y, half, tall] of [
    [52, 74, 46, 13],
    [146, 72, 48, 13],
    [100, 52, 66, 17],
    [92, 84, 30, 7],
  ] as const) {
    const top: Point[] = [];
    for (let i = 0; i <= 14; i++) {
      const across = (i / 14) * 2 - 1;
      const bump = 0.78 + 0.22 * Math.sin(i * 2.4 + x);
      top.push([
        x + across * half,
        y - Math.sqrt(Math.max(1 - across * across, 0)) * tall * bump,
      ]);
    }
    addBlob(ctx, [...top, [x + half * 0.5, y + 4], [x - half * 0.5, y + 4]]);
  }
  ctx.fill();
}

function createGrass(root: string, tip: string): Sprite {
  return bake(96, 128, ctx => {
    const gradient = ctx.createLinearGradient(0, 128, 0, 10);
    // No hard edge where the row meets the ground.
    gradient.addColorStop(0, withAlpha(root, 0));
    gradient.addColorStop(0.25, root);
    gradient.addColorStop(0.55, root);
    gradient.addColorStop(1, tip);
    ctx.fillStyle = gradient;
    ctx.beginPath();
    for (let i = 0; i < BLADES; i++) {
      const x = 14 + (i / BLADES) * 68 + random(-3, 3);
      const height = random(45, 116);
      const lean = random(-14, 14);
      const wide = random(1.6, 3.2);
      ctx.moveTo(x - wide, 128);
      ctx.quadraticCurveTo(
        x - wide,
        128 - height * 0.6,
        x + lean,
        128 - height
      );
      ctx.quadraticCurveTo(x + wide * 1.5, 128 - height * 0.5, x + wide, 128);
      if (i % 4 === 0) {
        // A seed head.
        addLimb(
          ctx,
          [
            [x + lean * 0.8, 134 - height],
            [x + lean, 126 - height],
            [x + lean * 1.3, 114 - height],
          ],
          [1, 5, 1]
        );
      }
    }
    ctx.fill();
  });
}

function paintLand(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  minSide: number
): void {
  const horizon = height * HORIZON;
  // Long clouds, lit from below.
  for (const [x, y, half, tall, alpha] of [
    [0.2, 0.5, 0.42, 0.006, 0.4],
    [0.72, 0.545, 0.4, 0.007, 0.45],
    [0.38, 0.575, 0.34, 0.005, 0.5],
    [0.85, 0.44, 0.3, 0.005, 0.25],
    [0.1, 0.41, 0.26, 0.004, 0.2],
  ] as const) {
    ctx.fillStyle = withAlpha('#d9572e', alpha * 0.6);
    ctx.beginPath();
    addLimb(
      ctx,
      [
        [(x - half) * width, y * height],
        [(x - half * 0.4) * width, (y - 0.004) * height],
        [(x + half * 0.3) * width, (y + 0.003) * height],
        [(x + half) * width, y * height],
      ],
      [0, tall * 2 * height, tall * 2.6 * height, 0]
    );
    ctx.fill();
  }
  const hill = (base: number, bump: number, color: string, seed: number) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, height);
    for (let i = 0; i <= 48; i++) {
      const across = i / 48;
      const top =
        base -
        bump * (0.5 + 0.5 * Math.sin(across * 7 + seed)) -
        bump * 0.3 * Math.sin(across * 17 + seed * 2);
      ctx.lineTo(across * width, top);
    }
    ctx.lineTo(width, height);
    ctx.fill();
  };
  hill(horizon + 2, minSide * 0.05, '#7a3018', 2.2);
  const ground = ctx.createLinearGradient(0, horizon, 0, height);
  ground.addColorStop(0, '#6d2c12');
  ground.addColorStop(0.35, '#45190c');
  ground.addColorStop(1, '#1b0907');
  ctx.fillStyle = ground;
  ctx.fillRect(0, horizon, width, height - horizon);
  for (const [x, y, size, color] of [
    [0.56, 0.645, 0.13, '#5a2210'],
    [0.93, 0.65, 0.17, '#54200f'],
    [0.05, 0.66, 0.2, '#4a1a0d'],
  ] as const) {
    ctx.save();
    ctx.translate(x * width, y * height);
    ctx.scale((size * minSide) / 200, (size * minSide) / 200);
    ctx.translate(-100, -200);
    paintAcacia(ctx, color);
    ctx.restore();
  }
}

const ROCK_WIDTH = 330;
const ROCK_HEIGHT = 190;

/** A ledge that points to the left. The lion stands at x 170, y 30. */
function paintRock(ctx: CanvasRenderingContext2D): void {
  const outline: Point[] = [
    [18, 44, 1],
    [44, 32],
    [92, 30],
    [160, 29],
    [250, 27],
    [300, 34],
    [330, 46, 1],
    [330, 190, 1],
    [70, 190, 1],
    [96, 130],
    [84, 92],
    [50, 66],
  ];
  const stone = ctx.createLinearGradient(0, 24, 40, 190);
  stone.addColorStop(0, '#6b3018');
  stone.addColorStop(0.25, '#42190f');
  stone.addColorStop(1, '#180806');
  const edge = ctx.createLinearGradient(0, 40, 0, 90);
  edge.addColorStop(0, '#e08a45');
  edge.addColorStop(1, '#42190f');
  ctx.fillStyle = edge;
  ctx.beginPath();
  addBlob(ctx, outline);
  ctx.fill();
  ctx.globalCompositeOperation = 'source-atop';
  ctx.translate(1.5, 2);
  ctx.fillStyle = stone;
  ctx.beginPath();
  addBlob(ctx, outline);
  ctx.fill();
  ctx.strokeStyle = '#140605';
  ctx.lineCap = 'round';
  for (const [x, y, dx, dy] of [
    [90, 48, 60, 8],
    [130, 74, 34, 40],
    [190, 44, -14, 46],
    [230, 70, 60, 14],
    [250, 100, -20, 60],
    [110, 110, 50, 20],
    [290, 54, 14, 50],
  ] as const) {
    ctx.lineWidth = 2;
    setAlpha(ctx, 0.5);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + dx * 0.4, y + dy * 0.8, x + dx, y + dy);
    ctx.stroke();
  }
}

const CAT_BOX = { left: -145, top: -185, right: 125, bottom: 6 };

/** Stage 6: a lion on its rock, and the last sun over the savanna. */
export const createSunLion: SceneFactory = palette => {
  const lion = new Puppet(CAT_BOX, COAT);
  const pride = [
    { puppet: new Puppet(CAT_BOX, COAT), full: 1 / 3, size: 1, lag: 0 },
    { puppet: new Puppet(CAT_BOX, COAT), full: 2 / 3, size: 0.46, lag: 175 },
    { puppet: new Puppet(CAT_BOX, COAT), full: 2 / 3, size: 0.42, lag: 262 },
    { puppet: new Puppet(CAT_BOX, COAT), full: 1, size: 0.48, lag: 350 },
  ];
  const glow = createGlow(palette.accentAlt, 256);
  const mote = createGlow(palette.accent, 32);
  const tree = bake(400, 400, ctx => {
    ctx.scale(2, 2);
    paintAcacia(ctx, '#240c08');
  });
  const rock = bake(ROCK_WIDTH * 2, ROCK_HEIGHT * 2, ctx => {
    ctx.scale(2, 2);
    paintRock(ctx);
  });
  const farGrass = createGrass('#35130a', '#a4501f');
  const nearGrass = createGrass('#120605', '#5e2a12');
  const sun = bake(200, 200, ctx => {
    const gradient = ctx.createLinearGradient(0, 0, 0, 110);
    gradient.addColorStop(0, '#f09a48');
    gradient.addColorStop(1, '#d14a26');
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(100, 100, 98, 0, TAU);
    ctx.fill();
  });
  const rays: Ray[] = fill(9, i => ({
    angle: -Math.PI + 0.25 + i * 0.33 + random(-0.08, 0.08),
    spread: random(0.03, 0.09),
  }));
  const rayLight = cacheGradient((ctx, width, height) => {
    const x = SUN_X * width;
    const y = HORIZON * height;
    const reach = Math.max(width, height) * 0.8;
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, reach);
    gradient.addColorStop(0, withAlpha(palette.accent, 0.9));
    gradient.addColorStop(0.5, withAlpha(palette.accentAlt, 0.35));
    gradient.addColorStop(1, withAlpha(palette.accentAlt, 0));
    return gradient;
  });
  const dust = fill(44, i => ({
    x: Math.random(),
    y: random(0.55, 1),
    size: random(0.006, 0.016),
    pace: random(0.008, 0.025),
    phase: random(0, TAU),
    full: i < 14 ? 0 : ((i % 3) + 1) / 3,
  }));
  const birds = fill(9, i => ({
    x: (i % 2 === 0 ? 1 : -1) * Math.ceil(i / 2) * 0.05,
    y: Math.ceil(i / 2) * 0.028 + random(-0.006, 0.006),
    size: random(0.026, 0.036),
    phase: random(0, TAU),
    full: i < 3 ? 0 : i < 6 ? 2 / 3 : 1,
  }));
  const rayPicture = new RayPicture();
  let land: Sprite | null = null;

  return {
    resize(width, height) {
      const minSide = Math.min(width, height);
      lion.resize(minSide * 0.0022);
      for (const { puppet, size } of pride) {
        puppet.resize(minSide * 0.00155 * size);
      }
      rayPicture.resize(width, height, RAY_TURN, ctx => {
        const y = HORIZON * height + minSide * 0.04;
        ctx.fillStyle = rayLight(ctx, width, height);
        fillRays(ctx, rays, SUN_X * width, y, Math.max(width, height), 0);
      });
      land =
        width > 0 && height > 0
          ? bake(width, height, ctx => paintLand(ctx, width, height, minSide))
          : null;
    },
    update() {},
    draw(ctx, { width, height, minSide, time, energy, crowd, alpha }) {
      const horizon = HORIZON * height;
      const sunX = SUN_X * width;
      const body = solid(alpha);

      ctx.globalCompositeOperation = 'lighter';
      setAlpha(ctx, (0.34 + 0.08 * energy) * alpha);
      drawCentred(ctx, glow, sunX, horizon, minSide * 2.6, height * 0.75);
      for (let i = 0; i < 2; i++) {
        setAlpha(ctx, (0.1 + 0.03 * Math.sin(time * 0.6 + i * 2)) * alpha);
        const turn = Math.sin(time * 0.11 + i * 2.4) * RAY_TURN;
        rayPicture.draw(ctx, sunX, horizon + minSide * 0.04, turn);
      }

      ctx.globalCompositeOperation = 'source-over';
      const radius = minSide * 0.19;
      const sunTop = Math.round(horizon - radius * 0.86);
      // Whole pixels, so that no line shows between two slices.
      const slice = Math.ceil((radius * 0.95) / SUN_SLICES);
      setAlpha(ctx, 0.62 * alpha);
      for (let i = 0; i < SUN_SLICES; i++) {
        // Hot air bends the light most near the ground.
        const heat = (i / SUN_SLICES) ** 2 * minSide * 0.011;
        const bend = Math.sin(time * 3.4 - i * 1.15) * heat;
        const from = (i * slice * 100) / radius;
        ctx.drawImage(
          sun,
          0,
          (from / 200) * sun.height,
          sun.width,
          ((slice * 100) / radius / 200) * sun.height,
          sunX - radius + bend,
          sunTop + i * slice,
          radius * 2,
          slice
        );
      }
      if (land) {
        setAlpha(ctx, body);
        ctx.drawImage(land, 0, 0, width, height);
      }

      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 4; i++) {
        const drift = Math.sin(time * 0.5 + i * 1.8);
        setAlpha(ctx, (0.13 + 0.05 * drift) * alpha);
        drawCentred(
          ctx,
          glow,
          (0.15 + i * 0.25 + drift * 0.04) * width,
          horizon + minSide * (0.01 + i * 0.012),
          width * 0.7,
          minSide * (0.05 + 0.015 * Math.sin(time * 1.9 + i))
        );
      }
      ctx.globalCompositeOperation = 'source-over';

      // The birds cross the sky in a loose V.
      const flockX = (fract(time * 0.018 + 0.42) * 1.5 - 0.25) * width;
      const flockY = height * (0.2 + 0.02 * Math.sin(time * 0.4));
      ctx.fillStyle = '#160605';
      for (const { x, y, size, phase, full } of birds) {
        const here = full === 0 ? 1 : arrive(crowd, full);
        if (here <= 0) continue;
        const wing = size * minSide;
        const flap = Math.sin(time * 5 + phase) * 0.6;
        const cx = flockX - y * minSide * 3;
        const cy = flockY + x * minSide * 1.1 + flap * wing * 0.12;
        setAlpha(ctx, 0.75 * here * body);
        ctx.beginPath();
        addBlob(ctx, [
          [cx + wing * 0.5, cy, 1],
          [cx, cy - wing * 0.09],
          [cx - wing * 0.55, cy + wing * 0.06, 1],
          [cx, cy + wing * 0.1],
        ]);
        for (const [reach, high] of [
          [-0.3, 0.8],
          [0.1, 0.65],
        ] as const) {
          const tipY = cy - (flap + 0.25) * wing * high * 1.2;
          addBlob(ctx, [
            [cx + wing * 0.2, cy, 1],
            [cx + wing * (reach + 0.22), (cy + tipY) / 2 - wing * 0.08],
            [cx + wing * (reach - 0.15), tipY, 1],
            [cx - wing * 0.12, cy, 1],
          ]);
        }
        ctx.fill();
      }

      const treeSize = minSide * 0.52;
      ctx.save();
      ctx.translate(width * 0.05, height * 0.79);
      ctx.transform(1, 0, Math.sin(time * 0.8) * 0.012, 1, 0, 0);
      setAlpha(ctx, body);
      ctx.drawImage(tree, -treeSize / 2, -treeSize, treeSize, treeSize);
      ctx.restore();

      const grassRow = (
        sprite: Sprite,
        y: number,
        tall: number,
        shift: number
      ) => {
        const step = tall * 0.5;
        const count = clamp(Math.ceil(width / step) + 1, 2, 40);
        setAlpha(ctx, body);
        for (let i = 0; i < count; i++) {
          const x = (i + shift) * step - step * 0.5;
          const wave =
            0.13 * Math.sin(time * 1.5 - (x / minSide) * 5 + shift * 4) +
            0.05 * Math.sin(time * 3.1 + i * 1.7);
          const high = tall * (0.8 + 0.3 * fract(i * 0.61 + shift));
          ctx.save();
          ctx.transform(1, 0, -wave, 1, x, y);
          ctx.drawImage(sprite, -tall * 0.375, -high, tall * 0.75, high);
          ctx.restore();
        }
      };

      const unit = minSide * 0.00155;
      const margin = unit * 150;
      const lap = width + margin * 2;
      for (const { puppet, full, size, lag } of pride) {
        const here = arrive(crowd, full);
        if (here <= 0) continue;
        // Each one comes back by itself, so that the land is never empty.
        const x = fract(time * 0.022 + 0.6 - (lag * unit) / lap) * lap - margin;
        // Small legs must make more steps.
        const phase = ((x / unit) * 0.0125) / size;
        const bob = Math.sin(phase * TAU * 2) * 1.2;
        const cat: Cat = {
          head: [size < 1 ? 74 : 82, (size < 1 ? -104 : -100) + bob],
          headAngle: 0.12 + 0.07 * Math.sin(time * 0.7 + lag),
          headScale: size < 1 ? 1.45 : 1,
          phase,
          pace: 1,
          time: time + lag,
        };
        puppet.paint(lionessParts(cat), face => paintFace(face, cat));
        puppet.draw(ctx, x, height * 0.775, here * body);
      }
      grassRow(farGrass, height * 0.8, minSide * 0.095, 0.2);

      const rockUnit = minSide * 0.0018;
      const rockLeft = width - ROCK_WIDTH * rockUnit * 0.93;
      const rockTop = height * 0.848 - 30 * rockUnit;
      setAlpha(ctx, body);
      ctx.drawImage(
        rock,
        rockLeft,
        rockTop,
        ROCK_WIDTH * rockUnit,
        ROCK_HEIGHT * rockUnit
      );
      // It looks over the land, then lifts its head into the wind.
      const lifted = 0.5 + 0.5 * Math.sin(time * 0.55);
      const breath = Math.sin(time * 1.6);
      const king: Cat = {
        head: [80 - lifted * 3, -112 - lifted * 9 + breath * 0.8],
        headAngle: 0.14 - lifted * 0.42,
        headScale: 1.08,
        phase: 0,
        pace: 0,
        time,
      };
      lion.paint(lionParts(king), face => paintFace(face, king));
      lion.draw(ctx, rockLeft + 178 * rockUnit, height * 0.851, body, -1);

      grassRow(nearGrass, height * 0.955, minSide * 0.2, 0.6);
      grassRow(nearGrass, height * 1.01, minSide * 0.24, 0.1);

      ctx.globalCompositeOperation = 'lighter';
      for (const { x, y, size, pace, phase, full } of dust) {
        const here = full === 0 ? 1 : arrive(crowd, full);
        if (here <= 0) continue;
        const blink = 0.5 + 0.5 * Math.sin(time * 1.4 + phase);
        setAlpha(ctx, (0.15 + 0.5 * blink) * here * alpha);
        drawCentred(
          ctx,
          mote,
          fract(x + time * pace) * width,
          (y + 0.02 * Math.sin(time * 0.7 + phase)) * height,
          size * minSide
        );
      }
    },
  };
};
