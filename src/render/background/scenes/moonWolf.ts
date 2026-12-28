import {
  createGlow,
  createTwinkle,
  drawCentred,
  setAlpha,
  type Sprite,
} from '../canvas';
import { fill, fract, lerp, random, smoothstep, TAU } from '../math';
import type { SceneFactory } from '../types';
import {
  type Coat,
  createPart,
  Crossing,
  cycleLength,
  drawPart,
  drawQuadruped,
  type Gait,
  limbOutline,
  noise,
  paintCanvas,
  type Part,
  type Point,
  Puppet,
  type Quadruped,
  reveal,
  solid,
  solveLeg,
  traceShape,
} from './midShared';

const DETAIL = 2.4;
const BACK = '#26365a';
const FLANK = '#36486f';
const BELLY = '#6d7fa6';
const FAR = '#16213c';
const RIM = '#cfe0ff';

const TROT: Gait = {
  stride: 44,
  lift: 13,
  duty: 0.6,
  offsets: [0, 0.75, 0.5, 0.25],
  bob: 1.4,
  pitch: 0,
};

/** Seconds of one round: the wolf sits and looks, then it howls. */
const HOWL_CYCLE = 11;
const HOWL_FROM = 3.5;
const HOWL_TO = 8;

/** 0: the head is down. 1: the wolf howls. */
function howlAt(time: number): number {
  const at = fract(time / HOWL_CYCLE) * HOWL_CYCLE;
  return smoothstep((at - HOWL_FROM) / 1.1) * smoothstep((HOWL_TO - at) / 1.2);
}

const HEAD: readonly Point[] = [
  [-13, -4],
  [-7, -14],
  [3, -17, 0.5],
  [12, -14, 0.2],
  [19, -9.5, 0],
  [30, -7.5, 0],
  [37, -5.5, 0],
  [40, -1, 0],
  [36, 4, 0],
  [22, 5, 0],
  [14, 9, 1],
  [5, 16, 1.6],
  [-6, 15, 1.6],
  [-14, 7, 1.4],
];

/** The head without its lower jaw, with the turning point at (0, 0). */
function createHead(): Part {
  return createPart(-30, -40, 46, 32, DETAIL * 1.4, ctx => {
    const ear = (x: number, color: string, inner: string | null): void => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(x - 7, -10);
      ctx.quadraticCurveTo(x - 7, -24, x - 3, -34);
      ctx.quadraticCurveTo(x + 5, -26, x + 8, -12);
      ctx.closePath();
      ctx.fill();
      if (!inner) return;
      ctx.fillStyle = inner;
      ctx.beginPath();
      ctx.moveTo(x - 2, -13);
      ctx.quadraticCurveTo(x - 3, -22, x - 1.5, -28);
      ctx.quadraticCurveTo(x + 3, -22, x + 5, -13);
      ctx.closePath();
      ctx.fill();
    };
    ear(6, FAR, null);
    const fur = ctx.createLinearGradient(0, -16, 0, 16);
    fur.addColorStop(0, '#2c3d64');
    fur.addColorStop(0.55, '#40547f');
    fur.addColorStop(1, BELLY);
    ctx.fillStyle = fur;
    traceShape(ctx, HEAD, { length: 3.6 });
    ctx.fill();
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = '#8495bb';
    ctx.globalAlpha = 0.7;
    traceShape(
      ctx,
      [
        [38, 1],
        [38, 7],
        [20, 8],
        [10, 14],
        [0, 14],
        [6, 5],
        [18, 1],
      ],
      { length: 1.5 }
    );
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#0c1428';
    ctx.beginPath();
    ctx.ellipse(38, -3.4, 2.8, 2.3, 0.3, 0, TAU);
    ctx.fill();
    // A closed, calm eye reads well at each angle of the head.
    ctx.strokeStyle = '#0c1428';
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(12.5, -7.5);
    ctx.quadraticCurveTo(16, -4.5, 20, -5);
    ctx.stroke();
    ctx.globalCompositeOperation = 'source-over';
    ear(-2, '#24345a', '#5a6b94');
  });
}

function drawJaw(ctx: CanvasRenderingContext2D, howl: number): void {
  ctx.save();
  ctx.translate(12, 4);
  ctx.rotate(0.42 * howl);
  ctx.fillStyle = '#51648f';
  ctx.beginPath();
  ctx.moveTo(-6, -4);
  ctx.quadraticCurveTo(10, -3, 22, -1);
  ctx.quadraticCurveTo(25, 3, 18, 5);
  ctx.quadraticCurveTo(4, 10, -8, 9);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function furGradient(
  ctx: CanvasRenderingContext2D,
  top: number,
  bottom: number
): CanvasGradient {
  const gradient = ctx.createLinearGradient(0, top, 0, bottom);
  gradient.addColorStop(0, BACK);
  gradient.addColorStop(0.5, FLANK);
  gradient.addColorStop(1, '#4d608b');
  return gradient;
}

function createWalkerLook(head: Part): Quadruped {
  const body = createPart(-85, -115, 90, -25, DETAIL, ctx => {
    const fur = ctx.createLinearGradient(0, -100, 0, -40);
    fur.addColorStop(0, BACK);
    fur.addColorStop(0.55, FLANK);
    fur.addColorStop(1, BELLY);
    ctx.fillStyle = fur;
    traceShape(
      ctx,
      [
        [-66, -66],
        [-60, -78],
        [-38, -83],
        [-8, -80],
        [18, -85],
        [38, -93, 1.6],
        [56, -103, 1.6],
        [70, -98, 1.6],
        [70, -78, 2],
        [60, -58, 2],
        [44, -45, 1.6],
        [18, -42],
        [-10, -48],
        [-34, -55],
        [-54, -54],
      ],
      { length: 3.6 }
    );
    ctx.fill();
  });
  return {
    body,
    head,
    neck: [60, -92],
    hind: {
      x: -46,
      y: -66,
      upper: 28,
      lower: 30,
      foot: 21,
      bend: 1,
      widths: [14, 9, 4, 3.6],
    },
    front: {
      x: 42,
      y: -66,
      upper: 27,
      lower: 32,
      foot: 11,
      bend: -1,
      widths: [12, 7.5, 4.4, 4],
    },
    tail: {
      x: -62,
      y: -72,
      link: 11,
      widths: [4, 7, 9, 9, 6, 1.5],
      angle: 2.4,
      curl: -0.03,
      fur: 4,
    },
    pawSize: 7.5,
  };
}

/** A wolf that walks on the far ridge and sometimes howls. */
function createWalker(look: Quadruped) {
  const puppet = new Puppet(-140, -165, 115, 6, 1.6, RIM, 0.32);
  let coat: Coat | null = null;
  return {
    pose(phase: number, walk: number, howl: number, time: number): void {
      puppet.pose(ctx => {
        const near = furGradient(ctx, -90, 0);
        coat ??= { near, far: FAR, paw: '#4d608b', farPaw: FAR, mark: null };
        drawQuadruped(
          ctx,
          look,
          {
            phase,
            gait: TROT,
            walk,
            time,
            headTurn: lerp(0.12 + 0.05 * Math.sin(time), -0.95, howl),
            jaw: jawCtx => drawJaw(jawCtx, howl),
          },
          coat
        );
      });
    },
    draw: puppet.draw.bind(puppet),
  };
}

/** The leader. It sits on the cliff, and its head goes up for the howl. */
function createSitter(head: Part) {
  const puppet = new Puppet(-95, -185, 90, 6, DETAIL, RIM, 0.6);
  const torso = createPart(-75, -125, 60, 6, DETAIL, ctx => {
    ctx.fillStyle = furGradient(ctx, -115, 0);
    traceShape(
      ctx,
      [
        [-40, 0, 0.3],
        [-49, -14],
        [-47, -36],
        [-36, -58],
        [-18, -82],
        [-4, -104, 1.4],
        [14, -110, 1.4],
        [30, -96, 1.8],
        [36, -76, 2],
        [32, -56, 1.6],
        [22, -38],
        [12, -20],
        [0, 0, 0],
      ],
      { length: 3.6, flow: [-0.6, 1.3] }
    );
    ctx.fill();
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = BELLY;
    ctx.globalAlpha = 0.7;
    traceShape(
      ctx,
      [
        [30, -104],
        [44, -80],
        [36, -50],
        [22, -34],
        [20, -60],
        [18, -84],
      ],
      { length: 5, flow: [-0.6, 0.9] }
    );
    ctx.fill();
  });
  const haunch = createPart(-60, -60, 40, 6, DETAIL, ctx => {
    const fur = ctx.createLinearGradient(-30, -50, 0, 0);
    fur.addColorStop(0, FLANK);
    fur.addColorStop(1, '#465986');
    ctx.fillStyle = fur;
    traceShape(
      ctx,
      [
        [-44, -8],
        [-42, -30],
        [-26, -46],
        [-8, -42],
        [2, -26],
        [0, -12],
        [14, -9, 0],
        [22, -4, 0],
        [20, 0, 0],
        [-10, 0, 0],
        [-36, 0, 0],
      ],
      { length: 2.4, flow: [-0.5, 1.1] }
    );
    ctx.fill();
  });
  const farLeg = { x: 25, y: -62, upper: 27, lower: 26, foot: 9 };
  const legWidths = [11, 7.5, 4.8, 4.6] as const;
  return {
    pose(time: number, howl: number): void {
      const breathe = Math.sin(time * 1.6);
      puppet.pose(ctx => {
        const wag = 0.16 * Math.sin(time * 1.1);
        ctx.fillStyle = BACK;
        traceShape(
          ctx,
          limbOutline(
            [
              [-38, -9],
              [-52, -7],
              [-64, -9 - 4 * wag],
              [-74, -15 - 18 * wag],
              [-81, -25 - 40 * wag],
            ],
            [6, 9, 10, 8, 1.5]
          ),
          { length: 4, steps: 6, flow: [-0.5, 0.2] }
        );
        ctx.fill();

        for (const isFar of [true, false]) {
          if (!isFar) {
            ctx.save();
            ctx.scale(1 + 0.008 * breathe, 1 + 0.006 * breathe);
            drawPart(ctx, torso);
            ctx.restore();
          }
          const leg = {
            ...farLeg,
            x: isFar ? 29 : 21,
            bend: -1 as const,
            widths: legWidths,
          };
          const pawX = isFar ? 36 : 27;
          ctx.fillStyle = isFar ? FAR : furGradient(ctx, -115, 0);
          traceShape(ctx, limbOutline(solveLeg(leg, pawX, -2, 0), legWidths), {
            length: 0,
            steps: 5,
          });
          ctx.fill();
          ctx.beginPath();
          ctx.moveTo(pawX - 6, 0);
          ctx.bezierCurveTo(pawX - 7, -9, pawX + 9, -9, pawX + 11, 0);
          ctx.closePath();
          ctx.fill();
        }
        drawPart(ctx, haunch);

        const neckX = lerp(29, 25, howl);
        const neckY = lerp(-118, -124, howl) + breathe * 0.6;
        ctx.fillStyle = '#33456c';
        traceShape(
          ctx,
          limbOutline(
            [
              [6, -88],
              [16, -106],
              [neckX, neckY],
            ],
            [22, 19, 13]
          ),
          { length: 5, steps: 9, flow: [-0.5, 0.7] }
        );
        ctx.fill();
        ctx.save();
        ctx.translate(neckX, neckY);
        const quiver = 0.02 * Math.sin(time * 9) * howl;
        ctx.rotate(
          lerp(0.08 + 0.05 * Math.sin(time * 0.7), -0.98, howl) + quiver
        );
        drawJaw(ctx, howl);
        drawPart(ctx, head);
        ctx.restore();
      });
    },
    draw: puppet.draw.bind(puppet),
  };
}

const createMoon = (): Sprite =>
  paintCanvas(512, 512, ctx => {
    const disc = ctx.createRadialGradient(200, 180, 20, 256, 256, 250);
    disc.addColorStop(0, '#7086b4');
    disc.addColorStop(1, '#465c8d');
    ctx.fillStyle = disc;
    ctx.fillRect(0, 0, 512, 512);
    ctx.fillStyle = '#374b7a';
    for (let i = 0; i < 15; i++) {
      ctx.globalAlpha = 0.16 + 0.2 * noise(i + 5);
      const size = 18 + 60 * noise(i + 31) ** 2;
      const x = 60 + 390 * noise(i + 1);
      const y = 50 + 390 * noise(i + 17);
      traceShape(
        ctx,
        fill(9, k => {
          const reach = size * (0.75 + 0.5 * noise(i * 9 + k));
          const angle = (k / 9) * TAU;
          return [x + Math.cos(angle) * reach, y + Math.sin(angle) * reach];
        })
      );
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'destination-in';
    // A soft limb, so that the disc never looks like a sharp target.
    const limb = ctx.createRadialGradient(256, 256, 190, 256, 256, 252);
    limb.addColorStop(0, 'rgba(0, 0, 0, 1)');
    limb.addColorStop(0.7, 'rgba(0, 0, 0, 0.85)');
    limb.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = limb;
    ctx.fillRect(0, 0, 512, 512);
  });

/** The top of the ridge where the pack walks, as a part of the height. */
const ridgeTop = (across: number): number =>
  0.8 -
  0.035 * Math.sin(across * 4.4 + 0.6) -
  0.012 * Math.sin(across * 11 + 2);

interface Peak {
  x: number;
  y: number;
  half: number;
}

const FAR_PEAKS: readonly Peak[] = [
  { x: 0.12, y: 0.5, half: 0.3 },
  { x: 0.42, y: 0.58, half: 0.26 },
  { x: 0.98, y: 0.49, half: 0.36 },
  { x: 0.7, y: 0.615, half: 0.3 },
];
const NEAR_PEAKS: readonly Peak[] = [
  { x: -0.04, y: 0.62, half: 0.34 },
  { x: 0.3, y: 0.68, half: 0.3 },
  { x: 0.56, y: 0.72, half: 0.3 },
  { x: 0.86, y: 0.65, half: 0.34 },
];

function paintPeak(
  ctx: CanvasRenderingContext2D,
  { x, y, half }: Peak,
  width: number,
  height: number,
  seed: number,
  colors: readonly [light: string, dark: string, snow: string]
): void {
  const topX = x * width;
  const topY = y * height;
  const foot = height * 0.96;
  const side = half * Math.max(width, height * 0.7);
  const rough = (t: number, k: number): number =>
    (noise(seed * 31 + k) - 0.5) * 0.07 * side * Math.sin(Math.PI * t);
  const slope = (direction: number): void => {
    for (let k = 0; k <= 10; k++) {
      const t = k / 10;
      ctx.lineTo(
        topX + direction * side * t + rough(t, k + direction * 20),
        lerp(topY, foot, t ** 0.92) + rough(t, k + direction * 40 + 7)
      );
    }
  };
  const crest = (from: number, to: number): void => {
    for (let k = 0; k <= 8; k++) {
      const t = lerp(from, to, k / 8);
      ctx.lineTo(
        topX + (k % 2 ? 0.05 : -0.025) * side * Math.min(t * 3, 1),
        lerp(topY, foot, t)
      );
    }
  };
  ctx.fillStyle = colors[0];
  ctx.beginPath();
  ctx.moveTo(topX, topY);
  slope(-1);
  ctx.lineTo(topX + side, foot);
  slope(1);
  ctx.fill();
  ctx.fillStyle = colors[1];
  ctx.beginPath();
  ctx.moveTo(topX, topY);
  slope(1);
  crest(1, 0);
  ctx.fill();

  ctx.fillStyle = colors[2];
  for (const direction of [-1, 1]) {
    ctx.globalAlpha = direction < 0 ? 0.75 : 0.3;
    ctx.beginPath();
    ctx.moveTo(topX, topY);
    for (let k = 0; k <= 4; k++) {
      const t = k / 10;
      ctx.lineTo(
        topX + direction * side * t + rough(t, k + direction * 20),
        lerp(topY, foot, t ** 0.92) + rough(t, k + direction * 40 + 7)
      );
    }
    for (let k = 1; k <= 6; k++) {
      const t = 1 - k / 6;
      const deep = (k % 2 ? 0.16 : 0.04) + 0.09 * noise(seed + k);
      ctx.lineTo(
        topX + direction * side * 0.37 * t,
        lerp(topY, foot, 0.38 * t + deep)
      );
    }
    ctx.closePath();
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function paintPine(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  tall: number
): void {
  ctx.beginPath();
  ctx.moveTo(x, y - tall);
  for (const side of [1, -1]) {
    for (let i = 1; i <= 5; i++) {
      const t = (side === 1 ? i : 6 - i) / 5;
      const reach = tall * 0.24 * t * side;
      const level = y - tall * (1 - t);
      ctx.lineTo(x + reach, level);
      ctx.lineTo(x + reach * 0.5, level - tall * 0.03);
    }
  }
  ctx.closePath();
  ctx.fill();
}

/** Mountains, and the ridge with its trees. They never change. */
function paintLand(width: number, height: number): Sprite {
  const detail = Math.min(1.5, 1500 / Math.max(width, height));
  return paintCanvas(width * detail, height * detail, ctx => {
    ctx.scale(detail, detail);
    FAR_PEAKS.forEach((peak, i) =>
      paintPeak(ctx, peak, width, height, i + 1, [
        '#2f4672',
        '#25395f',
        '#7189b8',
      ])
    );
    const haze = ctx.createLinearGradient(0, height * 0.55, 0, height * 0.85);
    haze.addColorStop(0, 'rgba(70, 100, 150, 0)');
    haze.addColorStop(1, 'rgba(70, 100, 150, 0.55)');
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = haze;
    ctx.fillRect(0, 0, width, height);
    ctx.globalCompositeOperation = 'source-over';
    NEAR_PEAKS.forEach((peak, i) =>
      paintPeak(ctx, peak, width, height, i + 11, [
        '#22355a',
        '#192949',
        '#56709f',
      ])
    );
    ctx.fillStyle = haze;
    ctx.globalAlpha = 0.5;
    ctx.fillRect(0, height * 0.55, width, height * 0.45);
    ctx.globalAlpha = 1;

    const unit = Math.min(width, height);
    ctx.fillStyle = '#142340';
    const pines = Math.ceil(width / (unit * 0.045));
    for (let i = 0; i < pines; i++) {
      if (noise(i + 3) < 0.45) continue;
      const across = (i + noise(i + 60)) / pines;
      paintPine(
        ctx,
        across * width,
        (ridgeTop(across) + 0.012) * height,
        unit * (0.05 + 0.06 * noise(i + 90))
      );
    }
    const snow = ctx.createLinearGradient(0, height * 0.74, 0, height);
    snow.addColorStop(0, '#50699a');
    snow.addColorStop(0.35, '#2b4069');
    snow.addColorStop(1, '#16243f');
    ctx.fillStyle = snow;
    ctx.beginPath();
    ctx.moveTo(0, height);
    for (let i = 0; i <= 60; i++) {
      ctx.lineTo((i / 60) * width, ridgeTop(i / 60) * height);
    }
    ctx.lineTo(width, height);
    ctx.fill();
  });
}

/** The rock of the leader. The top is flat near (0, 0), its nose is right. */
function createCliff(): Part {
  return createPart(-280, -30, 110, 300, 1.8, ctx => {
    const rock = ctx.createLinearGradient(0, -10, 0, 260);
    rock.addColorStop(0, '#22314f');
    rock.addColorStop(1, '#0b1326');
    ctx.fillStyle = rock;
    ctx.beginPath();
    ctx.moveTo(-280, 300);
    ctx.lineTo(-280, -14);
    ctx.lineTo(-190, -12);
    ctx.lineTo(-110, -3);
    ctx.lineTo(-40, 1);
    ctx.lineTo(60, 0);
    ctx.lineTo(96, 5);
    ctx.lineTo(88, 20);
    ctx.lineTo(62, 34);
    ctx.lineTo(50, 62);
    ctx.lineTo(24, 84);
    ctx.lineTo(20, 128);
    ctx.lineTo(-6, 160);
    ctx.lineTo(-2, 210);
    ctx.lineTo(-30, 300);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = '#34476e';
    ctx.globalAlpha = 0.55;
    for (const facet of [
      [96, 5, 40, 14, 62, 34],
      [62, 34, 18, 30, 50, 62],
      [50, 62, 0, 70, 24, 84],
      [24, 84, -16, 96, 20, 128],
      [20, 128, -40, 130, -6, 160],
      [-20, 20, -60, 60, -30, 84],
      [-90, 24, -130, 50, -84, 110],
      [-6, 160, -50, 190, -2, 210],
    ] as const) {
      ctx.beginPath();
      ctx.moveTo(facet[0], facet[1]);
      ctx.lineTo(facet[2], facet[3]);
      ctx.lineTo(facet[4], facet[5]);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#7288b4';
    traceShape(ctx, [
      [-290, -20],
      [-190, -17],
      [-110, -8],
      [-40, -4],
      [50, -5],
      [92, 1],
      [97, 7],
      [80, 10],
      [66, 8],
      [48, 15],
      [30, 8],
      [6, 13],
      [-22, 9],
      [-60, 16],
      [-100, 7],
      [-150, 8],
      [-200, 0],
      [-290, 2],
    ]);
    ctx.fill();
  });
}

const STAR_COUNT = 34;
const FLAKES = 130;

/** Stage 5: a wolf howls on a cliff in front of a huge, dim moon. */
export const createMoonWolf: SceneFactory = ({ accent }) => {
  const moon = createMoon();
  const halo = createGlow('#5f7fc0', 256);
  const cloud = createGlow('#1f335c');
  const puff = createGlow('#dbe8ff', 64);
  const star = createTwinkle(accent);
  const cliff = createCliff();
  const head = createHead();
  const leader = createSitter(head);
  const look = createWalkerLook(head);
  const walkers = [
    { wolf: createWalker(look), from: 0.1, start: 170, size: 1, howl: 6 },
    { wolf: createWalker(look), from: 0.45, start: 20, size: 0.86, howl: 1.5 },
    { wolf: createWalker(look), from: 0.78, start: 330, size: 0.94, howl: 9 },
  ].map(walker => ({
    ...walker,
    way: new Crossing(walker.start, 90, 2, walker.from > 0.7 ? -1 : 1),
  }));
  const stars = fill(STAR_COUNT, i => ({
    x: Math.random(),
    y: random(0, 0.42),
    size: random(0.012, 0.03),
    phase: random(0, TAU),
    from: i < 12 ? 0 : 0.6,
  }));
  const flakes = fill(FLAKES, () => ({
    x: Math.random(),
    y: Math.random(),
    size: random(0.5, 1),
    phase: random(0, TAU),
  }));
  let land: Sprite | null = null;

  return {
    resize(width, height) {
      land = width > 0 && height > 0 ? paintLand(width, height) : null;
    },
    update({ dt, time, width, minSide }) {
      for (const { way, size, howl } of walkers) {
        const span = width / (minSide * 0.00078 * size);
        const pace = 26 * (1 - howlAt(time + howl));
        way.update(pace * dt, dt, span);
      }
    },
    draw(ctx, { width, height, minSide, time, energy, crowd, alpha }) {
      const scale = minSide * 0.00205;
      const wolfX = width - Math.min(width * 0.33, minSide * 0.5);
      const wolfY = height * 0.8;
      const moonX = wolfX - minSide * 0.13;
      const moonY = height * 0.8 - minSide * 0.27;
      const north = reveal(crowd, 0.6, 1);
      for (const { x, y, size, phase, from } of stars) {
        const shown = from === 0 ? 1 : north;
        // The moon is not opaque, so a star behind it would shine through.
        const hidden =
          Math.hypot(x * width - moonX, y * height - moonY) < minSide * 0.44;
        if (shown < 0.01 || hidden) continue;
        setAlpha(
          ctx,
          (0.4 + 0.25 * Math.sin(time * 1.4 + phase)) * shown * alpha
        );
        drawCentred(ctx, star, x * width, y * height, size * minSide);
      }

      setAlpha(ctx, (0.32 + 0.08 * energy) * alpha);
      drawCentred(ctx, halo, moonX, moonY, minSide * 1.7);
      setAlpha(ctx, 0.62 * alpha);
      drawCentred(ctx, moon, moonX, moonY, minSide * 0.86);

      for (let i = 0; i < 6; i++) {
        const across = fract(time * 0.007 * (1 + (i % 3) * 0.4) + i * 0.41);
        setAlpha(ctx, (i < 3 ? 0.85 : 0.3) * alpha);
        drawCentred(
          ctx,
          cloud,
          (across * 1.8 - 0.4) * width,
          i < 3
            ? moonY + minSide * (0.13 * i - 0.24)
            : height * (0.12 + 0.1 * (i - 3)),
          minSide * (0.9 + 0.12 * i),
          minSide * (0.1 + 0.03 * (i % 2))
        );
      }

      setAlpha(ctx, solid(alpha));
      if (land) ctx.drawImage(land, 0, 0, width, height);

      for (const { wolf, way, from, size, howl: shift } of walkers) {
        const shown = reveal(crowd, from, from + 0.22);
        if (shown < 0.01) continue;
        const unit = minSide * 0.00078 * size;
        const x = way.x(width / unit) * unit;
        const howl = howlAt(time + shift);
        wolf.pose(way.travelled / cycleLength(TROT), 1 - howl, howl, time);
        wolf.draw(
          ctx,
          x,
          (ridgeTop(x / width) + 0.004) * height,
          unit,
          shown * alpha,
          way.direction
        );
      }

      const howl = howlAt(time);
      leader.pose(time, howl);
      ctx.save();
      ctx.translate(wolfX, wolfY);
      ctx.scale(-scale, scale);
      setAlpha(ctx, solid(alpha));
      drawPart(ctx, cliff);
      ctx.restore();
      leader.draw(ctx, wolfX, wolfY, scale, solid(alpha), -1);

      // The nose of the raised head, from the pose of the leader.
      for (let i = 0; i < 7; i++) {
        const age = fract(time * 0.42 + i / 7);
        const strength = howl * Math.sin(Math.PI * age) * 0.2;
        if (strength < 0.01) continue;
        const drift = Math.sin(i * 2.4) * 10 * age;
        drawCentredWith(
          ctx,
          puff,
          wolfX - (50 + age * 46 + drift) * scale,
          wolfY - (152 + age * 52) * scale,
          (12 + 46 * age) * scale,
          strength * alpha
        );
      }

      ctx.fillStyle = '#c9d9f7';
      const count = 60 + 70 * crowd;
      const bands = [
        { radius: 0.0022, pace: 0.045, alpha: 0.4 },
        { radius: 0.0035, pace: 0.07, alpha: 0.42 },
        { radius: 0.0052, pace: 0.1, alpha: 0.34 },
      ];
      bands.forEach((band, layer) => {
        setAlpha(ctx, band.alpha * alpha);
        ctx.beginPath();
        for (let i = layer; i < count; i += 3) {
          const { x, y, size, phase } = flakes[i % FLAKES]!;
          const fall = fract(y + time * band.pace * (0.8 + 0.4 * size));
          const sway = 0.02 * Math.sin(time * 0.9 + phase);
          const left = fract(x - time * band.pace * 0.35 + sway) * width;
          const top = (fall * 1.04 - 0.02) * height;
          const radius = band.radius * size * minSide;
          ctx.moveTo(left + radius, top);
          ctx.arc(left, top, radius, 0, TAU);
        }
        ctx.fill();
      });
    },
  };
};

function drawCentredWith(
  ctx: CanvasRenderingContext2D,
  sprite: Sprite,
  x: number,
  y: number,
  size: number,
  alpha: number
): void {
  setAlpha(ctx, alpha);
  drawCentred(ctx, sprite, x, y, size);
}
