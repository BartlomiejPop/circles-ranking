import { pixelRatio } from '../../pixelRatio';
import {
  createGlow,
  createTwinkle,
  drawCentred,
  setAlpha,
  type Sprite,
} from '../canvas';
import { clamp, fill, fract, lerp, random, smoothstep, TAU } from '../math';
import { withAlpha } from '../palette';
import { PoseTimer } from '../poseTimer';
import type { SceneFactory, SceneFrame } from '../types';
import { paintPicture } from './finaleShared';
import { addBlob, addLimb, inSpace, type Point, solid } from './lateShared';
import { type LegShape, noise, reveal, solveLeg } from './midShared';

type Ctx = CanvasRenderingContext2D;

const MAGENTA = '#ff5cf0';
const VIOLET = '#9a4dff';
const CYAN = '#4df0ff';

// ------------------------------------------------------------- The skeleton
// The panther looks to the right. Its middle is x = 0 and the ground is y = 0.

/** Joints from the hip or the shoulder to the paw. */
interface Leg {
  joints: Point[];
  /** Turn of the paw. 0 is flat on the ground. */
  toe: number;
}

interface Skeleton {
  hip: Point;
  shoulder: Point;
  /** How high the back bends up between the two. */
  arch: number;
  head: Point;
  headTurn: number;
  tail: Point[];
  /** Near hind, near front, far hind, far front. */
  legs: Leg[];
  /** Height of the lowest paw above the ground. */
  air: number;
}

/** One moment of the gallop. Angles in degrees: 0 is down, plus is ahead. */
interface Stride {
  hind: readonly [number, number, number];
  front: readonly [number, number, number];
  length: number;
  arch: number;
  /** Minus is nose up. */
  pitch: number;
  air: number;
}

const GALLOP: readonly Stride[] = [
  // Stretched, in the air.
  {
    hind: [-42, -78, -66],
    front: [58, 80, 74],
    length: 130,
    arch: -4,
    pitch: -3,
    air: 13,
  },
  // The front paws land, the hind legs fold.
  {
    hind: [-8, -98, -72],
    front: [22, 24, 14],
    length: 124,
    arch: 2,
    pitch: 5,
    air: 0,
  },
  // The front legs pull, the hind legs swing ahead.
  {
    hind: [48, -52, -14],
    front: [-34, -30, -22],
    length: 108,
    arch: 11,
    pitch: 5,
    air: 0,
  },
  // Gathered, in the air.
  {
    hind: [84, 8, 48],
    front: [-46, -62, -92],
    length: 94,
    arch: 18,
    pitch: 0,
    air: 9,
  },
  // The hind paws land, the front legs fold.
  {
    hind: [66, -8, 20],
    front: [-22, 48, -34],
    length: 102,
    arch: 11,
    pitch: -5,
    air: 0,
  },
  // The push.
  {
    hind: [14, -44, -24],
    front: [32, 92, 34],
    length: 120,
    arch: 0,
    pitch: -10,
    air: 0,
  },
];

const HIND = [38, 37, 25] as const;
const FRONT = [30, 36, 15] as const;
const FAR_LAG = 0.075;

/** A smooth way through the values of the six moments, without an end. */
function overStride(phase: number, pick: (stride: Stride) => number): number {
  const count = GALLOP.length;
  const at = fract(phase) * count;
  const index = Math.floor(at);
  const t = at - index;
  const value = (i: number) => pick(GALLOP[(i + count) % count] as Stride);
  const [a, b, c, d] = [-1, 0, 1, 2].map(i => value(index + i)) as [
    number,
    number,
    number,
    number,
  ];
  return (
    0.5 *
    (2 * b +
      (c - a) * t +
      (2 * a - 5 * b + 4 * c - d) * t * t +
      (3 * b - a - 3 * c + d) * t * t * t)
  );
}

function gallopLeg(root: Point, isHind: boolean, phase: number): Leg {
  const lengths = isHind ? HIND : FRONT;
  const joints: Point[] = [root];
  let [x, y] = root;
  let angle = 0;
  lengths.forEach((length, i) => {
    angle =
      (overStride(phase, s => (isHind ? s.hind : s.front)[i] as number) * TAU) /
      360;
    x += Math.sin(angle) * length;
    y += Math.cos(angle) * length;
    joints.push([x, y]);
  });
  return { joints, toe: angle < 0 ? -angle * 1.15 : -angle * 0.35 };
}

function tailFrom(
  hip: Point,
  start: number,
  curl: number,
  sway: number,
  time: number
): Point[] {
  const joints: Point[] = [];
  let x = hip[0] - 15;
  let y = hip[1] - 5;
  let angle = Math.PI - start;
  for (let i = 0; i < 9; i++) {
    joints.push([x, y]);
    const loose = i / 8;
    const bend = angle + sway * loose * Math.sin(time - i * 0.62);
    x += Math.cos(bend) * 16;
    y += Math.sin(bend) * 16;
    angle += curl * (0.4 + loose);
  }
  return joints;
}

const pawY = (leg: Leg): number => leg.joints[3]?.[1] ?? 0;

function gallop(phase: number): Skeleton {
  const length = overStride(phase, s => s.length);
  const pitch = (overStride(phase, s => s.pitch) * TAU) / 360;
  const half = length / 2;
  const hipY = -Math.sin(pitch) * half;
  const shoulderY = Math.sin(pitch) * half + 4;
  const roots: Point[] = [
    [-half, hipY],
    [half, shoulderY + 6],
    [-half + 7, hipY],
    [half + 6, shoulderY + 5],
  ];
  const legs = roots.map((root, i) =>
    gallopLeg(root, i % 2 === 0, phase + (i > 1 ? FAR_LAG : 0))
  );
  // The lowest paw finds the ground, so that no paw goes through the glass.
  const drop = -Math.max(...legs.map(pawY)) - 3;
  for (const leg of legs) {
    leg.joints = leg.joints.map(([x, y]): Point => [x, y + drop]);
  }
  const hip: Point = [-half, hipY + drop];
  return {
    hip,
    shoulder: [half, shoulderY + drop],
    arch: overStride(phase, s => s.arch),
    // The eyes of a cat stay level while its body works.
    head: [half + 54, shoulderY * 0.45 + drop - 15],
    headTurn: 0.1 + pitch * 0.3,
    tail: tailFrom(hip, -0.02, 0.12, 0.55, phase * TAU),
    legs,
    air: Math.max(
      overStride(phase, s => s.air),
      0
    ),
  };
}

const PROWL_STRIDE = 58;
const PROWL_DUTY = 0.68;
/** Units over the ground for one step cycle. */
const PROWL_CYCLE = PROWL_STRIDE / PROWL_DUTY;

/** A low, slow walk. `walk` 0 stands and 1 walks. */
function prowl(phase: number, walk: number, time: number): Skeleton {
  const sway = Math.sin(phase * TAU * 2) * 1.2 * walk;
  const roll = Math.sin(phase * TAU) * 3 * walk;
  const hip: Point = [-60, -70 + sway];
  const shoulder: Point = [56, -67 - sway];
  const legs = [0, 0.75, 0.5, 0.25].map((offset, i): Leg => {
    const isHind = i % 2 === 0;
    const far = i > 1;
    const lengths = isHind ? HIND : FRONT;
    const shape: LegShape = {
      x: (isHind ? -60 : 56) + (far ? 8 : 0),
      y: isHind ? hip[1] : shoulder[1] + 4 + (far ? -roll : roll),
      upper: lengths[0],
      lower: lengths[1],
      foot: lengths[2],
      bend: isHind ? 1 : -1,
      widths: [0, 0, 0, 0],
    };
    const cycle = fract(phase + offset);
    const swing = Math.max((cycle - PROWL_DUTY) / (1 - PROWL_DUTY), 0);
    const along =
      swing > 0 ? smoothstep(swing) - 0.5 : 0.5 - cycle / PROWL_DUTY;
    const up = Math.sin(Math.PI * swing) * walk;
    // The planted paws keep their place when the cat stops.
    const tilt = isHind ? 0.12 + up * 0.7 - along * 0.4 : -0.05 - up * 1.1;
    return {
      joints: solveLeg(
        shape,
        shape.x + (isHind ? -6 : 4) + along * PROWL_STRIDE,
        -3 - up * 13,
        tilt
      ).map(([x, y]): Point => [x, y]),
      toe: up * 0.7,
    };
  });
  return {
    hip,
    shoulder,
    arch: 1,
    head: [109, -76 + sway + 2 * Math.sin(time * 0.8)],
    headTurn: 0.16 + 0.1 * Math.sin(time * 0.55),
    tail: tailFrom(hip, 0.75, 0.21, 0.55, time * 1.7),
    legs,
    air: 0,
  };
}

// ----------------------------------------------------------------- The body

const BOX = { left: -215, top: -160, right: 190, bottom: 14 } as const;
const BOX_WIDTH = BOX.right - BOX.left;
const BOX_HEIGHT = BOX.bottom - BOX.top;
const HIND_WIDTHS = [46, 27, 12, 10] as const;
const FRONT_WIDTHS = [34, 20, 13, 11] as const;
const TAIL_WIDTHS = [25, 15, 11.5, 9.8, 9, 8.6, 8.2, 7.4, 4] as const;

const HEAD: readonly Point[] = [
  [-20, -14],
  [-9, -20],
  [4, -19],
  [13, -14],
  [20, -9],
  [28, -7],
  [32, -2],
  [31, 5],
  [27, 11],
  [16, 15],
  [3, 18],
  [-14, 18],
];
const NEAR_EAR: readonly Point[] = [
  [-13, -13],
  [-15, -23],
  [-10, -29],
  [-3, -26],
  [2, -15],
];
const FAR_EAR: readonly Point[] = [
  [0, -15],
  [1, -23],
  [6, -27],
  [10, -22],
  [11, -13],
];

function addPaw(ctx: Ctx, leg: Leg): void {
  inSpace(ctx, leg.joints[3] as Point, leg.toe, 1, () =>
    addBlob(ctx, [
      [-6, -5],
      [2, -8],
      [11, -5],
      [15, 0],
      [12, 3.4],
      [-3, 3.4],
    ])
  );
}

function addLeg(ctx: Ctx, leg: Leg, isHind: boolean): void {
  addLimb(ctx, leg.joints, isHind ? HIND_WIDTHS : FRONT_WIDTHS);
  addPaw(ctx, leg);
}

/** A point on the back line: 0 is the hip and 1 is the shoulder. */
function spineAt({ hip, shoulder, arch }: Skeleton, t: number): Point {
  return [
    lerp(hip[0], shoulder[0], t),
    lerp(hip[1], shoulder[1], t) - arch * Math.sin(Math.PI * clamp(t, 0, 1)),
  ];
}

/** A lock of fur that lies back. `fall` is its slope: plus points down. */
function addTuft(
  ctx: Ctx,
  x: number,
  y: number,
  size: number,
  fall: number
): void {
  addBlob(ctx, [
    [x + size * 0.7, y - size * 0.35, 1],
    [x - size, y + size * fall, 1],
    [x - size * 0.5, y - size * 0.45, 1],
  ]);
}

function addTorso(ctx: Ctx, bones: Skeleton): void {
  const { hip, shoulder, head } = bones;
  const [headX, headY] = head;
  const back: Point[] = [
    [hip[0] - 23, hip[1] - 4],
    [hip[0] - 4, hip[1] + 1],
    spineAt(bones, 0.32),
    spineAt(bones, 0.62),
    [shoulder[0] - 4, shoulder[1] + 3],
    [shoulder[0] + 18, shoulder[1] - 1],
    [lerp(shoulder[0], headX, 0.62), lerp(shoulder[1], headY, 0.62)],
    [headX - 8, headY],
  ];
  addLimb(ctx, back, [20, 48, 43, 47, 56, 48, 37, 29]);
  addLimb(ctx, bones.tail, TAIL_WIDTHS);
  const [chestX, chestY] = shoulder;
  addTuft(ctx, chestX + 27, chestY + 18, 8, 0.75);
  addTuft(ctx, chestX + 16, chestY + 25, 9, 0.6);
  addTuft(ctx, chestX + 3, chestY + 29, 8, 0.45);
  for (const [t, down] of [
    [0.7, 24],
    [0.54, 21],
    [0.38, 20],
  ] as const) {
    const [x, y] = spineAt(bones, t);
    addTuft(ctx, x, y + down, 6, 0.35);
  }
  inSpace(ctx, head, bones.headTurn, 1, () => {
    addBlob(ctx, HEAD);
    addBlob(ctx, NEAR_EAR);
    addTuft(ctx, 4, 15, 9, 0.7);
    addTuft(ctx, -5, 16, 10, 0.6);
    addTuft(ctx, -14, -13, 8, -0.35);
  });
}

/** Broken rings in the fur, which only show close to the light. */
function strokeRosettes(ctx: Ctx, bones: Skeleton): void {
  ctx.beginPath();
  for (let i = 0; i < 24; i++) {
    const row = i % 3;
    const t = (Math.floor(i / 3) + row * 0.4 + 0.5 * noise(i + 7)) / 8 - 0.06;
    const [x, y] = spineAt(bones, t);
    const midY = y - 14 + row * 12 + 5 * noise(i);
    const size = 2.6 + 2.4 * noise(i + 40);
    const turn = noise(i + 80) * TAU;
    for (const from of [0, 2.9]) {
      const long = 1.3 + 0.9 * noise(i + from * 9);
      const point = (angle: number, reach: number): [number, number] => [
        x + Math.cos(turn + from + angle) * size * reach * 1.4,
        midY + Math.sin(turn + from + angle) * size * reach,
      ];
      ctx.moveTo(...point(0, 1));
      ctx.quadraticCurveTo(...point(long / 2, 1.35), ...point(long, 1));
    }
  }
  ctx.stroke();
}

interface Inks {
  rim: CanvasGradient;
  farRim: CanvasGradient;
  coat: CanvasGradient;
  /** Light on the near legs. It is gone where they join the body. */
  muscle: CanvasGradient;
}

function createInks(ctx: Ctx): Inks {
  const vertical = (stops: readonly (readonly [number, string])[]) => {
    const gradient = ctx.createLinearGradient(0, -122, 0, 4);
    for (const [at, color] of stops) gradient.addColorStop(at, color);
    return gradient;
  };
  return {
    rim: vertical([
      [0, '#ff8df5'],
      [0.35, MAGENTA],
      [0.62, '#a35cff'],
      [0.85, '#4fb8ff'],
      [1, CYAN],
    ]),
    farRim: vertical([
      [0, '#6a2a90'],
      [0.6, '#4a3aa8'],
      [1, '#2a8aa8'],
    ]),
    coat: vertical([
      [0, '#3a1450'],
      [0.22, '#1c0a2b'],
      [0.5, '#0b0514'],
      [1, '#08101c'],
    ]),
    muscle: vertical([
      [0, withAlpha(MAGENTA, 0)],
      [0.36, withAlpha(MAGENTA, 0.05)],
      [0.62, withAlpha(VIOLET, 0.75)],
      [1, withAlpha(CYAN, 0.9)],
    ]),
  };
}

/** One panther on its own canvas, so that all its parts fade as one. */
class Panther {
  private readonly canvas = document.createElement('canvas');
  private readonly ctx = this.canvas.getContext('2d');
  private readonly timer = new PoseTimer();
  private scale = 1;
  private inks: Inks | null = null;
  bones: Skeleton = gallop(0);
  unit = 1;

  resize(unit: number): void {
    const ratio = pixelRatio();
    this.unit = unit;
    this.timer.reset();
    this.scale = Math.min(unit * ratio, 1000 / BOX_WIDTH);
    this.canvas.width = Math.max(Math.ceil(BOX_WIDTH * this.scale), 1);
    this.canvas.height = Math.max(Math.ceil(BOX_HEIGHT * this.scale), 1);
    this.inks = this.ctx && createInks(this.ctx);
  }

  pose(bones: Skeleton): void {
    const { canvas, ctx, inks, scale } = this;
    if (!ctx || !inks || !this.timer.isDue()) return;
    this.bones = bones;
    const [nearHind, nearFront, farHind, farFront] = bones.legs as [
      Leg,
      Leg,
      Leg,
      Leg,
    ];
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.scale(scale, scale);
    ctx.translate(-BOX.left, -BOX.top);

    ctx.beginPath();
    addLeg(ctx, farHind, true);
    addLeg(ctx, farFront, false);
    inSpace(ctx, bones.head, bones.headTurn, 1, () => addBlob(ctx, FAR_EAR));
    ctx.strokeStyle = inks.farRim;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#07040d';
    ctx.fill();

    const trace = (): void => {
      ctx.beginPath();
      addTorso(ctx, bones);
      addLeg(ctx, nearHind, true);
      addLeg(ctx, nearFront, false);
    };
    trace();
    // The fill hides the inner half of each line and all lines inside.
    ctx.strokeStyle = inks.rim;
    ctx.globalAlpha = 0.22;
    ctx.lineWidth = 7;
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.fillStyle = inks.rim;
    ctx.fill();
    // Moved from the light: the line is thick on the back, thin below.
    ctx.translate(0.5, 0.9);
    trace();
    ctx.fillStyle = inks.coat;
    ctx.fill();
    ctx.translate(-0.5, -0.9);

    ctx.globalCompositeOperation = 'source-atop';
    ctx.strokeStyle = '#c06cff';
    ctx.lineWidth = 2;
    ctx.globalAlpha = 0.17;
    strokeRosettes(ctx, bones);
    ctx.globalAlpha = 0.5;
    ctx.strokeStyle = inks.muscle;
    ctx.lineWidth = 2;
    ctx.beginPath();
    addLimb(ctx, nearHind.joints, HIND_WIDTHS);
    addLimb(ctx, nearFront.joints, FRONT_WIDTHS);
    ctx.stroke();
    // The end of the leg must not draw a line through the paw.
    ctx.globalAlpha = 1;
    ctx.fillStyle = inks.coat;
    ctx.beginPath();
    addPaw(ctx, nearHind);
    addPaw(ctx, nearFront);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    this.paintFace(ctx);
    ctx.restore();
  }

  private paintFace(ctx: Ctx): void {
    const { head, headTurn } = this.bones;
    inSpace(ctx, head, headTurn, 1, () => {
      ctx.strokeStyle = '#b45cff';
      ctx.lineWidth = 1.1;
      ctx.globalAlpha = 0.6;
      ctx.beginPath();
      ctx.moveTo(31, 4);
      ctx.quadraticCurveTo(24, 9, 14, 7);
      ctx.moveTo(27, -5);
      ctx.quadraticCurveTo(28, -1, 32, -1);
      ctx.moveTo(-9, -14);
      ctx.quadraticCurveTo(-10, -21, -7, -23);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#d8fdff';
      ctx.beginPath();
      ctx.moveTo(6, -7.5);
      ctx.quadraticCurveTo(12, -8.5, 16, -4);
      ctx.quadraticCurveTo(10, -3.6, 6, -7.5);
      ctx.fill();
    });
  }

  draw(
    ctx: Ctx,
    x: number,
    y: number,
    alpha: number,
    facing = 1,
    tilt = 0
  ): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(this.unit * facing, this.unit);
    ctx.rotate(tilt);
    setAlpha(ctx, alpha);
    ctx.drawImage(this.canvas, BOX.left, BOX.top, BOX_WIDTH, BOX_HEIGHT);
    ctx.restore();
  }
}

// ----------------------------------------------------------------- The void

/** Glass seen from a little above: a flat top and broken ends below. */
const SLAB = { width: 240, height: 84, top: 16 } as const;

function createSlab(): Sprite {
  const { width, height, top } = SLAB;
  return paintPicture(width, height, 2, 0, top, ctx => {
    const cuts = fill(8, i => ({
      x: lerp(12, width - 12, i / 7) + (i % 7 === 0 ? 0 : random(-9, 9)),
      y: 9 + 44 * Math.sin((Math.PI * (i + 0.4)) / 7.8) * random(0.45, 1),
    }));
    const traceTop = (): void => {
      ctx.beginPath();
      ctx.moveTo(4, 3);
      ctx.lineTo(30, -9);
      ctx.lineTo(width - 40, -10);
      ctx.lineTo(width - 4, 1);
      ctx.lineTo(width - 20, 8);
      ctx.lineTo(14, 9);
      ctx.closePath();
    };
    const under = ctx.createLinearGradient(0, 0, 0, 58);
    under.addColorStop(0, '#1d0a30');
    under.addColorStop(1, '#05030b');
    ctx.fillStyle = under;
    ctx.beginPath();
    ctx.moveTo(4, 3);
    for (const { x, y } of cuts) ctx.lineTo(x, y);
    ctx.lineTo(width - 4, 1);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = CYAN;
    ctx.globalAlpha = 0.3;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.strokeStyle = VIOLET;
    ctx.globalAlpha = 0.35;
    ctx.beginPath();
    for (const { x, y } of cuts.slice(1, -1)) {
      ctx.moveTo(x, y);
      ctx.lineTo(x + random(-16, 16), 9);
    }
    ctx.stroke();

    ctx.globalAlpha = 1;
    const face = ctx.createLinearGradient(0, 0, width, 0);
    face.addColorStop(0, '#12071f');
    face.addColorStop(0.4, '#3a1556');
    face.addColorStop(0.55, '#1a0b2c');
    face.addColorStop(1, '#0c1626');
    ctx.fillStyle = face;
    traceTop();
    ctx.fill();
    const edge = ctx.createLinearGradient(0, 0, width, 0);
    edge.addColorStop(0, withAlpha(MAGENTA, 0.25));
    edge.addColorStop(0.35, withAlpha(MAGENTA, 0.95));
    edge.addColorStop(0.7, withAlpha(VIOLET, 0.7));
    edge.addColorStop(1, withAlpha(CYAN, 0.6));
    ctx.strokeStyle = edge;
    ctx.lineWidth = 1.3;
    ctx.stroke();
  });
}

function createSplinter(): Sprite {
  return paintPicture(80, 80, 2, 40, 40, ctx => {
    const points = fill(5, i => {
      const angle = (i / 5) * TAU + random(-0.35, 0.35);
      const reach = random(18, 34);
      return [
        Math.cos(angle) * reach * 0.5,
        Math.sin(angle) * reach * 1.1,
      ] as const;
    });
    const glass = ctx.createLinearGradient(-20, -34, 20, 34);
    glass.addColorStop(0, '#34124c');
    glass.addColorStop(0.5, '#0b0514');
    glass.addColorStop(1, '#0d2032');
    ctx.fillStyle = glass;
    ctx.beginPath();
    for (const [x, y] of points) ctx.lineTo(x, y);
    ctx.closePath();
    ctx.fill();
    const edge = ctx.createLinearGradient(-20, -34, 20, 34);
    edge.addColorStop(0, MAGENTA);
    edge.addColorStop(0.55, withAlpha(VIOLET, 0.25));
    edge.addColorStop(1, withAlpha(CYAN, 0.8));
    ctx.strokeStyle = edge;
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.globalAlpha = 0.4;
    ctx.beginPath();
    for (const [x, y] of points) {
      ctx.moveTo(3, -4);
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  });
}

const CRACK = { width: 220, height: 460 } as const;

/** A tear in the dark. Violet light is on the other side. */
function createCrack(): Sprite {
  const { width, height } = CRACK;
  return paintPicture(width, height, 1.5, width / 2, 0, ctx => {
    const count = 15;
    let x = 0;
    const line = fill(count + 1, i => {
      const t = i / count;
      x = x * 0.8 + random(-24, 24);
      return {
        x,
        y: 24 + t * (height - 48),
        left: 15 * Math.sin(Math.PI * t) ** 0.8 * random(0.35, 1),
        right: 15 * Math.sin(Math.PI * t) ** 0.8 * random(0.35, 1),
      };
    });
    ctx.globalCompositeOperation = 'lighter';
    const haze = createGlow('#7a2cff', 128);
    ctx.globalAlpha = 0.1;
    for (const spot of line.slice(1, -1)) {
      drawCentred(ctx, haze, spot.x * 0.8, spot.y, 124, 130);
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    // Thin side cracks run out from the tear.
    ctx.strokeStyle = VIOLET;
    ctx.lineWidth = 1.1;
    for (let i = 2; i < count - 1; i++) {
      const spot = line[i];
      if (!spot) continue;
      const side = i % 2 ? 1 : -1;
      const reach = random(18, 58);
      ctx.globalAlpha = random(0.25, 0.6);
      ctx.beginPath();
      ctx.moveTo(spot.x, spot.y);
      ctx.lineTo(spot.x + side * reach * 0.5, spot.y + random(-14, 6));
      ctx.lineTo(spot.x + side * reach, spot.y + random(-6, 28));
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    const light = ctx.createLinearGradient(0, 0, 0, height);
    light.addColorStop(0, '#3a1480');
    light.addColorStop(0.35, '#a04dff');
    light.addColorStop(0.6, '#d06cf0');
    light.addColorStop(1, '#2b2a9a');
    ctx.fillStyle = light;
    ctx.beginPath();
    for (const spot of line) ctx.lineTo(spot.x - spot.left, spot.y);
    for (const spot of [...line].reverse()) {
      ctx.lineTo(spot.x + spot.right, spot.y);
    }
    ctx.closePath();
    ctx.fill();
    // The thickness of the dark wall: one side of the tear is in shadow.
    ctx.fillStyle = '#1a0838';
    ctx.beginPath();
    for (const spot of line) ctx.lineTo(spot.x - spot.left, spot.y);
    for (const spot of [...line].reverse()) {
      ctx.lineTo(spot.x - spot.left * 0.25, spot.y + 5);
    }
    ctx.closePath();
    ctx.fill();
  });
}

function createStreak(color: string): Sprite {
  return paintPicture(256, 16, 1, 0, 8, ctx => {
    const light = ctx.createLinearGradient(0, 0, 256, 0);
    light.addColorStop(0, withAlpha(color, 1));
    light.addColorStop(0.12, withAlpha(color, 0.8));
    light.addColorStop(1, withAlpha(color, 0));
    ctx.fillStyle = light;
    for (let i = 0; i < 5; i++) {
      const half = 0.8 + i * 1.6;
      ctx.globalAlpha = 0.34 - i * 0.055;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(24, -half, 256, 0);
      ctx.quadraticCurveTo(24, half, 0, 0);
      ctx.fill();
    }
  });
}

const CRACKS = [
  { paint: 0, x: 0.14, y: 0.2, size: 0.5, turn: 0.35, after: -1, alpha: 0.62 },
  { paint: 1, x: 0.9, y: 0.48, size: 0.5, turn: -0.2, after: -1, alpha: 0.5 },
  { paint: 2, x: 0.66, y: 0.06, size: 0.4, turn: 1.1, after: 0.3, alpha: 0.5 },
  { paint: 1, x: 0.06, y: 0.72, size: 0.42, turn: 2.9, after: 0.6, alpha: 0.5 },
] as const;

const TILT = -0.2;
const GALLOP_PACE = 0.95;
/** The path moves one slab in each gallop cycle: each flight crosses a gap. */
const SLAB_STEP = 290;
const GAP_AT = 262;
const TRAIL_STEPS = 11;
const TRAIL_REACH = 0.32;
const LEAP_EVERY = 7;
const LEAP_START = 0.9;
const LEAP_SECONDS = 1.5;
const DUST = 34;

/** Level 17: a black panther at the edge of space, seen by its light only. */
export const createVoidPanther: SceneFactory = palette => {
  const cracks = fill(3, createCrack);
  const slabs = fill(4, createSlab);
  const splinters = fill(4, createSplinter);
  const streakSprites = [palette.accent, VIOLET, palette.accentAlt].map(
    createStreak
  );
  const violet = createGlow('#8a2be0');
  const cyan = createGlow(palette.accentAlt, 64);
  const pink = createGlow(palette.accent, 64);
  const spark = createTwinkle(palette.accentAlt);

  const runner = new Panther();
  const rival = new Panther();
  const prowler = new Panther();
  const leaper = new Panther();

  const streaks = fill(34, i => ({
    lane: (i + random(0.1, 0.9)) / 34,
    offset: Math.random(),
    depth: random(0.35, 1),
    tint: i % 3,
  }));
  const pieces = fill(15, i => ({
    x: Math.random(),
    y: (i + random(0.2, 0.8)) / 15,
    depth: random(0.3, 1),
    spin: random(-0.35, 0.35),
    turn: random(0, TAU),
  }));
  const stars = fill(70, () => ({
    x: Math.random(),
    y: Math.random() * 0.8,
    size: random(0.6, 1.6),
  }));
  const dust = fill(DUST, () => ({
    angle: random(-Math.PI * 0.95, -0.05),
    reach: random(0.25, 1),
    size: random(0.5, 1),
    delay: random(0, 0.12),
  }));

  /** The trail light in the units of a panther: gone far behind it. */
  let trailInk: CanvasGradient | null = null;
  let trailCtx: Ctx | null = null;

  function trailStyle(ctx: Ctx): CanvasGradient {
    if (!trailInk || trailCtx !== ctx) {
      trailInk = ctx.createLinearGradient(130, 0, -300, 0);
      trailInk.addColorStop(0, withAlpha(palette.accentAlt, 0.75));
      trailInk.addColorStop(0.35, withAlpha('#8f7bff', 0.6));
      trailInk.addColorStop(0.7, withAlpha(palette.accent, 0.3));
      trailInk.addColorStop(1, withAlpha(palette.accent, 0));
      trailCtx = ctx;
    }
    return trailInk;
  }

  function drawVoid(ctx: Ctx, frame: SceneFrame): void {
    const { width, height, time, alpha, crowd, energy } = frame;
    ctx.fillStyle = '#d9c8ff';
    for (let group = 0; group < 2; group++) {
      setAlpha(ctx, (0.28 + 0.12 * Math.sin(time * 0.8 + group * 3)) * alpha);
      for (let i = group; i < stars.length; i += 2) {
        const star = stars[i];
        if (star) {
          ctx.fillRect(star.x * width, star.y * height, star.size, star.size);
        }
      }
    }
    CRACKS.forEach((crack, i) => {
      const shown =
        crack.after < 0 ? 1 : reveal(crowd, crack.after - 0.1, crack.after);
      const sprite = cracks[crack.paint];
      if (!sprite || shown <= 0) return;
      const tall = crack.size * height;
      ctx.save();
      ctx.translate(
        crack.x * width + 5 * Math.sin(time * 0.2 + i),
        crack.y * height + 5 * Math.cos(time * 0.17 + i)
      );
      ctx.rotate(crack.turn);
      const breath = 0.88 + 0.12 * Math.sin(time * 0.6 + i * 2);
      setAlpha(ctx, crack.alpha * breath * (1 + 0.2 * energy) * shown * alpha);
      const wide = (tall * CRACK.width) / CRACK.height;
      drawCentred(ctx, sprite, 0, 0, wide, tall);
      ctx.restore();
    });
  }

  function drawStreaks(ctx: Ctx, frame: SceneFrame): void {
    const { width, height, minSide, time, alpha, crowd, energy } = frame;
    const span = Math.hypot(width, height);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.translate(width / 2, height / 2);
    ctx.rotate(TILT);
    streaks.forEach(({ lane, offset, depth, tint }, i) => {
      const shown =
        i % 2 === 0 ? 1 : reveal(crowd, 0.05 + i * 0.02, 0.3 + i * 0.02);
      const sprite = streakSprites[tint];
      if (!sprite || shown <= 0) return;
      const length = minSide * (0.35 + 0.85 * depth);
      const way = fract(offset - time * (0.1 + 0.22 * depth));
      const x = way * (span + length) - span / 2 - length;
      // Weaker in the middle, where the target is.
      const quiet = 0.45 + 0.55 * Math.min(Math.abs(lane - 0.5) * 3, 1);
      setAlpha(
        ctx,
        (0.2 + 0.3 * depth) * quiet * (1 + 0.3 * energy) * shown * alpha
      );
      const thick = 5 + 9 * depth;
      ctx.drawImage(sprite, x, (lane - 0.5) * span - thick / 2, length, thick);
    });
    ctx.restore();
  }

  function drawPieces(ctx: Ctx, frame: SceneFrame): void {
    const { width, height, minSide, time, alpha, crowd } = frame;
    pieces.forEach(({ x, y, depth, spin, turn }, i) => {
      const shown =
        i % 2 === 0 ? 1 : reveal(crowd, 0.1 + i * 0.03, 0.3 + i * 0.03);
      const sprite = splinters[i % splinters.length];
      if (!sprite || shown <= 0) return;
      const size = minSide * (0.05 + 0.13 * depth);
      const way = fract(x - time * (0.012 + 0.04 * depth));
      ctx.save();
      ctx.translate(
        way * (width + size * 2) - size,
        y * height + 8 * depth * Math.sin(time * 0.7 + i)
      );
      ctx.rotate(turn + time * spin);
      setAlpha(ctx, (0.35 + 0.4 * depth) * shown * alpha);
      drawCentred(ctx, sprite, 0, 0, size);
      ctx.restore();
    });
  }

  function drawSlab(
    ctx: Ctx,
    index: number,
    x: number,
    y: number,
    wide: number,
    tall: number,
    alpha: number
  ): void {
    const sprite = slabs[((index % 4) + 4) % 4];
    if (!sprite) return;
    setAlpha(ctx, alpha);
    const unit = tall / SLAB.height;
    ctx.drawImage(sprite, x, y - SLAB.top * unit, wide, tall);
  }

  /** The broken path below a panther that runs at `x`. */
  function drawPath(
    ctx: Ctx,
    frame: SceneFrame,
    x: number,
    y: number,
    unit: number,
    phase: number,
    alpha: number
  ): void {
    const step = SLAB_STEP * unit;
    const wide = 262 * unit;
    const lap = Math.floor(phase);
    const gap = x + (GAP_AT - (phase - lap) * SLAB_STEP) * unit;
    const first = -Math.ceil(gap / step) - 1;
    const last = Math.ceil((frame.width - gap) / step);
    for (let i = first; i <= last; i++) {
      const left = gap + 14 * unit + i * step;
      if (left > frame.width || left + wide < 0) continue;
      const under = left < x + 90 * unit && left + wide > x - 60 * unit;
      const float = Math.sin(frame.time * 1.1 + (i + lap) * 2.1);
      drawSlab(
        ctx,
        i + lap,
        left,
        y + (under ? 0 : float * 5 * unit),
        wide,
        SLAB.height * unit,
        alpha
      );
    }
  }

  /** Light that stays in the air behind the paws and the tip of the tail. */
  function drawTrails(
    ctx: Ctx,
    x: number,
    y: number,
    unit: number,
    phase: number,
    limbs: readonly number[],
    alpha: number
  ): void {
    const past = fill(TRAIL_STEPS, i => {
      const back = (i / (TRAIL_STEPS - 1)) * TRAIL_REACH;
      return { bones: gallop(phase - back), shift: -back * SLAB_STEP * 2.1 };
    });
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.translate(x, y);
    ctx.scale(unit, unit);
    ctx.fillStyle = trailStyle(ctx);
    for (const limb of limbs) {
      const line = past.map(({ bones, shift }): Point => {
        const joints = limb < 0 ? bones.tail : bones.legs[limb]?.joints;
        const [px, py] = joints?.at(-1) ?? [0, 0];
        return [px + shift, py - bones.air];
      });
      for (const [thick, strength] of [
        [9, 0.28],
        [3, 0.8],
      ] as const) {
        ctx.beginPath();
        addLimb(
          ctx,
          line,
          line.map((_, i) => thick * (1 - i / (TRAIL_STEPS - 1)))
        );
        setAlpha(ctx, strength * alpha);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawEye(
    ctx: Ctx,
    panther: Panther,
    x: number,
    y: number,
    facing: number,
    streak: number,
    alpha: number
  ): void {
    const { unit, bones } = panther;
    const eyeX = x + (bones.head[0] + 11) * unit * facing;
    const eyeY = y + (bones.head[1] - 5) * unit;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    setAlpha(ctx, 0.75 * alpha);
    drawCentred(ctx, cyan, eyeX, eyeY, 30 * unit, 20 * unit);
    const light = streakSprites[2];
    if (light && streak > 0) {
      setAlpha(ctx, 0.8 * alpha);
      ctx.translate(eyeX, eyeY);
      ctx.scale(-facing, 1);
      ctx.drawImage(light, 0, -3 * unit, streak * unit, 6 * unit);
    }
    ctx.restore();
  }

  function drawRunner(
    ctx: Ctx,
    panther: Panther,
    x: number,
    ground: number,
    phase: number,
    limbs: readonly number[],
    alpha: number
  ): void {
    const { unit, bones } = panther;
    const y = ground - bones.air * unit;
    // Without a light behind it, a black cat in the dark is not there.
    setAlpha(ctx, 0.5 * alpha);
    drawCentred(ctx, violet, x, y - 66 * unit, 430 * unit, 210 * unit);
    drawTrails(ctx, x, ground, unit, phase, limbs, alpha);
    panther.draw(ctx, x, y, solid(alpha));
    drawEye(ctx, panther, x, y, 1, 90, alpha);
  }

  function drawProwler(ctx: Ctx, frame: SceneFrame, alpha: number): void {
    const { width, height, time } = frame;
    const { unit } = prowler;
    const wide = 430 * unit;
    const way = fract(time / 26 + 0.28);
    const x = lerp(width + wide * 0.5, -wide * 0.5, way);
    const y = height * 0.25 + 6 * Math.sin(time * 0.6);
    // Four short walks over the glass, with a stop to look after each.
    const part = way * 4;
    const step = smoothstep((part - Math.floor(part)) / 0.6);
    const walked = ((Math.floor(part) + step) / 4) * 150;
    const moving = part - Math.floor(part) < 0.6 ? 1 : 0;
    prowler.pose(prowl(walked / PROWL_CYCLE, 0.85 + 0.15 * moving, time));
    setAlpha(ctx, 0.5 * alpha);
    drawCentred(ctx, violet, x, y - 50 * unit, 460 * unit, 230 * unit);
    drawSlab(ctx, 1, x - wide / 2, y, wide, 130 * unit, solid(alpha));
    const catX = x + (walked - 85) * unit;
    const catY = y + 2 * unit;
    prowler.draw(ctx, catX, catY, solid(alpha));
    drawEye(ctx, prowler, catX, catY, 1, 0, alpha);
  }

  function drawLeap(ctx: Ctx, frame: SceneFrame, alpha: number): void {
    const { width, height, time } = frame;
    const { unit } = leaper;
    const ground = height * 0.965 + (1 - alpha / (frame.alpha || 1)) * 60;
    const edge = Math.min(width * 0.2, 150 * unit);
    const from = width / 2 - edge;
    const to = width / 2 + edge;
    const wide = Math.max(from + 40 * unit, 60);
    const tall = 110 * unit;
    const bob = 3 * Math.sin(time * 0.9);
    drawSlab(
      ctx,
      2,
      from + 30 * unit - wide,
      ground + bob,
      wide,
      tall,
      solid(alpha)
    );
    drawSlab(ctx, 3, to - 30 * unit, ground - bob, wide, tall, solid(alpha));

    const clock = fract((time + 2.7) / LEAP_EVERY) * LEAP_EVERY - LEAP_START;
    const jump = clamp(clock / LEAP_SECONDS, 0, 1);
    const before = Math.min(clock, 0);
    const after = Math.max(clock - LEAP_SECONDS, 0);
    // The paws leave and land at the edges, so the body starts further in.
    const pace = ((to - from) / LEAP_SECONDS) * 1.25;
    const x = lerp(from, to, jump) + (before + after) * pace;
    if (x > -170 * unit && x < width + 230 * unit) {
      // Most of the time in the air belongs to the full stretch.
      const stretch = jump + 0.13 * Math.sin(TAU * jump);
      const phase = 5 / 6 + stretch / 3 + (before + after) * GALLOP_PACE;
      const bones = gallop(phase);
      leaper.pose(bones);
      const rise = 4 * jump * (1 - jump);
      const air = Math.max(bones.air, rise * 52) * unit;
      const tilt = jump > 0 && jump < 1 ? (jump - 0.5) * rise * 0.55 : 0;
      setAlpha(ctx, 0.4 * alpha);
      drawCentred(
        ctx,
        violet,
        x,
        ground - air - 60 * unit,
        420 * unit,
        200 * unit
      );
      leaper.draw(ctx, x, ground - air, solid(alpha), 1, tilt);
      drawEye(ctx, leaper, x, ground - air + tilt * 110 * unit, 1, 70, alpha);
    }

    ctx.globalCompositeOperation = 'lighter';
    for (const [start, dustX, push] of [
      [0, from - 50 * unit, -0.35],
      [LEAP_SECONDS, to + 70 * unit, 0.35],
    ] as const) {
      dust.forEach(({ angle, reach, size, delay }, i) => {
        const age = (clock - start - delay) / 3;
        if (age <= 0 || age >= 1 || (start > 0 && i % 2)) return;
        const out = 1 - (1 - age) ** 3;
        const far = reach * out * 150 * unit;
        const glow = i % 3 === 0 ? spark : i % 3 === 1 ? pink : cyan;
        setAlpha(ctx, 0.75 * smoothstep(age * 8) * (1 - age) ** 1.4 * alpha);
        drawCentred(
          ctx,
          glow,
          dustX + (Math.cos(angle) + push) * far,
          ground + Math.sin(angle) * far * 0.6 + 30 * unit * age * age,
          (i % 3 === 0 ? 20 : 9) * size * unit + 2
        );
      });
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  return {
    resize(width, height) {
      const span = Math.min(width * 0.88, height * 0.5);
      const unit = span / 330;
      runner.resize(unit);
      rival.resize(unit * 0.46);
      prowler.resize(unit * 0.56);
      leaper.resize(unit * 0.72);
    },
    update() {},
    draw(ctx, frame) {
      const { width, height, time, alpha, crowd } = frame;
      const second = reveal(crowd, 0.2, 0.33);
      const third = reveal(crowd, 0.52, 0.66);
      const last = reveal(crowd, 0.78, 0.92);

      drawVoid(ctx, frame);
      drawStreaks(ctx, frame);
      drawPieces(ctx, frame);
      if (third > 0) drawProwler(ctx, frame, third * alpha);

      const ground = lerp(0.88, 0.82, last) * height;
      if (second > 0) {
        const phase = time * GALLOP_PACE * 1.12 + 0.4;
        const x = width * (0.5 + 0.36 * Math.sin(time * 0.21 + 0.6));
        const y = ground - 168 * runner.unit;
        const shown = 0.8 * second * alpha;
        rival.pose(gallop(phase));
        drawPath(ctx, frame, x, y, rival.unit, phase, shown);
        drawRunner(ctx, rival, x, y, phase, [0, -1], shown);
      }

      const phase = time * GALLOP_PACE;
      const x = width * (0.5 + 0.05 * Math.sin(time * 0.37)) + 24 * runner.unit;
      runner.pose(gallop(phase));
      drawPath(ctx, frame, x, ground, runner.unit, phase, solid(alpha));
      drawRunner(ctx, runner, x, ground, phase, [0, 1, 2, 3, -1], alpha);
      if (last > 0) drawLeap(ctx, frame, last * alpha);
    },
  };
};
