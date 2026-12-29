import {
  createGlow,
  createTwinkle,
  drawCentred,
  paintSprite,
  setAlpha,
  type Sprite,
} from '../canvas';
import { clamp01, fill, fract, lerp, random, smoothstep, TAU } from '../math';
import { withAlpha } from '../palette';
import type { SceneFactory } from '../types';
import {
  arrival,
  blob,
  createLayer,
  Flipbook,
  hash,
  mixPoint,
  solid,
  tube,
  verticalGradient,
  type Point,
} from './earlyShared';

interface Hill {
  /** Mean height of the top, as a part of the canvas height. */
  y: number;
  swell: number;
  waves: number;
  phase: number;
  top: string;
  foot: string;
}

const HILLS: readonly Hill[] = [
  {
    y: 0.62,
    swell: 0.022,
    waves: 6,
    phase: 0.6,
    top: '#1d4a50',
    foot: '#173f42',
  },
  {
    y: 0.71,
    swell: 0.026,
    waves: 4.6,
    phase: 3.4,
    top: '#1f5348',
    foot: '#16403a',
  },
  {
    y: 0.81,
    swell: 0.022,
    waves: 3.9,
    phase: 5.3,
    top: '#1c4f3a',
    foot: '#103428',
  },
  {
    y: 0.925,
    swell: 0.014,
    waves: 5,
    phase: 1.2,
    top: '#123c2a',
    foot: '#08221a',
  },
];

function hillTop({ y, swell, waves, phase }: Hill, across: number): number {
  return (
    y +
    swell * Math.sin(across * waves + phase) +
    swell * 0.35 * Math.sin(across * waves * 2.3 + phase * 2)
  );
}

interface Pose {
  hip: Point;
  chest: Point;
  head: Point;
  heel: Point;
  toe: Point;
  paw: Point;
  /** Angle of the ears: 0 is straight up, more is towards the back. */
  ears: number;
}

const SIT: Pose = {
  hip: [-9, -13],
  chest: [7, -14],
  head: [14, -26],
  heel: [-11, -2],
  toe: [5, -1.5],
  paw: [12, -1.5],
  ears: 0.3,
};
const PUSH: Pose = {
  hip: [-9, -19],
  chest: [13, -24],
  head: [23, -32],
  heel: [-20, -7],
  toe: [-22, 0],
  paw: [21, -13],
  ears: 0.95,
};
const FLY: Pose = {
  hip: [-13, -18],
  chest: [13, -20],
  head: [24, -27],
  heel: [-28, -13],
  toe: [-37, -9],
  paw: [27, -11],
  ears: 1.3,
};
const LAND: Pose = {
  hip: [-10, -23],
  chest: [11, -15],
  head: [21, -22],
  heel: [-10, -9],
  toe: [2, -5],
  paw: [18, -1],
  ears: 0.55,
};
const HOP: readonly (readonly [at: number, pose: Pose])[] = [
  [0, SIT],
  [0.2, PUSH],
  [0.45, FLY],
  [0.75, LAND],
  [1, SIT],
];

function hopPose(phase: number): Pose {
  let i = 0;
  while (i < HOP.length - 2 && phase >= HOP[i + 1]![0]) i++;
  const [start, a] = HOP[i]!;
  const [end, b] = HOP[i + 1]!;
  const t = smoothstep((phase - start) / (end - start));
  return {
    hip: mixPoint(a.hip, b.hip, t),
    chest: mixPoint(a.chest, b.chest, t),
    head: mixPoint(a.head, b.head, t),
    heel: mixPoint(a.heel, b.heel, t),
    toe: mixPoint(a.toe, b.toe, t),
    paw: mixPoint(a.paw, b.paw, t),
    ears: lerp(a.ears, b.ears, t),
  };
}

const FUR = '#948073';
const FUR_FAR = '#75675f';
const FUR_PALE = '#c4b5a8';

function paintRabbit(
  ctx: CanvasRenderingContext2D,
  pose: Pose,
  twitch: number
): void {
  const { hip, chest, head, heel, toe, paw, ears } = pose;
  const elbow: Point = [chest[0] - 1, (chest[1] + paw[1]) / 2 + 1];
  const leg = (dx: number, color: string, foot: string): void => {
    const move = ([x, y]: Point): Point => [x + dx, y];
    const thigh: Point = [
      (hip[0] + heel[0]) / 2 + 5,
      (hip[1] + heel[1]) / 2 + 1,
    ];
    tube(ctx, [hip, thigh, heel].map(move), [8, 7, 2.6], color);
    tube(ctx, [heel, toe].map(move), [2.6, 2.1], foot);
  };
  const ear = (turn: number, dx: number, color: string, inner: boolean) => {
    const base: Point = [head[0] - 3 + dx, head[1] - 5];
    const along = (length: number, bow: number): Point => [
      base[0] - Math.sin(turn) * length - Math.cos(turn) * bow,
      base[1] - Math.cos(turn) * length + Math.sin(turn) * bow,
    ];
    const spine = [base, along(9, -1), along(17, 0), along(23, 2)];
    tube(ctx, spine, [2.2, 3.6, 3.3, 0.8], color);
    if (inner) tube(ctx, spine, [0.6, 1.7, 1.5, 0.3], '#a8707c');
  };

  leg(4, FUR_FAR, FUR_FAR);
  tube(
    ctx,
    [chest, [elbow[0] + 4, elbow[1]], [paw[0] + 4, paw[1]]],
    [4.5, 2.8, 1.9],
    FUR_FAR
  );
  ear(ears - 0.28 - twitch * 0.3, 2.5, FUR_FAR, false);

  const tail: Point = [hip[0] - 13, hip[1] - 1];
  tube(
    ctx,
    [[tail[0] + 5, tail[1]], tail, [tail[0] - 3, tail[1] - 3]],
    [4, 5, 3.2],
    '#e6ddd6',
    1.6
  );
  const back: Point = [
    (hip[0] + chest[0]) / 2 - 1,
    Math.min(hip[1], chest[1]) - 1.5,
  ];
  const nape: Point = [
    lerp(chest[0], head[0], 0.55),
    lerp(chest[1], head[1], 0.5),
  ];
  tube(
    ctx,
    [[hip[0] - 4, hip[1] + 1], hip, back, chest],
    [9.5, 12, 11.5, 9],
    FUR,
    -1.1
  );
  tube(ctx, [back, chest, nape, head], [7, 8.6, 7, 5.5], FUR);
  tube(
    ctx,
    [
      [chest[0] + 4, chest[1] + 3],
      [nape[0] + 4, nape[1] + 3],
    ],
    [4, 3],
    FUR_PALE,
    -1
  );
  tube(ctx, [chest, elbow, paw], [5.5, 3.2, 2.1], FUR);
  // A darker edge in front of the thigh shows the round leg.
  tube(
    ctx,
    [
      [hip[0] + 1, hip[1] - 7],
      [hip[0] + 9, hip[1] - 3],
      [hip[0] + 10, hip[1] + 5],
    ],
    [0.4, 1.5, 0.8],
    FUR_FAR
  );
  leg(0, FUR, '#b3a193');

  const at = (x: number, y: number): Point => [head[0] + x, head[1] + y];
  blob(
    ctx,
    [
      at(-8, 0),
      at(-5.5, -6),
      at(0, -7.8),
      at(6, -5.2),
      at(10.5, -0.6),
      at(10.3, 3),
      at(5, 5.8),
      at(-3, 6),
    ],
    FUR
  );
  blob(ctx, [at(3, 3), at(8, 1), at(10.3, 2.6), at(6, 5.4)], FUR_PALE);
  blob(ctx, [at(9.6, -1), at(11, -0.4), at(10.4, 1)], '#8c5560');
  blob(
    ctx,
    [at(2.4, -2.6), at(3.8, -3.8), at(5.2, -2.6), at(3.8, -1.2)],
    '#1a1414'
  );
  ear(ears + twitch * 0.5, 0, FUR, true);
}

interface Rabbit {
  hill: number;
  size: number;
  pace: number;
  /** Where it starts, as a part of its way over the screen. */
  start: number;
  left: boolean;
  /** 0 is there from the beginning. */
  step: number;
}

const RABBITS: readonly Rabbit[] = [
  { hill: 3, size: 1, pace: 1, start: 0.62, left: false, step: 0 },
  { hill: 1, size: 0.62, pace: 1.08, start: 0.3, left: true, step: 0 },
  { hill: 2, size: 0.86, pace: 1.13, start: 0.25, left: true, step: 1 },
  { hill: 0, size: 0.42, pace: 0.95, start: 0.75, left: false, step: 1 },
  { hill: 1, size: 0.55, pace: 1.2, start: 0.8, left: false, step: 2 },
  { hill: 3, size: 0.6, pace: 1.25, start: 0.44, left: false, step: 2 },
  { hill: 1, size: 0.66, pace: 0.9, start: 0.55, left: true, step: 3 },
  { hill: 0, size: 0.4, pace: 1.1, start: 0.35, left: true, step: 3 },
];

const HOPS = 4;
const HOP_SECONDS = 0.62;
const REST_SECONDS = 1.9;
/** Length and height of a hop, in rabbit units. */
const HOP_LENGTH = 58;
const HOP_HEIGHT = 15;
const LAYER_TOP = 0.55;

/** One blade of grass in some winds, from left to right. */
const BLADE = { tall: 64, wide: 96, poses: 7, step: 0.1 } as const;

function createBlades(color: string): Sprite {
  const { tall, wide, poses, step } = BLADE;
  return paintSprite(wide * (poses * 2 + 1), tall, ctx => {
    ctx.fillStyle = color;
    const half = tall * 0.055;
    for (let pose = -poses; pose <= poses; pose++) {
      const x = (pose + poses + 0.5) * wide;
      const bend = pose * step * tall;
      ctx.beginPath();
      ctx.moveTo(x - half, tall);
      ctx.quadraticCurveTo(x + bend * 0.25 - half, tall * 0.4, x + bend, 0);
      ctx.quadraticCurveTo(x + bend * 0.25 + half, tall * 0.4, x + half, tall);
      ctx.fill();
    }
  });
}

/** `wind` is how far the tip goes to the side, in lengths of the blade. */
function drawBlade(
  ctx: CanvasRenderingContext2D,
  sheet: Sprite,
  x: number,
  foot: number,
  tall: number,
  wind: number
): void {
  const { poses, step, wide } = BLADE;
  const pose = Math.min(Math.max(Math.round(wind / step), -poses), poses);
  ctx.save();
  // The picture bends in steps, and the small rest is a slant.
  ctx.transform(1, 0, pose * step - wind, 1, x, foot);
  ctx.drawImage(
    sheet,
    (pose + poses) * wide,
    0,
    wide,
    BLADE.tall,
    -tall * 0.75,
    -tall,
    tall * 1.5,
    tall
  );
  ctx.restore();
}

/** Stage 0: rabbits and fireflies in a calm meadow at night. */
export const createBunnyMeadow: SceneFactory = ({ accent, accentAlt }) => {
  const firefly = createGlow('#e6ff9a', 64);
  const moonlight = createGlow('#9cc8e8', 256);
  const mist = createGlow('#7fc4b4', 128);
  const star = createTwinkle('#dcecff');
  const look = {
    box: [-46, -58, 44, 6],
    rim: '#d6ecff',
    rimAlpha: 0.75,
    shade: '#12312f',
  } as const;
  const hopping = new Flipbook({
    ...look,
    frames: 28,
    paint: (ctx, phase) =>
      paintRabbit(ctx, hopPose(phase), Math.sin(phase * TAU) * 0.25),
  });
  const resting = new Flipbook({
    ...look,
    frames: 40,
    paint(ctx, phase) {
      const flick = Math.sin(smoothstep((phase - 0.5) / 0.3) * TAU * 2);
      const nod = Math.sin(phase * TAU);
      const pose = {
        ...SIT,
        head: [SIT.head[0], SIT.head[1] - nod * 0.8] as Point,
      };
      paintRabbit(ctx, pose, flick * 0.55);
    },
  });

  const stars = fill(26, () => ({
    x: Math.random(),
    y: random(0.01, 0.46),
    size: random(4, 10),
    phase: random(0, TAU),
  }));
  const flies = fill(34, index => ({
    x: Math.random(),
    y: index % 4 === 0 ? random(0.15, 0.6) : random(0.6, 0.97),
    size: random(0.03, 0.055),
    phase: random(0, TAU),
    pace: random(0.25, 0.5),
    step: index < 12 ? 0 : 1 + (index % 3),
  }));
  let layers: Sprite[] = [];
  const grass = [createBlades('#15452f'), createBlades('#071d16')];
  let blades: { x: number; tall: number; lean: number; row: number }[] = [];

  function paintHill(
    ctx: CanvasRenderingContext2D,
    index: number,
    width: number,
    height: number
  ): void {
    const hill = HILLS[index]!;
    const minSide = Math.min(width, height);
    const topAt = (x: number): number =>
      (hillTop(hill, x / width) - LAYER_TOP) * height;
    ctx.fillStyle = verticalGradient(
      ctx,
      (hill.y - hill.swell - LAYER_TOP) * height,
      (hill.y + 0.16 - LAYER_TOP) * height,
      hill.top,
      hill.foot
    );
    ctx.beginPath();
    ctx.moveTo(0, height);
    for (let x = 0; x <= width + 4; x += 4) ctx.lineTo(x, topAt(x));
    ctx.lineTo(width, height);
    ctx.fill();
    // Short grass along the edge, so that the hill looks soft.
    const grass = minSide * (0.006 + index * 0.0035);
    ctx.beginPath();
    for (let x = 0, i = 0; x < width; x += grass * 0.55, i++) {
      const y = topAt(x);
      const tall = grass * (0.6 + hash(i + index * 90));
      ctx.moveTo(x - grass * 0.3, y + 2);
      ctx.lineTo(x + (hash(i * 3) - 0.5) * grass, y - tall);
      ctx.lineTo(x + grass * 0.3, y + 2);
    }
    ctx.fill();
    ctx.strokeStyle = withAlpha('#a8e0d8', 0.2);
    ctx.lineWidth = Math.max(minSide * 0.003, 1);
    ctx.beginPath();
    for (let x = 0; x <= width + 4; x += 4) ctx.lineTo(x, topAt(x) + 1);
    ctx.stroke();
    if (index === 0) return;
    // Meadow flowers, too small and dim to look like something to tap.
    const flowers = Math.round((width / minSide) * 16);
    for (let i = 0; i < flowers; i++) {
      const x = hash(i * 5 + index) * width;
      const y = topAt(x) + (0.012 + hash(i * 7 + index) * 0.07) * height;
      const size = minSide * (0.002 + index * 0.0011);
      ctx.fillStyle = withAlpha(i % 3 ? accentAlt : accent, 0.38);
      for (let petal = 0; petal < 4; petal++) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate((petal * TAU) / 4 + i);
        ctx.fillRect(size * 0.2, -size * 0.4, size * 1.2, size * 0.8);
        ctx.restore();
      }
    }
  }

  return {
    resize(width, height) {
      const minSide = Math.min(width, height);
      layers = HILLS.map((_, index) =>
        createLayer(width, height * (1 - LAYER_TOP), ctx =>
          paintHill(ctx, index, width, height)
        )
      );
      hopping.resize(minSide * 0.0043);
      resting.resize(minSide * 0.0043);
      const count = Math.min(Math.round((width / minSide) * 90), 220);
      blades = fill(count, index => ({
        x: (index + Math.random()) / count,
        tall: random(0.035, 0.085) * minSide,
        lean: random(-0.3, 0.3),
        row: index % 3 === 0 ? 0 : 1,
      }));
    },
    update() {},
    draw(ctx, { width, height, minSide, time, energy, crowd, alpha }) {
      ctx.globalCompositeOperation = 'lighter';
      setAlpha(ctx, 0.3 * alpha);
      drawCentred(ctx, moonlight, width * 0.84, height * 0.05, minSide * 1.5);
      for (const { x, y, size, phase } of stars) {
        setAlpha(ctx, (0.35 + 0.25 * Math.sin(time * 1.1 + phase)) * alpha);
        drawCentred(ctx, star, x * width, y * height, size);
      }
      ctx.globalCompositeOperation = 'source-over';

      const ground = height * (1 - LAYER_TOP);
      layers.forEach((layer, index) => {
        setAlpha(ctx, solid(alpha));
        ctx.drawImage(layer, 0, height * LAYER_TOP, width, ground);
        for (const rabbit of RABBITS) {
          if (rabbit.hill !== index) continue;
          const shown = rabbit.step ? arrival(crowd, rabbit.step) : 1;
          if (shown <= 0) continue;
          drawRabbit(rabbit, shown);
        }
        if (index < 2) {
          setAlpha(ctx, 0.13 * alpha);
          const drift = Math.sin(time * 0.08 + index * 2) * 0.15;
          drawCentred(
            ctx,
            mist,
            (0.35 + index * 0.4 + drift) * width,
            (HILLS[index]!.y + 0.07) * height,
            width * 1.3,
            height * 0.1
          );
        }
      });

      function drawRabbit(rabbit: Rabbit, shown: number): void {
        const unit = minSide * 0.0043 * rabbit.size;
        const hop = HOP_LENGTH * unit;
        const margin = 50 * unit;
        const way = width + margin * 2;
        const cycle = HOPS * HOP_SECONDS + REST_SECONDS;
        const clock = time * rabbit.pace + rabbit.start * 40;
        const round = Math.floor(clock / cycle);
        const inRound = clock - round * cycle;
        const hops = Math.min(inRound / HOP_SECONDS, HOPS);
        const phase = hops < HOPS ? fract(hops) : 0;
        const flight = (phase - 0.14) / 0.66;
        const travelled = Math.floor(hops) + clamp01(flight);
        const along =
          fract(rabbit.start + ((round * HOPS + travelled) * hop) / way) * way -
          margin;
        const x = rabbit.left ? width - along : along;
        const hill = HILLS[rabbit.hill]!;
        const across = x / width;
        const slope =
          ((hillTop(hill, across + 0.02) - hillTop(hill, across - 0.02)) *
            height) /
          (0.04 * width);
        const lift =
          flight > 0 && flight < 1
            ? Math.sin(Math.PI * flight) * HOP_HEIGHT * unit
            : 0;
        const y = (hillTop(hill, across) + 0.006) * height - lift;
        setAlpha(ctx, solid(alpha) * shown);
        const book = hops < HOPS ? hopping : resting;
        const page =
          hops < HOPS ? phase : (inRound - HOPS * HOP_SECONDS) / REST_SECONDS;
        book.draw(ctx, page, x, y, unit, rabbit.left, Math.atan(slope) * 0.7);
      }

      setAlpha(ctx, solid(alpha));
      for (let row = 0; row < 2; row++) {
        for (const blade of blades) {
          if (blade.row !== row) continue;
          const wind =
            blade.lean +
            0.3 * Math.sin(time * 1.1 - blade.x * 7) +
            0.08 * Math.sin(time * 2.7 + blade.x * 60);
          drawBlade(
            ctx,
            grass[row]!,
            blade.x * width,
            height * (row ? 1.005 : 0.965),
            blade.tall * (row ? 1 : 0.8),
            wind
          );
        }
      }

      ctx.globalCompositeOperation = 'lighter';
      for (const { x, y, size, phase, pace, step } of flies) {
        const shown = step ? arrival(crowd, step) : 1;
        const blink = smoothstep(
          Math.sin(time * pace * 3 + phase) * 0.9 + 0.35
        );
        const light = shown * blink * (0.55 + 0.25 * energy) * alpha;
        if (light < 0.01) continue;
        const across =
          fract(x + time * 0.006 + 0.04 * Math.sin(time * pace + phase)) * 1.1 -
          0.05;
        const up = y + 0.025 * Math.sin(time * pace * 1.7 + phase * 2);
        setAlpha(ctx, light);
        drawCentred(ctx, firefly, across * width, up * height, size * minSide);
      }
    },
  };
};
