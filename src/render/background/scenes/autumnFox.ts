import { createGlow, drawCentred, setAlpha, type Sprite } from '../canvas';
import { fill, fract, random, TAU } from '../math';
import { withAlpha } from '../palette';
import type { SceneFactory } from '../types';
import {
  arrival,
  blob,
  createLayer,
  drawScrolling,
  drawScrollingParts,
  Flipbook,
  hash,
  knee,
  pawStep,
  solid,
  tube,
  verticalGradient,
  wedge,
  type Part,
  type Point,
} from './earlyShared';

const COAT = '#ad4c1c';
const COAT_FAR = '#7c3518';
const SOCK = '#2a1512';
const CREAM = '#dcc4a8';

/**
 * One gallop: at 0 the fox flies with long legs, at 0.5 with all its legs
 * under the body.
 */
function paintFox(ctx: CanvasRenderingContext2D, phase: number): void {
  const turn = phase * TAU;
  const reach = Math.cos(turn);
  const rock = Math.sin(turn);
  const air = 3 * (0.5 + 0.5 * Math.cos(turn * 2));
  const hip: Point = [-19 - 3.5 * reach, -33 - air - 3.5 * rock];
  const chest: Point = [18 + 3.5 * reach, -34 - air + 3.5 * rock];
  const arch: Point = [0, -35 - air + 3.5 * reach];
  const head: Point = [chest[0] + 21, chest[1] - 13 - 1.5 * rock];

  const front = (at: number, dx: number, color: string): void => {
    const [px, py] = pawStep(at, 0.4, 50, 15);
    const shoulder: Point = [chest[0] + dx, chest[1] + 3];
    const paw: Point = [shoulder[0] + 4 + px, -1.5 + py - air * 0.5];
    const wrist: Point = [paw[0] - 2.5, paw[1] - 6];
    const elbow = knee(shoulder, wrist, 15, 15, -1);
    tube(ctx, [shoulder, elbow, wrist, paw], [7, 4.2, 2.5, 2.2], color);
    tube(
      ctx,
      [
        [(elbow[0] + wrist[0]) / 2, (elbow[1] + wrist[1]) / 2],
        wrist,
        paw,
        [paw[0] + 3, paw[1] + 0.3],
      ],
      [2.6, 2.7, 2.4, 1.7],
      SOCK
    );
  };
  const hind = (at: number, dx: number, color: string): void => {
    const [px, py] = pawStep(at, 0.4, 52, 13);
    const top: Point = [hip[0] + dx, hip[1] + 3];
    const paw: Point = [top[0] + px, -1.5 + py - air * 0.5];
    const swing = px / 52;
    const hock: Point = [paw[0] - 6 - 2 * swing, paw[1] - 9 - 3 * swing];
    const joint = knee(top, hock, 15, 14, 1);
    tube(ctx, [top, joint, hock, paw], [9.5, 6.4, 2.8, 2.2], color);
    tube(ctx, [hock, paw, [paw[0] + 3, paw[1] + 0.3]], [2.8, 2.4, 1.7], SOCK);
  };

  front(phase - 0.2, 3, COAT_FAR);
  hind(phase + 0.32, 3, COAT_FAR);

  const tail: Point[] = [];
  for (let i = 0; i <= 6; i++) {
    tail.push([
      hip[0] - 5 - i * 8.4,
      hip[1] - 2 + i * 0.6 + Math.sin(turn - i * 0.75) * i * 1.5,
    ]);
  }
  tube(ctx, tail, [3.4, 5.6, 8.4, 10.4, 10, 6.8, 1.2], CREAM, 3.4);
  tube(ctx, tail.slice(0, 5), [3.4, 5.9, 8.7, 10.6, 6.5], COAT, 4);

  tube(
    ctx,
    [
      [hip[0] - 5, hip[1] + 1],
      hip,
      arch,
      chest,
      [chest[0] + 11, chest[1] - 6],
      [head[0] - 2, head[1] + 1],
    ],
    [6, 9.6, 8.4, 10.6, 7.8, 6],
    COAT,
    -1.5
  );
  tube(
    ctx,
    [
      [chest[0] + 15, chest[1] - 3],
      [chest[0] + 9, chest[1] + 3],
      [chest[0] + 2, chest[1] + 7.5],
    ],
    [3.6, 4.4, 2],
    CREAM,
    2
  );
  hind(phase + 0.42, 0, COAT);
  front(phase - 0.08, 0, COAT);

  const at = (x: number, y: number): Point => [head[0] + x, head[1] + y];
  wedge(ctx, [at(-3, -5), at(-3, -17), at(4, -6)], COAT_FAR);
  tube(ctx, [at(-2, 2), at(-8, 5)], [5.5, 1], COAT, 2);
  blob(
    ctx,
    [
      at(-8, 1),
      at(-5.5, -5.6),
      at(0.5, -7.6),
      at(6, -4.6),
      at(11, -0.8),
      at(17, 1.3),
      at(17.2, 3.4),
      at(12, 4.6),
      at(4, 6.6),
      at(-4, 6.8),
    ],
    COAT
  );
  blob(
    ctx,
    [at(-4, 5.8), at(1, 2.6), at(8, 1.8), at(16, 2.5), at(12, 4.7), at(4, 6.8)],
    CREAM
  );
  blob(ctx, [at(15.8, 0.4), at(18.2, 0.6), at(18.2, 2.6), at(16.2, 2.5)], SOCK);
  blob(
    ctx,
    [at(4, -1.8), at(5.8, -2.9), at(7.6, -1.4), at(5.8, -1)],
    '#1a0c0a'
  );
  const ear = 1.5 * rock;
  wedge(ctx, [at(-7, -3), at(-9 - ear, -17.5), at(0.5, -7)], COAT);
  wedge(
    ctx,
    [at(-8.2 - ear, -13), at(-9 - ear, -17.5), at(-6 - ear, -13)],
    SOCK
  );
}

const UNIT = 0.0044;

interface Fox {
  size: number;
  /** The layer of trees that it runs in front of. */
  wood: number;
  /** Where the feet are, as a part of the canvas height. */
  ground: number;
  /** Middle and width of its slow drift, as parts of the canvas width. */
  x: number;
  drift: number;
  driftPace: number;
  pace: number;
  phase: number;
  step: number;
}

const FOXES: readonly Fox[] = [
  {
    size: 0.5,
    wood: 0,
    ground: 0.775,
    x: 0.6,
    drift: 0.28,
    driftPace: 0.21,
    pace: 1.85,
    phase: 0.7,
    step: 2,
  },
  {
    size: 0.68,
    wood: 1,
    ground: 0.825,
    x: 0.36,
    drift: 0.2,
    driftPace: 0.27,
    pace: 1.75,
    phase: 0.35,
    step: 1,
  },
  {
    size: 1,
    wood: 2,
    ground: 0.915,
    x: 0.55,
    drift: 0.17,
    driftPace: 0.24,
    pace: 1.6,
    phase: 0,
    step: 0,
  },
  {
    size: 0.58,
    wood: 2,
    ground: 0.935,
    x: 0.17,
    drift: 0.07,
    driftPace: 0.33,
    pace: 1.95,
    phase: 0.5,
    step: 3,
  },
];

interface Woods {
  /** Trunks for each tile of the layer. */
  trunks: number;
  thick: number;
  ground: number;
  /** How far the leaves hang down. */
  crown: number;
  color: string;
  floor: string;
  /** Scroll pace in short sides for each second. */
  pace: number;
}

const WOODS: readonly Woods[] = [
  {
    trunks: 9,
    thick: 0.022,
    ground: 0.72,
    crown: 0.3,
    color: '#552416',
    floor: '#4c2014',
    pace: 0.018,
  },
  {
    trunks: 6,
    thick: 0.042,
    ground: 0.78,
    crown: 0.22,
    color: '#431a13',
    floor: '#3f1a12',
    pace: 0.045,
  },
  {
    trunks: 3,
    thick: 0.075,
    ground: 0.85,
    crown: 0.13,
    color: '#2c100f',
    floor: '#30130f',
    pace: 0.1,
  },
];

interface Trunk {
  /** The middle at the foot. */
  x: number;
  wide: number;
  /** How far the top is to the side. */
  lean: number;
}

function trunksOf(layer: number, width: number, height: number): Trunk[] {
  const { trunks, thick } = WOODS[layer]!;
  const minSide = Math.min(width, height);
  const count = Math.max(Math.round((trunks * width) / minSide), 2);
  return Array.from({ length: count }, (_, i) => {
    const seed = i + layer * 30;
    const wide = thick * minSide * (0.7 + 0.6 * hash(seed));
    return {
      x: ((i + 0.25 + 0.5 * hash(seed + 9)) / count) * width,
      wide,
      lean: (hash(seed + 5) - 0.5) * wide * 2.4,
    };
  });
}

/** The leaves, the ground and each trunk. The rest of a layer is empty. */
function partsOf(layer: number, width: number, height: number): Part[] {
  const { ground, crown } = WOODS[layer]!;
  // The branches start at most this low.
  const leaves = (crown + 0.17) * height;
  const floor = (ground - 0.06) * height;
  const all = { from: 0, to: width };
  if (floor <= leaves) return [{ ...all, top: 0, bottom: height }];
  return [
    { ...all, top: 0, bottom: leaves },
    ...trunksOf(layer, width, height).map(({ x, wide, lean }) => ({
      from: x + Math.min(lean * 1.2, 0) - wide * 0.7,
      to: x + Math.max(lean * 1.2, 0) + wide * 0.7,
      top: leaves,
      bottom: floor,
    })),
    { ...all, top: floor, bottom: height },
  ];
}

/** Stage 2: foxes that run through a warm forest at dusk. */
export const createAutumnFox: SceneFactory = () => {
  const sun = createGlow('#ff8a4a', 256);
  const mist = createGlow('#ffb070', 128);
  const running = new Flipbook({
    frames: 30,
    box: [-84, -68, 66, 6],
    rim: '#ffd9a0',
    rimAlpha: 0.7,
    shade: '#3a120c',
    paint: paintFox,
  });
  const leafColors = ['#d9702c', '#b8431f', '#d99a3a', '#8c3a1c'];
  const leafSprites = leafColors.map(color =>
    createLayer(32, 32, ctx => {
      blob(
        ctx,
        [
          [16, 1],
          [23, 9],
          [25, 17],
          [16, 27],
          [7, 17],
          [9, 9],
        ],
        color
      );
      ctx.strokeStyle = withAlpha('#3a120c', 0.55);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(16, 4);
      ctx.lineTo(16, 31);
      for (const y of [12, 18]) {
        ctx.moveTo(10, y - 3);
        ctx.lineTo(16, y + 2);
        ctx.lineTo(22, y - 3);
      }
      ctx.stroke();
    })
  );
  const leaves = fill(44, index => ({
    x: Math.random(),
    y: Math.random(),
    size: random(0.022, 0.05),
    fall: random(0.035, 0.075),
    sway: random(0.02, 0.06),
    pace: random(0.7, 1.5),
    phase: random(0, TAU),
    spin: random(-1.1, 1.1),
    sprite: index % leafSprites.length,
    step: index < 14 ? 0 : 1 + (index % 3),
  }));
  let woods: Sprite[] = [];
  let parts: Part[][] = [];
  let verge: Sprite | null = null;

  function paintWoods(
    ctx: CanvasRenderingContext2D,
    layer: number,
    width: number,
    height: number
  ): void {
    const { ground, crown, color, floor } = WOODS[layer]!;
    const minSide = Math.min(width, height);
    const floorY = ground * height;
    // Everything is drawn again one tile away, so that the ends meet.
    const tiled = (x: number, draw: (x: number) => void): void => {
      for (const shift of [-width, 0, width]) draw(x + shift);
    };
    ctx.fillStyle = color;
    trunksOf(layer, width, height).forEach(({ x: foot, wide, lean }, i) => {
      const seed = i + layer * 30;
      tiled(foot, x => {
        tube(
          ctx,
          [
            [x, floorY + wide],
            [x + lean * 0.2, floorY - height * 0.06],
            [x + lean, height * 0.35],
            [x + lean * 1.6, -wide],
          ],
          [wide * 0.95, wide * 0.52, wide * 0.42, wide * 0.36],
          color
        );
        for (const side of [-1, 1]) {
          const from = height * (crown + 0.04 + 0.12 * hash(seed + side + 20));
          const long = minSide * (0.09 + 0.1 * hash(seed + side + 3));
          tube(
            ctx,
            [
              [x + lean, from],
              [x + lean + side * long * 0.5, from - long * 0.45],
              [x + lean + side * long, from - long * 1.2],
            ],
            [wide * 0.22, wide * 0.15, wide * 0.06],
            color
          );
        }
      });
    });
    ctx.fillStyle = color;
    const clumps = Math.round((width / minSide) * 60);
    const leaf = minSide * (0.022 + layer * 0.01);
    ctx.beginPath();
    for (let i = 0; i < clumps * 4; i++) {
      const seed = i + layer * 700;
      const depth = hash(seed + 2) * crown * height;
      const ragged = 0.72 + 0.4 * Math.sin((i / clumps / 4) * TAU * 5 + layer);
      tiled((i / clumps / 4) * width, x => {
        const y = depth * ragged;
        const turn = hash(seed + 4) * TAU;
        const [c, s] = [Math.cos(turn) * leaf, Math.sin(turn) * leaf];
        ctx.moveTo(x - c, y - s);
        ctx.quadraticCurveTo(x - s * 0.7, y + c * 0.7, x + c, y + s);
        ctx.quadraticCurveTo(x + s * 0.7, y - c * 0.7, x - c, y - s);
      });
    }
    ctx.fill();
    ctx.fillStyle = verticalGradient(
      ctx,
      0,
      crown * height * 0.9,
      color,
      withAlpha(color, 0)
    );
    ctx.fillRect(0, 0, width, crown * height * 0.9);

    ctx.fillStyle = verticalGradient(
      ctx,
      floorY,
      height,
      floor,
      layer === 2 ? '#1c0a0a' : color
    );
    const topAt = (x: number): number =>
      floorY +
      minSide * 0.012 * Math.sin((x / width) * TAU * 2 + layer * 2) +
      minSide * 0.006 * Math.sin((x / width) * TAU * 5 + layer);
    ctx.beginPath();
    ctx.moveTo(0, height);
    for (let x = 0; x <= width + 4; x += 4) ctx.lineTo(x, topAt(x));
    ctx.lineTo(width, height);
    ctx.fill();
    const fallen = Math.round((width / minSide) * 70);
    for (let i = 0; i < fallen; i++) {
      const x = hash(i + layer * 50) * width;
      const y = topAt(x) + hash(i * 3 + 1) * (height - floorY) * 0.9;
      const size = minSide * (0.005 + layer * 0.002);
      ctx.fillStyle = withAlpha(leafColors[i % 4]!, 0.32);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(hash(i * 7) * TAU);
      ctx.beginPath();
      ctx.moveTo(-size * 1.3, 0);
      ctx.quadraticCurveTo(0, -size, size * 1.3, 0);
      ctx.quadraticCurveTo(0, size, -size * 1.3, 0);
      ctx.fill();
      ctx.restore();
    }
  }

  /** Ferns and grass right in front. They hide the feet of the near foxes. */
  function paintVerge(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    minSide: number
  ): void {
    const count = Math.round((width / minSide) * 110);
    ctx.fillStyle = '#170807';
    ctx.beginPath();
    for (let i = 0; i < count; i++) {
      const clump = 0.55 + 0.45 * Math.sin((i / count) * TAU * 4);
      const tall = minSide * (0.03 + 0.08 * hash(i) * clump);
      const lean = (hash(i + 9) - 0.5) * tall;
      const half = minSide * 0.005;
      for (const shift of [-width, 0, width]) {
        const x = (i / count) * width + shift;
        ctx.moveTo(x - half, height);
        ctx.quadraticCurveTo(x, height - tall * 0.6, x + lean, height - tall);
        ctx.quadraticCurveTo(x + half, height - tall * 0.5, x + half, height);
      }
    }
    ctx.fill();
  }

  return {
    resize(width, height) {
      const minSide = Math.min(width, height);
      woods = WOODS.map((_, layer) =>
        createLayer(width, height, ctx => paintWoods(ctx, layer, width, height))
      );
      parts = WOODS.map((_, layer) => partsOf(layer, width, height));
      verge = createLayer(width, minSide * 0.13, ctx =>
        paintVerge(ctx, width, minSide * 0.13, minSide)
      );
      running.resize(minSide * UNIT);
    },
    update() {},
    draw(ctx, { width, height, minSide, time, energy, crowd, alpha }) {
      ctx.globalCompositeOperation = 'lighter';
      setAlpha(ctx, (0.34 + 0.08 * energy) * alpha);
      drawCentred(
        ctx,
        sun,
        width * 0.3,
        height * 0.62,
        width * 1.7,
        height * 0.75
      );
      ctx.globalCompositeOperation = 'source-over';

      woods.forEach((layer, index) => {
        setAlpha(ctx, solid(alpha) * (index === 0 ? 0.75 : 1));
        const offset = time * WOODS[index]!.pace * minSide;
        // The ground of the next layer hides the rest of this one.
        const next = solid(alpha) >= 1 ? WOODS[index + 1] : undefined;
        const bottom = next ? next.ground * height + minSide * 0.02 : height;
        drawScrollingParts(
          ctx,
          layer,
          parts[index]!,
          offset,
          bottom,
          width,
          height
        );
        for (const fox of FOXES) {
          if (fox.wood === index) drawFox(fox);
        }
        if (index === 2) return;
        setAlpha(ctx, 0.14 * alpha);
        drawCentred(
          ctx,
          mist,
          width * (0.5 + 0.2 * Math.sin(time * 0.09 + index * 2)),
          height * (WOODS[index]!.ground + 0.01),
          width * 1.6,
          height * 0.16
        );
      });

      function drawFox(fox: Fox): void {
        const shown = fox.step ? arrival(crowd, fox.step) : 1;
        if (shown <= 0) return;
        const sway = Math.sin(time * fox.driftPace + fox.phase * 9);
        // A new fox also catches up from the left.
        const x = fox.x + fox.drift * sway - (1 - shown) * 0.4;
        setAlpha(ctx, solid(alpha) * shown);
        running.draw(
          ctx,
          time * fox.pace + fox.phase,
          x * width,
          fox.ground * height,
          minSide * UNIT * fox.size
        );
      }

      if (verge) {
        setAlpha(ctx, solid(alpha));
        const tall = minSide * 0.13;
        const offset = time * 0.34 * minSide;
        drawScrolling(ctx, verge, offset, height - tall + 1, width, tall);
      }

      for (const leaf of leaves) {
        const shown = leaf.step ? arrival(crowd, leaf.step) : 1;
        if (shown <= 0) continue;
        const turn = time * leaf.pace + leaf.phase;
        const down = fract(leaf.y + time * leaf.fall);
        const across =
          fract(leaf.x - time * 0.022 + leaf.sway * Math.sin(turn)) * 1.1 -
          0.05;
        const y = down * 1.1 - 0.05;
        // Leaves are dim near the middle, where the targets are.
        const calm = 0.4 + 0.5 * Math.min(Math.abs(y - 0.45) * 2.4, 1);
        setAlpha(ctx, calm * shown * alpha);
        const size = leaf.size * minSide;
        ctx.save();
        ctx.translate(across * width, y * height);
        ctx.rotate(turn * leaf.spin + 0.6 * Math.sin(turn));
        ctx.scale(0.25 + 0.75 * Math.abs(Math.cos(turn * 1.3)), 1);
        drawCentred(ctx, leafSprites[leaf.sprite]!, 0, 0, size);
        ctx.restore();
      }
    },
  };
};
