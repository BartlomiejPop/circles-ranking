import {
  createGlow,
  createTwinkle,
  drawCentred,
  setAlpha,
  type Sprite,
} from '../canvas';
import { fill, fract, random, smoothstep, TAU } from '../math';
import { withAlpha } from '../palette';
import type { SceneFactory } from '../types';
import {
  arrival,
  blob,
  createLayer,
  Flipbook,
  hash,
  knee,
  pawStep,
  solid,
  tube,
  verticalGradient,
  wave,
  wedge,
  type Point,
} from './earlyShared';

interface Coat {
  fur: string;
  far: string;
  pale: string;
  stripe: string;
}

const GINGER: Coat = {
  fur: '#a35c30',
  far: '#6b3a28',
  pale: '#d3a27c',
  stripe: '#74381f',
};
const SLATE: Coat = {
  fur: '#5a5784',
  far: '#3c3961',
  pale: '#a5a2c4',
  stripe: '#444068',
};
const INK: Coat = {
  fur: '#2b2648',
  far: '#1e1a36',
  pale: '#3b3560',
  stripe: '#242040',
};

const STRIDE = 24;
const DUTY = 0.62;
/** So far a cat walks in one step cycle, with paws that do not slide. */
const STEP_LENGTH = STRIDE / DUTY;

function paintHead(
  ctx: CanvasRenderingContext2D,
  [x, y]: Point,
  coat: Coat,
  twitch = 0
): void {
  const at = (dx: number, dy: number): Point => [x + dx, y + dy];
  wedge(ctx, [at(0, -5), at(5.8, -12.2), at(6.8, -3)], coat.far);
  blob(
    ctx,
    [
      at(-8, 0.5),
      at(-6, -5.8),
      at(0, -8),
      at(5.6, -6),
      at(8, -1.6),
      at(9.6, 0.8),
      at(9.2, 3.8),
      at(5.4, 6.2),
      at(-2, 7.2),
      at(-6.4, 5.2),
    ],
    coat.fur
  );
  blob(ctx, [at(4.6, 3), at(8, 1.2), at(9.4, 2.8), at(6, 5.6)], coat.pale);
  wedge(ctx, [at(8.7, 0), at(10.3, 0.4), at(9.5, 1.7)], '#a5626a');
  wedge(
    ctx,
    [
      at(-6.4, -3.6),
      at(-4.4 - twitch * 3, -13.2 + Math.abs(twitch)),
      at(2, -6.6),
    ],
    coat.fur
  );
  wedge(
    ctx,
    [at(-4.4, -5.4), at(-3.7 - twitch * 2.4, -10.6), at(-0.4, -6.6)],
    coat.pale
  );
  blob(
    ctx,
    [at(3, -1.6), at(4.6, -2.7), at(6, -1.4), at(4.6, -0.9)],
    '#0d0a18'
  );
}

/** One turn is two step cycles and one wave of the tail. */
function paintWalk(
  ctx: CanvasRenderingContext2D,
  turn: number,
  coat: Coat
): void {
  const step = turn * 2;
  const roll = Math.sin(step * TAU);
  const hip: Point = [-16, -27.5 + 0.9 * roll];
  const chest: Point = [14, -26.5 - 0.9 * roll];

  const front = (phase: number, dx: number, color: string): void => {
    const [px, py] = pawStep(phase, DUTY, STRIDE, 6);
    const shoulder: Point = [chest[0] + dx, chest[1] + 2];
    const paw: Point = [shoulder[0] + 1 + px, -1.8 + py];
    const wrist: Point = [paw[0] - 1.6, paw[1] - 5];
    const elbow = knee(shoulder, wrist, 11, 11, -1);
    tube(ctx, [shoulder, elbow, wrist, paw], [6, 4, 2.5, 2.3], color);
    tube(ctx, [paw, [paw[0] + 2.6, paw[1] + 0.2]], [2.1, 1.7], color);
  };
  const hind = (phase: number, dx: number, color: string): void => {
    const [px, py] = pawStep(phase, DUTY, STRIDE, 5);
    const top: Point = [hip[0] + dx, hip[1] + 3];
    const paw: Point = [top[0] - 1 + px, -1.8 + py];
    const hock: Point = [paw[0] - 5.5, paw[1] - 8.5];
    const joint = knee(top, hock, 12, 11, 1);
    tube(ctx, [top, joint, hock, paw], [8, 5.6, 2.7, 2.2], color);
    tube(ctx, [paw, [paw[0] + 3, paw[1] + 0.2]], [2.1, 1.7], color);
  };

  front(step + 0.25, 2.5, coat.far);
  hind(step + 0.5, 2.5, coat.far);

  const sway = Math.sin(turn * TAU);
  const late = Math.sin(turn * TAU - 1.1);
  tube(
    ctx,
    [
      [hip[0] - 4, hip[1] - 2],
      [hip[0] - 14, hip[1] - 5],
      [hip[0] - 22 - 2 * sway, hip[1] - 15],
      [hip[0] - 24 - 6 * sway, hip[1] - 27],
      [hip[0] - 21 - 10 * late, hip[1] - 37],
    ],
    [4, 3.1, 2.8, 2.8, 2.1],
    coat.fur,
    0.7
  );
  tube(
    ctx,
    [
      [hip[0] - 5, hip[1] + 1],
      hip,
      [-1, -25.5],
      chest,
      [chest[0] + 8, chest[1] - 5],
      [chest[0] + 13, chest[1] - 9],
    ],
    [6, 8.6, 8.8, 8.4, 6.2, 5],
    coat.fur,
    -0.7
  );
  for (let i = 0; i < 5; i++) {
    const x = -15 + i * 6;
    tube(
      ctx,
      [
        [x, -33],
        [x - 1.2, -30],
        [x - 0.4, -26],
      ],
      [1.5, 1.1, 0.3],
      coat.stripe
    );
  }
  hind(step, 0, coat.fur);
  front(step + 0.75, 0, coat.fur);
  paintHead(ctx, [chest[0] + 16, chest[1] - 11 + 0.8 * roll], coat);
}

/** Sits with the tail over the edge. The tip flicks twice in one turn. */
function paintSit(
  ctx: CanvasRenderingContext2D,
  turn: number,
  coat: Coat
): void {
  const breath = Math.sin(turn * TAU * 2) * 0.4;
  const sway = Math.sin(turn * TAU);
  const flick = Math.sin(smoothstep((turn - 0.35) / 0.3) * TAU * 2);
  tube(
    ctx,
    [
      [-11, -4],
      [-18, -2],
      [-21 - sway, 8],
      [-19 - 3 * sway, 19],
      [-13 - 4 * sway - 6 * flick, 27 - 2 * Math.abs(flick)],
    ],
    [4, 3.5, 3, 2.9, 2.2],
    coat.fur,
    0.7
  );
  tube(
    ctx,
    [
      [9, -24],
      [12.5, -12],
      [13.5, -2],
      [16, -1.6],
    ],
    [5, 3, 2.2, 1.7],
    coat.far
  );
  tube(
    ctx,
    [
      [-7, -8],
      [-5, -14],
      [0, -25],
      [5, -35 - breath],
      [8, -43 - breath],
    ],
    [9, 11.5, 10.5 + breath, 7.6, 5.4],
    coat.fur,
    -0.8
  );
  for (let i = 0; i < 4; i++) {
    const x = -14.2 + i * 3.6;
    const y = -16 - i * 6.4;
    tube(
      ctx,
      [
        [x, y],
        [x + 4, y + 0.6],
        [x + 7.5, y + 3],
      ],
      [1.5, 1.1, 0.3],
      coat.stripe
    );
  }
  blob(
    ctx,
    [
      [-14, -3],
      [-9, -14],
      [1, -14],
      [5, -5],
      [9, -2.4],
      [8, 0],
      [-10, 0],
    ],
    coat.fur
  );
  tube(
    ctx,
    [
      [6, -25],
      [9, -12],
      [9.6, -2],
      [12.4, -1.6],
    ],
    [5.5, 3.2, 2.3, 1.8],
    coat.fur
  );
  tube(
    ctx,
    [
      [12, -37],
      [12.4, -31],
      [10.4, -23],
    ],
    [2, 2.7, 0.6],
    coat.pale,
    1
  );
  const twitch = smoothstep((Math.sin(turn * TAU * 3) - 0.8) * 5);
  paintHead(ctx, [10, -48 - breath], coat, twitch);
}

const UNIT = 0.0044;
const FAR_TOP = 0.44;
/** Ridges that the cats walk on, as parts of the canvas height. */
const BACK_RIDGE = 0.7;
const FRONT_RIDGE = 0.865;
const CHIMNEY_X = 0.79;
const CHIMNEY_TOP = 0.79;

interface Walker {
  coat: Coat;
  ridge: number;
  size: number;
  /** Step cycles for each second. */
  pace: number;
  start: number;
  left: boolean;
  step: number;
}

const WALKERS: readonly Walker[] = [
  {
    coat: SLATE,
    ridge: BACK_RIDGE,
    size: 0.62,
    pace: 0.85,
    start: 0.6,
    left: true,
    step: 1,
  },
  {
    coat: INK,
    ridge: BACK_RIDGE,
    size: 0.58,
    pace: 0.72,
    start: 0.35,
    left: false,
    step: 3,
  },
  {
    coat: GINGER,
    ridge: FRONT_RIDGE,
    size: 1,
    pace: 0.85,
    start: 0.12,
    left: false,
    step: 0,
  },
  {
    coat: GINGER,
    ridge: FRONT_RIDGE,
    size: 0.52,
    // The kitten takes more steps, so that it stays behind its mother.
    pace: 0.85 / 0.52,
    start: -0.04,
    left: false,
    step: 2,
  },
];

interface Pane {
  x: number;
  y: number;
  width: number;
  height: number;
  phase: number;
  seconds: number;
}

/** Stage 1: cats on the roofs of a city at night. */
export const createAlleyCat: SceneFactory = ({ accent, accentAlt }) => {
  const star = createTwinkle('#cfd6ff');
  const cityGlow = createGlow('#b0627e', 256);
  const smoke = createGlow('#8a84b8', 64);
  const look = {
    rim: '#ffd9a8',
    rimAlpha: 0.7,
    shade: '#130f2c',
  } as const;
  const walkOf = (coat: Coat): Flipbook =>
    new Flipbook({
      ...look,
      frames: 32,
      box: [-54, -70, 46, 4],
      paint: (ctx, turn) => paintWalk(ctx, turn, coat),
    });
  const sitOf = (coat: Coat): Flipbook =>
    new Flipbook({
      ...look,
      frames: 36,
      box: [-32, -68, 26, 34],
      paint: (ctx, turn) => paintSit(ctx, turn, coat),
    });
  const walks = new Map([GINGER, SLATE, INK].map(c => [c, walkOf(c)] as const));
  const sitter = sitOf(SLATE);
  const lookout = sitOf(INK);

  const stars = fill(34, () => ({
    x: Math.random(),
    y: random(0.01, 0.5),
    size: random(4, 11),
    phase: random(0, TAU),
  }));
  let far: Sprite | null = null;
  let back: Sprite | null = null;
  let front: Sprite | null = null;
  let panes: Pane[] = [];

  const lit = (seed: number): string =>
    withAlpha(seed > 0.75 ? accentAlt : accent, 0.28 + 0.2 * fract(seed * 9));

  function paintFar(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    minSide: number
  ): void {
    for (let row = 0; row < 2; row++) {
      const color = row ? '#211a4a' : '#292158';
      const base = (row ? 0.56 : 0.5) - FAR_TOP;
      for (let i = 0, x = -minSide * 0.05; x < width; i++) {
        const seed = i + row * 40;
        const wide = minSide * (0.12 + 0.12 * hash(seed));
        const top = (base + 0.06 * hash(seed + 7)) * height;
        ctx.fillStyle = color;
        ctx.fillRect(x, top, wide + 1, height);
        const kind = hash(seed + 3);
        if (kind < 0.55) {
          const peak = wide * 0.34;
          wedge(
            ctx,
            [
              [x - 2, top + 1],
              [x + wide / 2, top - peak],
              [x + wide + 2, top + 1],
            ],
            color
          );
          ctx.fillRect(x + wide * 0.7, top - peak * 0.95, wide * 0.1, peak);
        } else {
          ctx.fillRect(x + wide * 0.2, top - wide * 0.12, wide * 0.3, wide);
          ctx.fillRect(x + wide * 0.7, top - wide * 0.35, 1.5, wide * 0.4);
          ctx.fillRect(x + wide * 0.6, top - wide * 0.3, wide * 0.2, 1.5);
        }
        const size = minSide * 0.014;
        for (let n = 0; n < 9; n++) {
          if (hash(seed * 11 + n) < 0.62) continue;
          ctx.fillStyle = lit(hash(seed * 5 + n));
          ctx.fillRect(
            x + wide * (0.2 + 0.25 * (n % 3)),
            top + size * (1.4 + 2.4 * Math.floor(n / 3)),
            size,
            size * 1.4
          );
        }
        x += wide;
      }
    }
  }

  function paintTiles(
    ctx: CanvasRenderingContext2D,
    width: number,
    top: number,
    bottom: number,
    tile: number,
    color: string
  ): void {
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(tile * 0.09, 0.8);
    ctx.beginPath();
    for (let y = top, row = 0; y < bottom; y += tile * 0.62, row++) {
      for (let x = -tile * (row % 2 ? 0.5 : 0); x < width; x += tile) {
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x + tile / 2, y + tile * 0.5, x + tile, y);
      }
    }
    ctx.stroke();
  }

  function paintChimney(
    ctx: CanvasRenderingContext2D,
    x: number,
    top: number,
    bottom: number,
    wide: number,
    colors: readonly [body: string, brick: string, light: string]
  ): void {
    const [body, brick, light] = colors;
    ctx.fillStyle = body;
    ctx.fillRect(x - wide / 2, top, wide, bottom - top);
    ctx.fillStyle = brick;
    const course = wide * 0.15;
    for (let y = top + course * 1.6, row = 0; y < bottom; y += course, row++) {
      for (let n = 0; n < 3; n++) {
        if (hash(row * 7 + n) < 0.35) continue;
        ctx.fillRect(
          x - wide * 0.46 + (n + (row % 2) * 0.35) * wide * 0.27,
          y,
          wide * 0.22,
          course * 0.72
        );
      }
    }
    ctx.fillStyle = body;
    ctx.fillRect(x - wide * 0.6, top, wide * 1.2, course * 1.2);
    ctx.fillStyle = light;
    ctx.fillRect(x - wide * 0.6, top, wide * 1.2, Math.max(wide * 0.035, 1));
  }

  function paintBack(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    minSide: number
  ): void {
    const ridge = (BACK_RIDGE - FAR_TOP) * height;
    const eave = ridge + 0.05 * height;
    const colors = ['#241b4c', '#30255f', '#5a4a8c'] as const;
    for (let x = minSide * 0.3; x < width; x += minSide * 0.62) {
      const wide = minSide * 0.055;
      paintChimney(ctx, x, ridge - minSide * 0.075, eave, wide, colors);
    }
    ctx.fillStyle = verticalGradient(ctx, ridge, eave, '#2b2159', '#211844');
    ctx.fillRect(0, ridge, width, eave - ridge);
    paintTiles(ctx, width, ridge, eave, minSide * 0.035, '#372b6b');
    ctx.fillStyle = verticalGradient(
      ctx,
      eave,
      height * 0.45,
      '#1b1439',
      '#110c26'
    );
    ctx.fillRect(0, eave, width, height);
    ctx.fillStyle = '#3a2e70';
    ctx.fillRect(0, eave, width, Math.max(minSide * 0.006, 1));
    ctx.fillStyle = '#54468a';
    ctx.fillRect(0, ridge - 1, width, Math.max(minSide * 0.005, 1.5));
  }

  function paintFront(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    minSide: number
  ): void {
    const ridge = (FRONT_RIDGE - FAR_TOP) * height;
    const bottom = (1 - FAR_TOP) * height;
    paintChimney(
      ctx,
      CHIMNEY_X * width,
      (CHIMNEY_TOP - FAR_TOP) * height,
      ridge + 4,
      minSide * 0.17,
      ['#2a1d42', '#3d2a52', '#8a6a88']
    );
    ctx.fillStyle = verticalGradient(ctx, ridge, bottom, '#2c1f4c', '#120c22');
    ctx.fillRect(0, ridge, width, bottom);
    paintTiles(ctx, width, ridge, bottom, minSide * 0.07, '#3a2a5c');
    const cap = minSide * 0.075;
    for (let x = 0; x < width; x += cap) {
      ctx.fillStyle = '#3a2b60';
      ctx.fillRect(x, ridge - cap * 0.1, cap * 0.94, cap * 0.22);
      ctx.fillStyle = '#7a6496';
      ctx.fillRect(x, ridge - cap * 0.1, cap * 0.94, 1.2);
    }
  }

  /** A row of windows under the back roof. Each has its own time to be lit. */
  function placePanes(width: number, height: number, minSide: number): void {
    const gap = minSide * 0.115;
    const count = Math.min(Math.floor(width / gap), 26);
    panes = fill(count, index => ({
      x: ((index + 0.5) / count) * width - minSide * 0.02,
      y: height * 0.775,
      width: minSide * 0.04,
      height: Math.min(minSide * 0.06, height * 0.04),
      phase: hash(index) * TAU,
      seconds: 14 + 16 * hash(index + 50),
    }));
  }

  return {
    resize(width, height) {
      const minSide = Math.min(width, height);
      const tall = height * (1 - FAR_TOP);
      far = createLayer(width, tall, c => paintFar(c, width, height, minSide));
      back = createLayer(width, tall, c =>
        paintBack(c, width, height, minSide)
      );
      front = createLayer(width, tall, c =>
        paintFront(c, width, height, minSide)
      );
      placePanes(width, height, minSide);
      for (const [coat, book] of walks) {
        book.resize(minSide * UNIT * (coat === GINGER ? 1 : 0.62));
      }
      sitter.resize(minSide * UNIT);
      lookout.resize(minSide * UNIT * 0.62);
    },
    update() {},
    draw(ctx, { width, height, minSide, time, energy, crowd, alpha }) {
      const top = FAR_TOP * height;
      const tall = height - top;

      const drawWalkers = (ridge: number): void => {
        for (const cat of WALKERS) {
          const shown = cat.step ? arrival(crowd, cat.step) : 1;
          if (cat.ridge !== ridge || shown <= 0) continue;
          const unit = minSide * UNIT * cat.size;
          const margin = minSide * UNIT * 60;
          const way = width + margin * 2;
          const steps = time * cat.pace;
          const start =
            cat.step === 2 ? 0.12 * way - unit * 125 : cat.start * way;
          const along =
            fract((start + steps * STEP_LENGTH * unit) / way) * way - margin;
          setAlpha(ctx, solid(alpha) * shown);
          walks
            .get(cat.coat)
            ?.draw(
              ctx,
              steps / 2,
              cat.left ? width - along : along,
              ridge * height,
              unit,
              cat.left
            );
        }
      };

      ctx.globalCompositeOperation = 'lighter';
      for (const { x, y, size, phase } of stars) {
        setAlpha(ctx, (0.4 + 0.3 * Math.sin(time * 1.2 + phase)) * alpha);
        drawCentred(ctx, star, x * width, y * height, size);
      }
      setAlpha(ctx, (0.3 + 0.08 * energy) * alpha);
      drawCentred(
        ctx,
        cityGlow,
        width * 0.4,
        height * 0.6,
        width * 1.9,
        height * 0.5
      );
      ctx.globalCompositeOperation = 'source-over';

      setAlpha(ctx, solid(alpha));
      if (far) ctx.drawImage(far, 0, top, width, tall);
      for (let i = 0; i < 6; i++) {
        const age = fract(time * 0.07 + i / 6);
        setAlpha(ctx, 0.16 * Math.sin(Math.PI * age) * alpha);
        drawCentred(
          ctx,
          smoke,
          minSide * (0.3 + 0.12 * age + 0.02 * Math.sin(time * 0.6 + i)),
          height * BACK_RIDGE - minSide * (0.08 + 0.26 * age),
          minSide * (0.05 + 0.14 * age)
        );
      }
      setAlpha(ctx, solid(alpha));
      if (back) ctx.drawImage(back, 0, top, width, tall);

      panes.forEach((pane, index) => {
        const light = smoothstep(
          (wave(time, pane.seconds, pane.phase) - 0.42) * 14
        );
        const [w, h] = [pane.width, pane.height];
        ctx.fillStyle = '#0c0820';
        setAlpha(ctx, solid(alpha) * 0.9);
        ctx.fillRect(pane.x, pane.y, w, h);
        ctx.fillStyle = index % 5 === 3 ? accentAlt : accent;
        setAlpha(ctx, (0.07 + 0.42 * light) * alpha);
        ctx.fillRect(pane.x + w * 0.08, pane.y + h * 0.06, w * 0.38, h * 0.88);
        ctx.fillRect(pane.x + w * 0.54, pane.y + h * 0.06, w * 0.38, h * 0.88);
      });

      drawWalkers(BACK_RIDGE);
      const extra = arrival(crowd, 2);
      if (extra > 0) {
        setAlpha(ctx, solid(alpha) * extra);
        lookout.draw(
          ctx,
          time / 6.5,
          width * 0.16,
          height * BACK_RIDGE,
          minSide * UNIT * 0.62
        );
      }

      setAlpha(ctx, solid(alpha));
      if (front) ctx.drawImage(front, 0, top, width, tall);
      sitter.draw(
        ctx,
        time / 5,
        width * CHIMNEY_X,
        height * CHIMNEY_TOP,
        minSide * UNIT * 0.92,
        true
      );
      drawWalkers(FRONT_RIDGE);
    },
  };
};
