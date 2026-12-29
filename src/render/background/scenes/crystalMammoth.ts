import { pixelRatio } from '../../pixelRatio';
import {
  createGlow,
  createLine,
  drawCentred,
  drawLine,
  setAlpha,
  type Sprite,
} from '../canvas';
import {
  clamp01,
  countForArea,
  fill,
  fract,
  lerp,
  random,
  smoothstep,
  TAU,
} from '../math';
import { mixColors, withAlpha } from '../palette';
import { PoseTimer } from '../poseTimer';
import type { SceneFactory, SceneFrame } from '../types';
import { fillTuft, paintPicture } from './finaleShared';
import { arrive, solid } from './lateShared';
import { createPart, drawPart, type Part } from './midShared';

type Ctx = CanvasRenderingContext2D;
type Curve = (x: number) => number;
type Pair = readonly [x: number, y: number];

// ------------------------------------------------------------ The mammoth
// It looks to the right. The ground is y = 0 and a unit is 1/150 of a cow.

const BOX = { left: -118, top: -232, right: 178, bottom: 12 } as const;
const BOX_WIDTH = BOX.right - BOX.left;
const BOX_HEIGHT = BOX.bottom - BOX.top;
const PART_DETAIL = 2.4;

const NECK = { x: 44, y: -98 } as const;
const TRUNK_ROOT = { x: 84, y: -100 } as const;
const TAIL_ROOT = { x: -78, y: -86 } as const;
const TRUNK_STEP = 11;

const CYCLE_SECONDS = 1.9;
const DUTY = 0.66;
const HALF_STRIDE = 17;
/** With this speed of the ground, the feet do not slide. */
const WALK_SPEED = (HALF_STRIDE * 2) / (DUTY * CYCLE_SECONDS);

/** Angles from straight down; a plus is forward. */
const TRUNK_DOWN = [0.3, 0.16, 0.05, -0.04, -0.08, -0.02, 0.2, 0.6, 1.1];
const TRUNK_UP = [1.0, 1.55, 2.0, 2.35, 2.6, 2.7, 2.5, 2.05, 1.5];
const TRUNK_REACH = [0.75, 1.0, 1.2, 1.4, 1.55, 1.65, 1.75, 1.7, 1.5];

interface Wool {
  /** From the shadow to the light. */
  tones: readonly [string, string, string, string];
  skin: string;
  skinLight: string;
}

const COW: Wool = {
  tones: ['#24122f', '#5b3150', '#a0627c', '#f3bfd6'],
  skin: '#6a3d5c',
  skinLight: '#d795b4',
};
const BULL: Wool = {
  tones: ['#1c0d28', '#4a2645', '#8d5270', '#ffc9e2'],
  skin: '#5a3150',
  skinLight: '#dc97ba',
};
const CALF: Wool = {
  tones: ['#3a1d3c', '#83495f', '#c98391', '#ffd8df'],
  skin: '#8d5468',
  skinLight: '#f0b3c2',
};

function woolColor({ tones }: Wool, light: number): string {
  const at = clamp01(light) * 2.999;
  const i = Math.floor(at);
  return mixColors(tones[i] as string, tones[i + 1] as string, at - i);
}

/** A smooth line through points that go from left to right. */
function curve(points: readonly Pair[]): Curve {
  const slope = (i: number): number => {
    const a = points[Math.max(i - 1, 0)] as Pair;
    const b = points[Math.min(i + 1, points.length - 1)] as Pair;
    return (b[1] - a[1]) / (b[0] - a[0]);
  };
  return x => {
    let i = 0;
    while (i < points.length - 2 && x > (points[i + 1] as Pair)[0]) i++;
    const a = points[i] as Pair;
    const b = points[i + 1] as Pair;
    const wide = b[0] - a[0];
    const t = clamp01((x - a[0]) / wide);
    const u = 1 - t;
    return (
      a[1] * (1 + 2 * t) * u * u +
      b[1] * t * t * (3 - 2 * t) +
      wide * t * u * (slope(i) * u - slope(i + 1) * t)
    );
  };
}

interface Pelt {
  left: number;
  right: number;
  top: Curve;
  bottom: Curve;
  lock: number;
  /** Where the hair goes to the side, as a part of its length. */
  lean: number;
  /** Light at the top and at the bottom of the shape. */
  light: readonly [number, number];
}

function paintPelt(ctx: Ctx, wool: Wool, pelt: Pelt): void {
  const { left, right, top, bottom, lock, lean, light } = pelt;
  ctx.fillStyle = woolColor(wool, lerp(light[0], light[1], 0.5));
  ctx.beginPath();
  for (let x = left; x <= right; x += 2) ctx.lineTo(x, top(x));
  for (let x = right; x >= left; x -= 2) ctx.lineTo(x, bottom(x));
  ctx.closePath();
  ctx.fill();

  // From the bottom to the top, so that each row covers the roots below it.
  for (let y = 0; y > -170; y -= 5) {
    for (let x = left; x <= right; x += 5.5) {
      const rootX = x + random(-3, 3);
      const rootY = y + random(-3, 3);
      const high = top(rootX);
      const low = bottom(rootX);
      if (rootX < left || rootX > right || rootY < high + 1 || rootY > low) {
        continue;
      }
      const t = (rootY - high) / Math.max(low - high, 1);
      const long = lock * random(0.7, 1.2) * lerp(0.6, 1, t);
      const side = lean * long + random(-3, 3);
      ctx.fillStyle = woolColor(
        wool,
        lerp(light[0], light[1], Math.sqrt(t)) + random(-0.13, 0.13)
      );
      fillTuft(
        ctx,
        rootX,
        rootY,
        rootX + side * 0.3,
        rootY + long * 0.55,
        rootX + side,
        rootY + long,
        random(4.5, 7.5)
      );
    }
  }
}

/** Hair that stands out from the back and catches the light. */
function paintRim(ctx: Ctx, wool: Wool, pelt: Pelt, long: number): void {
  for (let x = pelt.right - 1; x > pelt.left + 1; x -= 2.6) {
    const y = pelt.top(x);
    const slope = (pelt.top(x - 2) - y) / -2;
    const flat = 1 / Math.hypot(1, slope);
    const size = long * random(0.6, 1.15);
    ctx.fillStyle = woolColor(wool, random(0.78, 1));
    fillTuft(
      ctx,
      x,
      y + 3,
      x - size * 0.5 * flat,
      y - size * 0.5 * slope * flat - 1.5,
      x - size * flat,
      y - size * slope * flat + 1.5,
      3.6
    );
  }
}

function paintTusk(ctx: Ctx, wool: Wool, size: number, far: boolean): void {
  const steps = 26;
  const at = (t: number): Pair => {
    const u = 1 - t;
    const mix = (a: number, b: number, c: number, d: number) =>
      a * u * u * u + 3 * b * u * u * t + 3 * c * u * t * t + d * t * t * t;
    return [80 + mix(0, 2, 62, 50) * size, -84 + mix(0, 52, 62, -14) * size];
  };
  const half = (t: number): number =>
    (0.4 + 5 * Math.pow(1 - t, 0.62)) * Math.sqrt(size);
  const edge = (t: number, side: number): Pair => {
    const [x, y] = at(t);
    const [nextX, nextY] = at(t + 0.01);
    const long = Math.hypot(nextX - x, nextY - y) || 1;
    return [
      x - ((nextY - y) / long) * half(t) * side,
      y + ((nextX - x) / long) * half(t) * side,
    ];
  };
  const band = (from: number, to: number, start: number): void => {
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      ctx.lineTo(...edge(lerp(start, 1, i / steps), from));
    }
    for (let i = steps; i >= 0; i--) {
      ctx.lineTo(...edge(lerp(start, 1, i / steps), to));
    }
    ctx.closePath();
    ctx.fill();
  };
  const ivory = ctx.createLinearGradient(80, 0, 80 + 56 * size, 0);
  ivory.addColorStop(0, far ? '#6d5688' : '#a98bb4');
  ivory.addColorStop(0.45, far ? '#9a86b8' : '#efdcef');
  ivory.addColorStop(1, far ? '#b5a4d6' : '#fffafd');
  ctx.fillStyle = ivory;
  band(-1, 1, 0);
  ctx.fillStyle = withAlpha('#7a4f8e', far ? 0.3 : 0.42);
  band(0.25, 1, 0);
  if (far) return;
  ctx.fillStyle = withAlpha('#ffffff', 0.85);
  band(-0.72, -0.3, 0.22);
  // The lip: wool hides the root.
  for (let i = 0; i < 16; i++) {
    const x = 70 + (i % 8) * 2.6;
    const y = (i < 8 ? -91 : -98) + random(-4, 3);
    ctx.fillStyle = woolColor(wool, random(0.42, 0.62));
    fillTuft(ctx, x, y, x - 1, y + 9, x - 5, y + random(15, 23), 4.6);
  }
}

interface Look {
  wool: Wool;
  torso: Part;
  head: Part;
  skirt: readonly Part[];
  tail: Part;
  thigh: Part;
  shin: Part;
  farThigh: Part;
  farShin: Part;
  tusk: Part | null;
  farTusk: Part | null;
  headScale: number;
}

const SKIRT_ROOT = -56;

function createLook(wool: Wool, tuskSize: number, headScale: number): Look {
  const torso: Pelt = {
    left: -84,
    right: 62,
    top: curve([
      [-84, -66],
      [-80, -84],
      [-68, -99],
      [-46, -112],
      [-18, -124],
      [8, -135],
      [24, -135],
      [40, -123],
      [54, -106],
      [62, -84],
    ]),
    bottom: curve([
      [-84, -60],
      [-72, -52],
      [-40, -52],
      [10, -52],
      [44, -52],
      [62, -70],
    ]),
    lock: 25,
    lean: -0.32,
    light: [0.74, 0.2],
  };
  const head: Pelt = {
    left: 36,
    right: 96,
    top: curve([
      [36, -108],
      [42, -132],
      [52, -148],
      [65, -156],
      [77, -152],
      [86, -138],
      [92, -118],
      [96, -98],
    ]),
    bottom: curve([
      [36, -94],
      [46, -74],
      [60, -68],
      [74, -72],
      [86, -82],
      [96, -92],
    ]),
    lock: 17,
    lean: -0.4,
    light: [0.8, 0.36],
  };

  const thigh = (light: number): Part =>
    createPart(-24, -20, 24, 48, PART_DETAIL, ctx => {
      paintPelt(ctx, wool, {
        left: -17,
        right: 17,
        top: () => -14,
        bottom: x => 30 - Math.abs(x) * 0.3,
        lock: 13,
        lean: -0.1,
        light: [light, light - 0.05],
      });
    });
  const shin = (light: number): Part =>
    createPart(-24, -14, 26, 42, PART_DETAIL, ctx => {
      ctx.fillStyle = woolColor(wool, light - 0.06);
      ctx.beginPath();
      ctx.moveTo(-13, -8);
      ctx.bezierCurveTo(-13, 8, -12, 18, -14, 29);
      ctx.bezierCurveTo(-14, 33, 15, 33, 16, 29);
      ctx.bezierCurveTo(16, 22, 12, 16, 13, -8);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = woolColor(wool, light + 0.38);
      for (const x of [-1, 6, 12.5]) {
        ctx.beginPath();
        ctx.moveTo(x - 2.8, 31.5);
        ctx.quadraticCurveTo(x, 23.5, x + 2.8, 31.5);
        ctx.fill();
      }
      // The wool falls over the foot like wide trousers.
      for (let row = 0; row < 6; row++) {
        for (let i = 0; i < 8; i++) {
          const x = lerp(-13, 13, i / 7) + random(-1.5, 1.5);
          const y = 11 - row * 4.6;
          ctx.fillStyle = woolColor(
            wool,
            light + random(-0.1, 0.12) + (i / 7) * 0.12
          );
          fillTuft(
            ctx,
            x,
            y,
            x * 1.1,
            y + 8,
            x * 1.18 - 2,
            y + random(12, 17),
            5.5
          );
        }
      }
    });

  const skirt = fill(6, i =>
    createPart(-24, -14, 24, 50, PART_DETAIL, ctx => {
      for (let row = 0; row < 3; row++) {
        for (let k = 0; k < 10; k++) {
          const x = lerp(-17, 17, k / 9) + random(-2, 2);
          const long = (random(24, 35) - row * 7) * (i === 0 ? 0.8 : 1);
          ctx.fillStyle = woolColor(
            wool,
            0.2 + row * 0.09 + random(-0.08, 0.12)
          );
          fillTuft(
            ctx,
            x,
            -10,
            x + 1.5,
            long * 0.55,
            x - random(2, 7),
            long,
            random(6, 9)
          );
        }
      }
    })
  );

  return {
    wool,
    headScale,
    skirt,
    torso: createPart(-112, -150, 80, -8, PART_DETAIL, ctx => {
      paintPelt(ctx, wool, torso);
      paintRim(ctx, wool, torso, 13);
    }),
    head: createPart(8, -176, 108, -30, PART_DETAIL, ctx => {
      // A beard under the cheek.
      for (let i = 0; i < 26; i++) {
        const x = lerp(82, 42, (i % 13) / 12);
        const y = head.bottom(x) - 6;
        ctx.fillStyle = woolColor(wool, random(0.16, 0.42));
        fillTuft(ctx, x, y, x, y + 14, x - 7, y + random(20, 34), 8);
      }
      paintPelt(ctx, wool, head);
      paintRim(ctx, wool, { ...head, right: 92 }, 9);
      // The topknot.
      for (let i = 0; i < 13; i++) {
        const x = 76 - i * 2.2;
        ctx.fillStyle = woolColor(wool, random(0.56, 0.84));
        fillTuft(
          ctx,
          x,
          head.top(x) + 5,
          x - 5,
          head.top(x) - 9,
          x - random(14, 22),
          head.top(x) - random(0, 7),
          6
        );
      }
      // A small ear with long hair, over its own shadow.
      const ear = (shift: number): void => {
        ctx.beginPath();
        ctx.moveTo(62 + shift, -118);
        ctx.bezierCurveTo(50, -127, 36 - shift, -116, 38 - shift, -98);
        ctx.bezierCurveTo(39, -86, 47, -80 + shift, 52, -82 + shift);
        ctx.bezierCurveTo(60 + shift, -92, 65 + shift, -104, 62 + shift, -118);
        ctx.fill();
      };
      ctx.fillStyle = woolColor(wool, 0.26);
      ear(1.8);
      ctx.fillStyle = woolColor(wool, 0.62);
      ear(0);
      for (let i = 0; i < 18; i++) {
        const row = Math.floor(i / 6);
        const x = lerp(58, 42, (i % 6) / 5) - row * 0.5;
        const y = -92 - row * 9;
        ctx.fillStyle = woolColor(wool, 0.4 + row * 0.12 + random(-0.05, 0.06));
        fillTuft(ctx, x, y, x - 2, y + 9, x - 6, y + random(15, 20), 5.5);
      }
      // The eye is almost closed: calm, and not a face that looks out.
      ctx.fillStyle = woolColor(wool, 0.08);
      ctx.beginPath();
      ctx.moveTo(74, -110);
      ctx.quadraticCurveTo(79, -115, 84, -109);
      ctx.quadraticCurveTo(79, -105, 74, -110);
      ctx.fill();
      ctx.fillStyle = woolColor(wool, 0.9);
      fillTuft(ctx, 85, -114, 79, -119, 72, -112, 3);
    }),
    tail: createPart(-26, -8, 14, 56, PART_DETAIL, ctx => {
      for (let i = 0; i < 16; i++) {
        const y = 30 - i * 2;
        ctx.fillStyle = woolColor(wool, random(0.3, 0.62));
        fillTuft(
          ctx,
          0,
          y,
          -3 + (i % 3) * 2,
          y + 10,
          -5 + (i % 4) * 2.6,
          y + 21,
          6
        );
      }
    }),
    thigh: thigh(0.3),
    shin: shin(0.32),
    farThigh: thigh(0.1),
    farShin: shin(0.1),
    tusk:
      tuskSize > 0
        ? createPart(62, -130, 172, -18, PART_DETAIL, ctx =>
            paintTusk(ctx, wool, tuskSize, false)
          )
        : null,
    farTusk:
      tuskSize > 0
        ? createPart(62, -130, 172, -18, PART_DETAIL, ctx =>
            paintTusk(ctx, wool, tuskSize * 0.94, true)
          )
        : null,
  };
}

interface Pose {
  /** Steps walked: 1 for each full cycle. */
  phase: number;
  /** Clock for the hair. */
  time: number;
  trunk: readonly number[];
  /** Nose up, in radians. */
  nod: number;
}

function drawTurned(
  ctx: Ctx,
  part: Part,
  x: number,
  y: number,
  angle: number
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  drawPart(ctx, part);
  ctx.restore();
}

function drawLeg(
  ctx: Ctx,
  thigh: Part,
  shin: Part,
  x: number,
  phase: number,
  hind: boolean
): void {
  const hipY = -62;
  const cycle = fract(phase);
  const swing = cycle > DUTY ? (cycle - DUTY) / (1 - DUTY) : 0;
  const reach = swing > 0 ? -Math.cos(Math.PI * swing) : 1 - (2 * cycle) / DUTY;
  const footX = x + reach * HALF_STRIDE;
  const footY = -9 * Math.sin(Math.PI * swing);
  const upper = 33;
  const lower = 31;
  const dx = footX - x;
  const dy = footY - hipY;
  const span = Math.min(Math.hypot(dx, dy), upper + lower - 0.05);
  const open = Math.acos(
    (upper * upper + span * span - lower * lower) / (2 * upper * span)
  );
  const aim = Math.atan2(dx, dy) + (hind ? open : open * 0.8);
  const kneeX = x + Math.sin(aim) * upper;
  const kneeY = hipY + Math.cos(aim) * upper;
  drawTurned(
    ctx,
    shin,
    kneeX,
    kneeY,
    -Math.atan2(footX - kneeX, footY - kneeY)
  );
  drawTurned(ctx, thigh, x, hipY, -aim);
}

function drawTrunk(ctx: Ctx, wool: Wool, angles: readonly number[]): void {
  const joints: Pair[] = [[TRUNK_ROOT.x, TRUNK_ROOT.y]];
  for (const angle of angles) {
    const [x, y] = joints[joints.length - 1] as Pair;
    joints.push([
      x + Math.sin(angle) * TRUNK_STEP,
      y + Math.cos(angle) * TRUNK_STEP,
    ]);
  }
  const last = joints.length - 1;
  const edge = (i: number, side: number): Pair => {
    const [x, y] = joints[i] as Pair;
    const angle =
      ((angles[Math.max(i - 1, 0)] as number) +
        (angles[Math.min(i, last - 1)] as number)) /
      2;
    const half = lerp(12.5, 3.6, Math.pow(i / last, 0.75)) * side;
    return [x + Math.cos(angle) * half, y - Math.sin(angle) * half];
  };
  /** A smooth line on one side, from `from` to `to`. */
  const trace = (side: number, from: number, to: number): void => {
    const step = to > from ? 1 : -1;
    ctx.lineTo(...edge(from, side));
    for (let i = from + step; i !== to; i += step) {
      const [x, y] = edge(i, side);
      const [nextX, nextY] = edge(i + step, side);
      ctx.quadraticCurveTo(x, y, (x + nextX) / 2, (y + nextY) / 2);
    }
    ctx.lineTo(...edge(to, side));
  };
  ctx.lineCap = 'round';
  ctx.fillStyle = wool.skin;
  ctx.beginPath();
  trace(1, 0, last);
  trace(-1, last, 0);
  ctx.closePath();
  ctx.fill();
  for (const [i, radius] of [
    [0, 12.5],
    [last, 3.6],
  ] as const) {
    const [x, y] = joints[i] as Pair;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, TAU);
    ctx.fill();
  }
  ctx.fillStyle = withAlpha(wool.tones[0], 0.45);
  ctx.beginPath();
  trace(-0.1, 0, last);
  trace(-1, last, 0);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = withAlpha(wool.tones[0], 0.4);
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  for (let i = 1; i < last; i++) {
    ctx.moveTo(...edge(i, 0.85));
    ctx.lineTo(...edge(i, -0.5));
  }
  ctx.stroke();
  ctx.strokeStyle = wool.skinLight;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(...edge(1, 0.9));
  trace(0.9, 1, last);
  ctx.stroke();
}

function drawMammoth(ctx: Ctx, look: Look, pose: Pose): void {
  const { phase, time, trunk, nod } = pose;
  const step = phase * TAU;
  drawLeg(ctx, look.farThigh, look.farShin, -46, phase + 0.5, true);
  drawLeg(ctx, look.farThigh, look.farShin, 38, phase + 0.75, false);

  ctx.save();
  // Heavy: the whole body sinks a little on each step and rolls.
  ctx.translate(0, 1.6 * Math.sin(step * 2));
  ctx.rotate(0.013 * Math.sin(step + 0.8));
  drawTurned(
    ctx,
    look.tail,
    TAIL_ROOT.x,
    TAIL_ROOT.y,
    0.3 + 0.16 * Math.sin(step + 1)
  );
  ctx.restore();

  drawLeg(ctx, look.thigh, look.shin, -52, phase, true);
  drawLeg(ctx, look.thigh, look.shin, 32, phase + 0.25, false);

  ctx.save();
  ctx.translate(0, 1.6 * Math.sin(step * 2));
  ctx.rotate(0.013 * Math.sin(step + 0.8));
  look.skirt.forEach((part, i) => {
    const wave =
      0.17 * Math.sin(step - i * 0.7) + 0.06 * Math.sin(time * 2.6 + i * 1.7);
    ctx.save();
    ctx.translate(-66 + i * 23, SKIRT_ROOT);
    ctx.transform(1, 0, -wave - 0.06, 1 + wave * 0.12, 0, 0);
    drawPart(ctx, part);
    ctx.restore();
  });
  drawPart(ctx, look.torso);

  ctx.translate(NECK.x, NECK.y);
  ctx.rotate(0.035 * Math.sin(step * 2 + 1.1) - nod);
  ctx.scale(look.headScale, look.headScale);
  ctx.translate(-NECK.x, -NECK.y);
  if (look.farTusk) {
    ctx.save();
    ctx.translate(9, -3);
    drawPart(ctx, look.farTusk);
    ctx.restore();
  }
  drawTrunk(ctx, look.wool, trunk);
  drawPart(ctx, look.head);
  if (look.tusk) drawPart(ctx, look.tusk);
  ctx.restore();
}

/**
 * The parts overlap, so they are joined on a small canvas first. Then the
 * animal can fade as one thing.
 */
class Stage {
  private readonly canvas = document.createElement('canvas');
  private readonly ctx = this.canvas.getContext('2d');
  private readonly timer = new PoseTimer();
  private scale = 1;

  resize(unit: number): void {
    const ratio = pixelRatio();
    this.timer.reset();
    this.scale = Math.min(unit * ratio, PART_DETAIL);
    this.canvas.width = Math.max(Math.ceil(BOX_WIDTH * this.scale), 1);
    this.canvas.height = Math.max(Math.ceil(BOX_HEIGHT * this.scale), 1);
  }

  draw(
    ctx: Ctx,
    look: Look,
    pose: Pose,
    x: number,
    y: number,
    unit: number
  ): void {
    const { canvas, ctx: own, scale } = this;
    if (!own) return;
    if (this.timer.isDue()) {
      own.setTransform(1, 0, 0, 1, 0, 0);
      own.clearRect(0, 0, canvas.width, canvas.height);
      own.setTransform(scale, 0, 0, scale, -BOX.left * scale, -BOX.top * scale);
      drawMammoth(own, look, pose);
    }
    placeBox(ctx, canvas, x, y, unit);
  }
}

function placeBox(
  ctx: Ctx,
  sprite: Sprite,
  x: number,
  y: number,
  unit: number
): void {
  ctx.drawImage(
    sprite,
    x + BOX.left * unit,
    y + BOX.top * unit,
    BOX_WIDTH * unit,
    BOX_HEIGHT * unit
  );
}

function swingTrunk(
  base: readonly number[],
  phase: number,
  amount: number
): number[] {
  return base.map(
    (angle, i) =>
      angle + amount * (0.3 + i * 0.09) * Math.sin(phase * TAU - i * 0.32)
  );
}

// ------------------------------------------------------- Crystals and snow

interface CrystalTone {
  dark: string;
  mid: string;
  light: string;
  edge: string;
}

const LILAC: CrystalTone = {
  dark: '#4a3192',
  mid: '#7f5fd0',
  light: '#b99cf5',
  edge: '#f0e6ff',
};
const PINK: CrystalTone = {
  dark: '#6d2f86',
  mid: '#b45ac0',
  light: '#f09ae2',
  edge: '#ffe4fa',
};
const ICE: CrystalTone = {
  dark: '#54519e',
  mid: '#8f93d8',
  light: '#cfd6fb',
  edge: '#ffffff',
};

/** One prism with three faces. It stands on 0, 0. */
function paintPrism(
  ctx: Ctx,
  tone: CrystalTone,
  wide: number,
  tall: number,
  shine: number,
  plain = false
): void {
  const half = wide / 2;
  const shoulder = -tall + wide * 0.95;
  const tip: Pair = [wide * (plain ? 0.26 : 0.08), -tall];
  const face = (color: string, points: readonly Pair[]): void => {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (const point of points) ctx.lineTo(...point);
    ctx.closePath();
    ctx.fill();
  };
  const left: Pair = [-half, shoulder + wide * 0.12];
  const inLeft: Pair = [-half * 0.35, shoulder + wide * 0.3];
  const inRight: Pair = [half * 0.5, shoulder + wide * 0.22];
  const right: Pair = [half, shoulder - wide * 0.05];
  face(tone.dark, [[-half, 0], left, tip, inLeft, [-half * 0.35, 0]]);
  face(tone.mid, [[-half * 0.36, 0], inLeft, tip, inRight, [half * 0.51, 0]]);
  face(tone.light, [[half * 0.5, 0], inRight, tip, right, [half, 0]]);
  ctx.strokeStyle = withAlpha(tone.edge, shine);
  ctx.lineWidth = Math.max(wide * 0.035, 0.8);
  ctx.beginPath();
  // The lines stop before the tip, or they cross there like tent poles.
  for (const [x, y] of plain ? [inRight] : [left, inLeft, inRight, right]) {
    ctx.moveTo(x, y);
    ctx.lineTo(lerp(x, tip[0], 0.93), lerp(y, tip[1], 0.93));
  }
  ctx.moveTo(...right);
  ctx.lineTo(half, 0);
  ctx.stroke();
}

const CLUSTER = { width: 200, height: 230, foot: 215 } as const;

/** Prisms that grow out of one point in the snow, with their own light. */
function createCluster(
  tones: readonly CrystalTone[],
  prisms: readonly (readonly [
    x: number,
    wide: number,
    tall: number,
    lean: number,
  ])[]
): Sprite {
  const { width, height, foot } = CLUSTER;
  return paintPicture(width, height, 1.6, width / 2, foot, ctx => {
    prisms.forEach(([x, wide, tall, lean], i) => {
      ctx.save();
      ctx.translate(x, 4);
      ctx.rotate(lean);
      paintPrism(ctx, tones[i % tones.length] as CrystalTone, wide, tall, 0.75);
      ctx.restore();
    });
    ctx.globalCompositeOperation = 'source-atop';
    // Light from the inside, near the foot, and then the snow.
    const heart = ctx.createLinearGradient(0, -150, 0, 0);
    heart.addColorStop(0, withAlpha('#ffd6f8', 0));
    heart.addColorStop(0.75, withAlpha('#ffd6f8', 0.34));
    heart.addColorStop(1, withAlpha('#6a58ae', 0.9));
    ctx.fillStyle = heart;
    ctx.fillRect(-width / 2, -foot, width, height);
  });
}

const RANGE = { width: 900, height: 260 } as const;

function createRange(
  tone: CrystalTone,
  haze: string,
  groups: number,
  tallest: number
): Sprite {
  const { width, height } = RANGE;
  return paintPicture(width, height, 1, 0, height, ctx => {
    for (let group = 0; group < groups; group++) {
      const middle = ((group + random(-0.18, 0.18)) / groups) * width;
      const peak = tallest * random(0.68, 1);
      const count = 7;
      for (let i = 0; i < count; i++) {
        // The tall ones first, so that the small ones stand in front.
        const t = i / (count - 1);
        const side = i % 2 === 0 ? 1 : -1;
        const x = middle + side * t * (width / groups) * 0.62;
        const tall = peak * lerp(1, 0.3, t) * random(0.88, 1.1);
        const wide = lerp(62, 40, t) * random(0.8, 1.15);
        const lean = side * t * 0.3 + random(-0.05, 0.05);
        for (const shift of [-width, 0, width]) {
          ctx.save();
          ctx.translate(x + shift, 10);
          ctx.rotate(lean);
          paintPrism(ctx, tone, wide, tall, 0.4, true);
          ctx.restore();
        }
      }
    }
    ctx.globalCompositeOperation = 'source-atop';
    const mist = ctx.createLinearGradient(0, -tallest, 0, 0);
    mist.addColorStop(0, withAlpha(haze, 0));
    mist.addColorStop(1, withAlpha(haze, 0.95));
    ctx.fillStyle = mist;
    ctx.fillRect(0, -height, width, height);
  });
}

const DRIFT = { width: 900, height: 240, crest: 34 } as const;

function createDrift(
  lit: string,
  body: string,
  deep: string,
  seed: number
): Sprite {
  const { width, height, crest } = DRIFT;
  // Whole waves only, so that the two edges join.
  const wave = (x: number, shift: number): number => {
    const turn = (x / width) * TAU;
    return (
      Math.sin(turn * 2 + seed + shift) * 11 +
      Math.sin(turn * 5 + seed * 2.3 + shift * 2) * 5 +
      Math.sin(turn * 9 + seed * 4.1) * 1.6
    );
  };
  return paintPicture(width, height, 1, 0, 0, ctx => {
    const layer = (y: number, shift: number): void => {
      ctx.beginPath();
      ctx.moveTo(0, height);
      for (let x = 0; x <= width; x += 6) ctx.lineTo(x, y + wave(x, shift));
      ctx.lineTo(width, height);
      ctx.closePath();
    };
    const snow = ctx.createLinearGradient(0, crest - 16, 0, height);
    snow.addColorStop(0, lit);
    snow.addColorStop(0.2, body);
    snow.addColorStop(1, deep);
    layer(crest, 0);
    ctx.fillStyle = snow;
    ctx.fill();
    ctx.globalCompositeOperation = 'source-atop';
    // Soft hollows that the wind made.
    for (let i = 0; i < 4; i++) {
      const y = crest + 26 + i * 34;
      const hollow = ctx.createLinearGradient(0, y - 14, 0, y + 34);
      hollow.addColorStop(0, withAlpha(lit, 0.34 - i * 0.05));
      hollow.addColorStop(0.35, withAlpha(lit, 0.08));
      hollow.addColorStop(1, withAlpha(lit, 0));
      layer(y, 1.4 + i * 1.7);
      ctx.fillStyle = hollow;
      ctx.fill();
    }
    ctx.strokeStyle = withAlpha('#ffd9f6', 0.16);
    ctx.lineWidth = 5;
    ctx.beginPath();
    for (let x = 0; x <= width; x += 6) ctx.lineTo(x, crest + 1 + wave(x, 0));
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 90; i++) {
      ctx.globalAlpha = random(0.12, 0.5);
      const size = random(0.8, 1.8);
      ctx.fillRect(random(0, width), random(crest, height), size, size);
    }
  });
}

/** Thin rays of light that hang from a line in the sky. */
function createVeil(color: string, topColor: string): Sprite {
  return paintPicture(640, 260, 1, 0, 0, ctx => {
    ctx.globalCompositeOperation = 'lighter';
    const ray = paintPicture(1, 160, 1, 0, 0, inner => {
      const light = inner.createLinearGradient(0, 0, 0, 160);
      light.addColorStop(0, withAlpha(topColor, 0));
      light.addColorStop(0.55, withAlpha(topColor, 0.32));
      light.addColorStop(0.93, withAlpha(color, 1));
      light.addColorStop(1, withAlpha(color, 0));
      inner.fillStyle = light;
      inner.fillRect(0, 0, 1, 160);
    });
    for (let x = 0; x < 640; x += 2) {
      const t = x / 640;
      const foot = 190 + 34 * Math.sin(t * 8.4) + 15 * Math.sin(t * 19 + 1);
      const tall = 105 + 45 * Math.sin(t * 23) * Math.sin(t * 7 + 2);
      const fold = 0.55 + 0.45 * Math.sin(t * 61 + 3 * Math.sin(t * 13));
      ctx.globalAlpha = 0.6 * Math.sin(Math.PI * t) * (0.3 + 0.7 * fold);
      ctx.drawImage(ray, x, foot - tall, 3, tall);
    }
  });
}

/** A part of the rings of the planet, seen from its ground. */
function createRing(): Sprite {
  return paintPicture(800, 400, 1, 0, 0, ctx => {
    for (let i = 0; i < 26; i++) {
      // A gap makes it a ring of dust, not a rainbow.
      if (i === 15 || i === 16 || i === 21) continue;
      ctx.strokeStyle = i % 4 === 0 ? '#ffc4f0' : '#cbb8ff';
      ctx.globalAlpha = 0.2 + 0.5 * Math.abs(Math.sin(i * 1.9));
      ctx.lineWidth = i % 3 === 0 ? 1.6 : 0.9;
      ctx.beginPath();
      ctx.moveTo(-20, 330 - i * 1.1);
      ctx.bezierCurveTo(
        200,
        90 - i * 2.1,
        540,
        14 - i * 1.2,
        820,
        96 + i * 0.6
      );
      ctx.stroke();
    }
    ctx.globalCompositeOperation = 'destination-in';
    ctx.globalAlpha = 1;
    const fade = ctx.createLinearGradient(0, 0, 800, 0);
    fade.addColorStop(0, withAlpha('#ffffff', 0));
    fade.addColorStop(0.4, withAlpha('#ffffff', 0.75));
    fade.addColorStop(0.75, withAlpha('#ffffff', 0.9));
    fade.addColorStop(1, withAlpha('#ffffff', 0.2));
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, 800, 400);
  });
}

function createShard(tone: CrystalTone): Sprite {
  return paintPicture(40, 72, 2, 20, 36, ctx => {
    const face = (color: string, points: readonly Pair[]): void => {
      ctx.fillStyle = color;
      ctx.beginPath();
      for (const point of points) ctx.lineTo(...point);
      ctx.closePath();
      ctx.fill();
    };
    face(tone.mid, [
      [-9, -8],
      [2, -32],
      [3, 30],
    ]);
    face(tone.light, [
      [2, -32],
      [11, -4],
      [3, 30],
    ]);
    face(withAlpha(tone.edge, 0.8), [
      [2, -32],
      [5, -5],
      [3, 30],
      [0, -6],
    ]);
  });
}

// --------------------------------------------------------------- The scene

const HORIZON = 0.6;
/** From far to near. `y`: where the feet are. `size`: a part of the unit. `drift`: the top of the snow. */
const PLANES = [
  { y: 0.636, size: 0.23, drift: 0.61 },
  { y: 0.682, size: 0.42, drift: 0.664 },
  { y: 0.785, size: 0.95, drift: 0.748 },
  { y: 0.974, size: 1.22, drift: 0.868 },
] as const;

const CRYSTALS = [
  { plane: 0, at: 0.15, kind: 0, size: 0.4 },
  { plane: 0, at: 0.7, kind: 1, size: 0.34 },
  { plane: 1, at: 0.05, kind: 1, size: 0.72 },
  { plane: 1, at: 0.42, kind: 2, size: 0.55 },
  { plane: 1, at: 0.72, kind: 0, size: 0.8 },
  { plane: 2, at: 0.1, kind: 0, size: 1.1 },
  { plane: 2, at: 0.62, kind: 2, size: 0.85 },
  { plane: 3, at: 0.3, kind: 1, size: 0.6 },
  { plane: 3, at: 0.85, kind: 2, size: 0.72 },
] as const;

/** The mammoths in the middle distance. */
const FRIENDS = [
  { x: 0.17, phase: 0.2, size: 1, after: 0 },
  { x: 0.52, phase: 0.62, size: 0.84, after: 0.5 },
] as const;

const FAR_HERD = [0, 0.1, 0.17, 0.29, 0.38, 0.45, 0.57].map((x, i) => ({
  x,
  size: [1, 0.86, 0.5, 1.08, 0.9, 0.55, 0.96][i] as number,
  phase: fract(i * 0.37),
}));

const POSES = 18;
const POSE_DETAIL = 0.95;
const MAX_STARS = 120;
const MAX_FLAKES = 90;
const MAX_SHARDS = 16;

/** Stage 13: woolly mammoths on an ice planet at the edge of the universe. */
export const createCrystalMammoth: SceneFactory = palette => {
  const cow = createLook(COW, 0.86, 1);
  const bull = createLook(BULL, 1.22, 1.04);
  const calf = createLook(CALF, 0, 1.2);
  const cowStage = new Stage();
  const bullStage = new Stage();
  const calfStage = new Stage();

  const pinkGlow = createGlow(palette.accentAlt);
  const lilacGlow = createGlow('#b79aff');
  const shadow = createGlow('#150a35');
  const snowGlow = createGlow('#e6d4ff');
  const ring = createRing();
  const veils = [
    createVeil('#ff8fe6', '#a45cff'),
    createVeil('#c49bff', '#ff7fd8'),
  ];
  const clusters = [
    createCluster(
      [LILAC, PINK, LILAC],
      [
        [-6, 40, 200, -0.05],
        [-34, 30, 128, -0.36],
        [28, 34, 150, 0.24],
        [-16, 24, 84, -0.14],
        [44, 20, 70, 0.52],
      ]
    ),
    createCluster(
      [PINK, LILAC, ICE],
      [
        [10, 36, 178, 0.12],
        [-20, 30, 146, -0.2],
        [38, 24, 98, 0.42],
        [-42, 20, 74, -0.5],
        [6, 24, 72, 0.02],
      ]
    ),
    createCluster(
      [ICE, LILAC],
      [
        [-14, 34, 168, -0.16],
        [18, 28, 122, 0.18],
        [-40, 22, 82, -0.46],
        [38, 18, 62, 0.5],
      ]
    ),
  ];
  const ranges = [
    createRange(
      { dark: '#241d55', mid: '#30276c', light: '#43368a', edge: '#8f7ad6' },
      '#54439a',
      5,
      235
    ),
    createRange(
      { dark: '#2c2064', mid: '#41307f', light: '#6a4ba4', edge: '#d49be8' },
      '#7a62b4',
      6,
      175
    ),
  ];
  const drifts = [
    createDrift('#9a82cf', '#7560b4', '#5a4798', 0.4),
    createDrift('#957ccc', '#6852a8', '#4a388a', 2.1),
    createDrift('#8b72c4', '#57439a', '#382872', 3.7),
    createDrift('#6c56aa', '#3c2d76', '#1d1348', 5.2),
  ];
  const snowLine = createLine('#f6eaff');
  const shards = [createShard(PINK), createShard(ICE), createShard(LILAC)];

  // Each pose is painted when it is first needed, to spread the work.
  const poses = new Map<number, Sprite>();
  function poseAt(phase: number, far: boolean): Sprite {
    const step = Math.floor(fract(phase) * POSES) % POSES;
    const key = step + (far ? POSES : 0);
    let pose = poses.get(key);
    if (!pose) {
      const detail = far ? POSE_DETAIL * 0.6 : POSE_DETAIL;
      pose = paintPicture(
        BOX_WIDTH,
        BOX_HEIGHT,
        detail,
        -BOX.left,
        -BOX.top,
        ctx => {
          const turn = step / POSES;
          drawMammoth(ctx, cow, {
            phase: turn,
            time: 0,
            trunk: swingTrunk(TRUNK_DOWN, turn, 0.5),
            nod: 0,
          });
          // The air between: far animals take the colour of the haze.
          ctx.globalCompositeOperation = 'source-atop';
          ctx.fillStyle = withAlpha('#4b3787', far ? 0.62 : 0.3);
          ctx.fillRect(BOX.left, BOX.top, BOX_WIDTH, BOX_HEIGHT);
        }
      );
      poses.set(key, pose);
    }
    return pose;
  }

  const stars = fill(MAX_STARS, () => ({
    x: Math.random(),
    y: Math.random() ** 1.2 * HORIZON,
    size: random(0.8, 2),
  }));
  const flakes = fill(MAX_FLAKES, () => ({
    x: Math.random(),
    y: Math.random(),
    size: random(0.9, 2.6),
    pace: random(0.7, 1.3),
    phase: random(0, TAU),
  }));
  const rising = fill(MAX_SHARDS, i => ({
    x: fract(i * 0.618 + 0.08),
    at: Math.random(),
    size: random(0.6, 1.25),
    pace: random(0.09, 0.16),
    turn: random(-0.5, 0.5),
    phase: random(0, TAU),
  }));
  let starCount = MAX_STARS;
  let flakeCount = MAX_FLAKES;

  const unitFor = (minSide: number, height: number): number =>
    Math.min(minSide * 0.0024, height * 0.0015);

  function drawSky(ctx: Ctx, frame: SceneFrame): void {
    const { width, height, time, alpha, energy } = frame;
    ctx.fillStyle = '#f0e4ff';
    for (let group = 0; group < 3; group++) {
      setAlpha(ctx, (0.45 + 0.25 * Math.sin(time * 1.1 + group * 2.1)) * alpha);
      for (let i = group; i < starCount; i += 3) {
        const star = stars[i];
        if (!star) break;
        ctx.fillRect(star.x * width, star.y * height, star.size, star.size);
      }
    }
    ctx.globalCompositeOperation = 'lighter';
    setAlpha(ctx, 0.5 * alpha);
    ctx.drawImage(ring, 0, height * 0.12, width, height * 0.42);
    veils.forEach((veil, i) => {
      const wide = Math.max(width * 1.35, height * 0.7);
      const breath = 0.75 + 0.25 * Math.sin(time * 0.5 + i * 2.4);
      setAlpha(ctx, (0.3 + 0.12 * energy) * breath * alpha);
      ctx.save();
      ctx.translate(
        width * (0.42 + i * 0.2 + 0.05 * Math.sin(time * 0.16 + i * 3)),
        height * (0.13 + i * 0.14)
      );
      ctx.transform(1, -0.16, 0.16 * Math.sin(time * 0.27 + i), 1, 0, 0);
      drawCentred(ctx, veil, 0, 0, wide, height * 0.27);
      ctx.restore();
    });
    setAlpha(ctx, 0.36 * alpha);
    drawCentred(
      ctx,
      pinkGlow,
      width * 0.6,
      height * HORIZON,
      width * 1.9,
      height * 0.3
    );
    ctx.globalCompositeOperation = 'source-over';
  }

  /** A picture that repeats over the full width. */
  function drawStrip(
    ctx: Ctx,
    sprite: Sprite,
    scrolled: number,
    y: number,
    wide: number,
    tall: number,
    width: number
  ): void {
    // Whole pixels, so that no seam shows between two copies.
    const step = Math.max(Math.round(wide), 1);
    let x = -Math.round(fract(scrolled / step) * step);
    for (; x < width; x += step) ctx.drawImage(sprite, x, y, step, tall);
  }

  function drawRanges(ctx: Ctx, frame: SceneFrame, unit: number): void {
    const { width, height, minSide, time, alpha } = frame;
    ranges.forEach((range, i) => {
      const tall =
        Math.max(height * 0.29, minSide * 0.32) * (i === 0 ? 1 : 0.8);
      const wide = tall * (RANGE.width / RANGE.height);
      const scrolled = time * WALK_SPEED * unit * (0.03 + i * 0.05) + i * 170;
      setAlpha(ctx, solid(alpha) * (i === 0 ? 0.85 : 1));
      drawStrip(
        ctx,
        range,
        scrolled,
        height * (HORIZON + 0.05) - tall,
        wide,
        tall,
        width
      );
    });
  }

  function drawPlane(
    ctx: Ctx,
    frame: SceneFrame,
    unit: number,
    index: number
  ): void {
    const plane = PLANES[index];
    const drift = drifts[index];
    if (!plane || !drift) return;
    const { width, height, time, alpha, energy } = frame;
    const scrolled = time * WALK_SPEED * unit * plane.size;
    const size = unit * (0.45 + plane.size * 0.75);
    const wide = DRIFT.width * size;
    // The picture has some empty space over its snow.
    const tall =
      ((1 - plane.drift) * height) / (1 - DRIFT.crest / DRIFT.height);
    const top = height - tall;
    setAlpha(ctx, solid(alpha));
    drawStrip(ctx, drift, scrolled + index * 210, top, wide, tall, width);

    for (const { plane: home, at, kind, size: scale } of CRYSTALS) {
      const cluster = clusters[kind];
      if (home !== index || !cluster) continue;
      const crystal = unit * scale;
      const margin = CLUSTER.width * crystal;
      const span = Math.max(width, height * 0.6) * 1.25 + margin * 2;
      const x = (1 - fract(scrolled / span + 1 - at)) * span - margin;
      if (x > width + margin) continue;
      // Behind the animals of the same plane.
      const y = (plane.y - 0.012) * height;
      const breath = 0.8 + 0.2 * Math.sin(time * 0.9 + at * 20);
      ctx.globalCompositeOperation = 'lighter';
      setAlpha(ctx, (0.3 + 0.1 * energy) * breath * alpha);
      drawCentred(
        ctx,
        kind === 1 ? pinkGlow : lilacGlow,
        x,
        y - 60 * crystal,
        330 * crystal,
        290 * crystal
      );
      setAlpha(ctx, 0.34 * breath * alpha);
      drawCentred(ctx, pinkGlow, x, y, 260 * crystal, 44 * crystal);
      ctx.globalCompositeOperation = 'source-over';
      setAlpha(ctx, 0.86 * alpha);
      ctx.drawImage(
        cluster,
        x - (CLUSTER.width / 2) * crystal,
        y - CLUSTER.foot * crystal,
        CLUSTER.width * crystal,
        CLUSTER.height * crystal
      );
    }
  }

  function drawShadow(
    ctx: Ctx,
    x: number,
    y: number,
    unit: number,
    alpha: number
  ): void {
    setAlpha(ctx, 0.6 * alpha);
    drawCentred(ctx, shadow, x, y - unit, 250 * unit, 30 * unit);
  }

  /** Snow that covers the feet and flies up where they land. */
  function drawPowder(
    ctx: Ctx,
    x: number,
    y: number,
    unit: number,
    phase: number,
    alpha: number
  ): void {
    for (const [footX, offset] of [
      [-52, 0],
      [32, 0.25],
      [-46, 0.5],
      [38, 0.75],
    ] as const) {
      const age = fract(phase + offset) / 0.6;
      if (age >= 1) continue;
      setAlpha(ctx, 0.36 * (1 - age) * Math.min(age * 8, 1) * alpha);
      const landed = footX + HALF_STRIDE * (1 - 1.8 * age);
      drawCentred(
        ctx,
        snowGlow,
        x + landed * unit,
        y - (2 + 5 * age) * unit,
        (36 + 34 * age) * unit,
        (12 + 14 * age) * unit
      );
    }
  }

  function drawFarHerd(ctx: Ctx, frame: SceneFrame, unit: number): void {
    const shown = arrive(frame.crowd, 0.64);
    if (shown <= 0) return;
    const { width, height, time, alpha } = frame;
    const plane = PLANES[0];
    const size = unit * plane.size;
    const length = 1500 * size;
    const span = width + length * 1.1;
    // A bit faster than the others, so that it goes over the horizon.
    const lead = fract(time * 0.012 + 0.52) * span - length * 0.75;
    for (const { x, size: scale, phase } of FAR_HERD) {
      const own = size * scale;
      const turn = time / (CYCLE_SECONDS * 0.8 * Math.sqrt(scale)) + phase;
      setAlpha(ctx, solid(alpha) * shown);
      placeBox(
        ctx,
        poseAt(turn, true),
        lead + x * length * 1.2,
        plane.y * height,
        own
      );
    }
  }

  function drawFriends(ctx: Ctx, frame: SceneFrame, unit: number): void {
    const { width, height, time, alpha, crowd } = frame;
    const plane = PLANES[1];
    for (const { x, phase, size, after } of FRIENDS) {
      const shown = after > 0 ? arrive(crowd, after) : 1;
      if (shown <= 0) continue;
      const own = unit * plane.size * size;
      const turn = time / CYCLE_SECONDS + phase;
      const left = (x + 0.03 * Math.sin(time * 0.13 + phase * 9)) * width;
      const y = plane.y * height;
      drawShadow(ctx, left, y, own, alpha * shown);
      setAlpha(ctx, solid(alpha) * shown);
      placeBox(ctx, poseAt(turn, false), left, y, own);
      drawPowder(ctx, left, y, own, turn, alpha * shown);
    }
  }

  function drawFamily(ctx: Ctx, frame: SceneFrame, whole: number): void {
    const { width, height, time, alpha, crowd } = frame;
    const unit = whole * PLANES[2].size;
    const y = PLANES[2].y * height;
    const x = width * (0.63 + 0.02 * Math.sin(time * 0.17));
    const phase = time / CYCLE_SECONDS;
    drawShadow(ctx, x, y, unit, alpha);
    const child = arrive(crowd, 0.32);
    if (child > 0) {
      const small = unit * 0.46;
      // Short legs: more steps for the same way.
      const turn = time / (CYCLE_SECONDS * 0.46) + 0.3;
      const childX = x - 172 * unit;
      drawShadow(ctx, childX, y, small, alpha * child);
      setAlpha(ctx, solid(alpha) * child);
      calfStage.draw(
        ctx,
        calf,
        {
          phase: turn,
          time,
          trunk: swingTrunk(TRUNK_REACH, phase, 0.12),
          nod: 0.06,
        },
        childX,
        y,
        small
      );
      drawPowder(ctx, childX, y, small, turn, alpha * child);
    }
    setAlpha(ctx, solid(alpha));
    cowStage.draw(
      ctx,
      cow,
      { phase, time, trunk: swingTrunk(TRUNK_DOWN, phase, 0.5), nod: 0 },
      x,
      y,
      unit
    );
    drawPowder(ctx, x, y, unit, phase, alpha);
  }

  function drawBull(ctx: Ctx, frame: SceneFrame, unit: number): void {
    const shown = arrive(frame.crowd, 0.88);
    if (shown <= 0) return;
    const { width, height, time, alpha } = frame;
    const own = unit * PLANES[3].size;
    const y = PLANES[3].y * height;
    // It comes in from the side while it fades in.
    const x = width * 0.32 - (1 - shown) * 90 * own;
    const phase = time / CYCLE_SECONDS + 0.4;
    const call = 0.5 + 0.5 * Math.sin(time * 0.62 - 1.2);
    const raise = smoothstep(call * 1.7 - 0.25);
    const trunk = swingTrunk(TRUNK_DOWN, phase, 0.5 * (1 - raise * 0.6)).map(
      (angle, i) => lerp(angle, TRUNK_UP[i] ?? angle, raise)
    );
    drawShadow(ctx, x, y, own, alpha * shown);
    setAlpha(ctx, solid(alpha) * shown);
    bullStage.draw(
      ctx,
      bull,
      { phase, time, trunk, nod: 0.16 * raise },
      x,
      y,
      own
    );
    drawPowder(ctx, x, y, own, phase, alpha * shown);
  }

  function drawShards(ctx: Ctx, frame: SceneFrame, unit: number): void {
    const shown = arrive(frame.crowd, 0.88);
    if (shown <= 0) return;
    const { width, height, time, alpha } = frame;
    rising.forEach(({ x, at, size, pace, turn, phase }, i) => {
      const sprite = shards[i % shards.length];
      if (!sprite) return;
      const age = fract(at + time * pace);
      const light = Math.sin(Math.PI * age) * shown * alpha;
      const left = (x + 0.02 * Math.sin(time * 0.8 + phase)) * width;
      const y = height * lerp(0.98, 0.62, smoothstep(age * 0.9 + 0.05));
      const tall = 30 * size * unit;
      ctx.globalCompositeOperation = 'lighter';
      setAlpha(ctx, 0.3 * light);
      drawCentred(ctx, pinkGlow, left, y, tall * 2.4);
      ctx.globalCompositeOperation = 'source-over';
      setAlpha(ctx, 0.9 * light);
      ctx.save();
      ctx.translate(left, y);
      ctx.rotate(turn + 0.5 * Math.sin(time * 0.7 + phase));
      drawCentred(ctx, sprite, 0, 0, tall * 0.55, tall);
      ctx.restore();
    });
  }

  function drawWind(ctx: Ctx, frame: SceneFrame): void {
    const { width, height, time, alpha, energy } = frame;
    // Low clouds of snow that run over the plain.
    for (let i = 0; i < 6; i++) {
      const t = fract(i * 0.37 - time * (0.035 + i * 0.006));
      setAlpha(ctx, 0.13 * Math.sin(Math.PI * t) * alpha);
      drawCentred(
        ctx,
        snowGlow,
        (t * 1.8 - 0.4) * width,
        (0.64 + 0.062 * i) * height,
        width * 0.95,
        height * 0.05
      );
    }
    // All the lines have the same angle, so turn the canvas only once.
    const cos = 1 / Math.hypot(1, 0.3);
    const sin = -0.3 * cos;
    ctx.save();
    ctx.rotate(Math.atan2(sin, cos));
    for (let group = 0; group < 3; group++) {
      const pace = 0.07 + group * 0.045;
      setAlpha(ctx, (0.26 + group * 0.1) * alpha);
      for (let i = group; i < flakeCount; i += 3) {
        const flake = flakes[i];
        if (!flake) break;
        const x = fract(flake.x - time * pace * flake.pace) * width;
        const fall = fract(flake.y + time * pace * 0.32 * flake.pace);
        const y = fall * height + 7 * Math.sin(time * 1.4 + flake.phase);
        const long = flake.size * (1 + group * (1.1 + energy));
        drawLine(
          ctx,
          snowLine,
          x * cos + y * sin,
          y * cos - x * sin,
          long / cos,
          0.9 + group * 0.6
        );
      }
    }
    ctx.restore();
  }

  return {
    resize(width, height) {
      const unit = unitFor(Math.min(width, height), height);
      cowStage.resize(unit);
      calfStage.resize(unit * 0.46);
      bullStage.resize(unit * PLANES[3].size);
      starCount = countForArea(width, height, 4_200, 50, MAX_STARS);
      flakeCount = countForArea(width, height, 5_000, 40, MAX_FLAKES);
    },
    update() {},
    draw(ctx, frame) {
      const unit = unitFor(frame.minSide, frame.height);
      drawSky(ctx, frame);
      drawRanges(ctx, frame, unit);
      drawPlane(ctx, frame, unit, 0);
      drawFarHerd(ctx, frame, unit);
      drawPlane(ctx, frame, unit, 1);
      drawFriends(ctx, frame, unit);
      drawPlane(ctx, frame, unit, 2);
      drawFamily(ctx, frame, unit);
      drawPlane(ctx, frame, unit, 3);
      drawBull(ctx, frame, unit);
      drawShards(ctx, frame, unit);
      drawWind(ctx, frame);
    },
  };
};
