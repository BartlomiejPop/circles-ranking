import {
  createGlow,
  createTail,
  createTwinkle,
  drawCentred,
  setAlpha,
  type Sprite,
} from '../canvas';
import { fill, fract, lerp, random, smoothstep, TAU } from '../math';
import { withAlpha } from '../palette';
import type { SceneFactory, SceneFrame } from '../types';
import { fillTuft, paintPicture } from './finaleShared';
import {
  addBlob,
  addFurryBlob,
  addLimb,
  arrive,
  solid,
  type Point,
} from './lateShared';
import { createPart, drawPart, noise, type Part } from './midShared';

type Ctx = CanvasRenderingContext2D;

// ------------------------------------------------------------ The griffin
// One unit is about 1% of the length of its body. It looks to the right.

const PLUME = ['#7d4a1f', '#a86a2a', '#cf9440', '#ecc27a', '#fbe6bd'] as const;
const FUR = { light: '#d99a4a', mid: '#b0702f', deep: '#6b3d1c' } as const;
const FAR_FUR = '#5d361c';
const HORN = { light: '#ffd35c', mid: '#e39a26', deep: '#8a4f14' } as const;
const CLAW = '#2a1a1c';

interface WingLook {
  long: string;
  middle: string;
  short: string;
  arm: string;
  edge: string;
}
const NEAR_WING: WingLook = {
  long: '#59402f',
  middle: '#94602c',
  short: '#c98d3d',
  arm: '#e8ba6a',
  edge: '#ffd98a',
};
const FAR_WING: WingLook = {
  long: '#3a2a26',
  middle: '#593a22',
  short: '#74502a',
  arm: '#8a6233',
  edge: '#b98a48',
};

interface WingPose {
  /** How far the arm and the hand are lifted, in radians. 0 is flat. */
  arm: number;
  hand: number;
  /** Turns the wing back, as in a dive or a half-closed wing. */
  sweep: number;
  /** 1 is the wing at the side of the player, -1 is the other one. */
  side: 1 | -1;
}

const WRIST = 54;
const WING_SIZE = 1.2;

/**
 * The wing is a flat plan: `span` goes out to the tip, `chord` goes back.
 * This folds the plan at the wrist and looks at it a bit from above, so a
 * wing that beats gets shorter in the right way.
 */
function onWing(pose: WingPose, span: number, chord: number): Point {
  const cos = Math.cos(pose.sweep);
  const sin = Math.sin(pose.sweep);
  const out = span * cos - chord * sin;
  const back = span * sin + chord * cos;
  const inner = Math.min(out, WRIST);
  const outer = Math.max(out - WRIST, 0);
  const up = inner * Math.sin(pose.arm) + outer * Math.sin(pose.hand);
  const aside = inner * Math.cos(pose.arm) + outer * Math.cos(pose.hand);
  return [
    (aside * 0.16 - back) * WING_SIZE,
    (pose.side * aside * 0.34 - up) * WING_SIZE,
  ];
}

function traceFeather(
  ctx: Ctx,
  pose: WingPose,
  span: number,
  chord: number,
  angle: number,
  length: number,
  half: number
): void {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const at = (along: number, across: number): Point =>
    onWing(
      pose,
      span + cos * along * length - sin * across * half,
      chord + sin * along * length + cos * across * half
    );
  const root = at(0, 0);
  const tip = at(1, 0.35);
  const a = at(0.25, 1.2);
  const b = at(0.96, 1.25);
  const c = at(0.86, -1.1);
  const d = at(0.25, -1.2);
  ctx.beginPath();
  ctx.moveTo(root[0], root[1]);
  ctx.bezierCurveTo(a[0], a[1], b[0], b[1], tip[0], tip[1]);
  ctx.bezierCurveTo(c[0], c[1], d[0], d[1], root[0], root[1]);
}

function drawWing(ctx: Ctx, pose: WingPose, look: WingLook): void {
  ctx.lineWidth = 0.9;
  const row = (color: string, size: number, half: number, edge: number) => {
    ctx.fillStyle = color;
    ctx.strokeStyle = withAlpha(look.edge, edge);
    const feather = (
      span: number,
      chord: number,
      angle: number,
      length: number
    ) => {
      traceFeather(ctx, pose, span, chord, angle, length * size, half);
      ctx.fill();
      ctx.stroke();
    };
    for (let i = 0; i < 9; i++) {
      const t = i / 8;
      feather(
        lerp(2, 44, t),
        lerp(5, 0, t),
        lerp(1.72, 1.32, t),
        lerp(48, 66, t)
      );
    }
    for (let i = 0; i < 9; i++) {
      const t = i / 8;
      feather(
        lerp(46, 58, t),
        lerp(0, -9, t),
        lerp(1.24, 0.1, t),
        lerp(70, 94, Math.sin(t * 2.2))
      );
    }
  };
  row(look.long, 1, 6.6, 0.5);
  row(look.middle, 0.62, 6.2, 0.42);
  row(look.short, 0.36, 5.4, 0.4);

  const joints = [
    onWing(pose, -4, 4),
    onWing(pose, 26, 0),
    onWing(pose, WRIST, -9),
    onWing(pose, 72, -6),
  ];
  ctx.fillStyle = look.arm;
  ctx.beginPath();
  addLimb(ctx, joints, [20, 14, 11, 2]);
  ctx.fill();
  for (let i = 0; i < 11; i++) {
    const t = i / 10;
    const root = onWing(pose, lerp(0, 60, t), lerp(1, -8, t));
    const tip = onWing(pose, lerp(-2, 70, t), lerp(17, 5, t));
    fillTuft(
      ctx,
      root[0],
      root[1],
      (root[0] + tip[0]) / 2,
      (root[1] + tip[1]) / 2,
      tip[0],
      tip[1],
      8
    );
  }
}

/** The head of an eagle. 0, 0 is the middle of the skull. */
function drawHead(ctx: Ctx): void {
  // The far ear tuft.
  ctx.fillStyle = PLUME[1];
  fillTuft(ctx, 3, -13, -1, -27, -9, -38, 9);

  ctx.fillStyle = '#6b2a1c';
  ctx.beginPath();
  ctx.moveTo(10, 3);
  ctx.lineTo(32, 4);
  ctx.lineTo(24, 11);
  ctx.lineTo(9, 10);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = HORN.mid;
  ctx.beginPath();
  ctx.moveTo(6, 8);
  ctx.bezierCurveTo(14, 9, 20, 9, 28, 8);
  ctx.bezierCurveTo(26, 14, 18, 16, 8, 15);
  ctx.closePath();
  ctx.fill();

  const beak = ctx.createLinearGradient(14, -10, 36, 14);
  beak.addColorStop(0, HORN.light);
  beak.addColorStop(0.55, HORN.mid);
  beak.addColorStop(1, HORN.deep);
  ctx.fillStyle = beak;
  ctx.beginPath();
  ctx.moveTo(10, -11);
  ctx.bezierCurveTo(20, -16, 33, -13, 38, -2);
  ctx.bezierCurveTo(41, 5, 40, 12, 36, 18);
  ctx.bezierCurveTo(35, 11, 32, 7, 26, 6);
  ctx.bezierCurveTo(20, 5, 14, 7, 7, 6);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = HORN.deep;
  ctx.beginPath();
  ctx.moveTo(20, -7);
  ctx.quadraticCurveTo(25, -8, 26, -4);
  ctx.quadraticCurveTo(23, -4, 20, -7);
  ctx.fill();

  const skull = ctx.createLinearGradient(0, -18, 0, 16);
  skull.addColorStop(0, '#fff3d6');
  skull.addColorStop(1, PLUME[3]);
  ctx.fillStyle = skull;
  ctx.beginPath();
  ctx.moveTo(15, -11);
  ctx.bezierCurveTo(10, -19, -4, -21, -13, -14);
  ctx.bezierCurveTo(-24, -4, -22, 12, -10, 17);
  ctx.bezierCurveTo(0, 18, 8, 14, 13, 6);
  ctx.bezierCurveTo(17, 1, 17, -6, 15, -11);
  ctx.closePath();
  ctx.fill();
  for (let i = 0; i < 6; i++) {
    const y = lerp(-13, 15, i / 5);
    fillTuft(ctx, -8, y, -20, y + 1, -31, y + 7, 9);
  }

  // Dark feathers behind the eye, and a heavy brow: a proud look ahead.
  ctx.fillStyle = PLUME[1];
  fillTuft(ctx, 8, -3, -4, -3, -17, 4, 6);
  ctx.fillStyle = '#ffb52e';
  ctx.beginPath();
  ctx.moveTo(1, -6);
  ctx.lineTo(11, -3);
  ctx.quadraticCurveTo(6, 2, 1, -6);
  ctx.fill();
  ctx.fillStyle = CLAW;
  ctx.fillRect(6, -4.6, 2.4, 3.4);
  fillTuft(ctx, 14, -4, 6, -8, -6, -10, 4);

  ctx.fillStyle = PLUME[4];
  fillTuft(ctx, -5, -13, -13, -28, -26, -40, 12);
  ctx.fillStyle = PLUME[2];
  fillTuft(ctx, -6, -15, -13, -27, -23, -36, 5);
}

/** Rows of feathers from the chest up to the head, like tiles on a roof. */
function drawNeck(
  ctx: Ctx,
  from: Point,
  to: Point,
  wideFrom: number,
  wideTo: number
): void {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const length = Math.hypot(dx, dy) || 1;
  const ax = dx / length;
  const ay = dy / length;
  const rows = 9;
  ctx.fillStyle = PLUME[1];
  ctx.beginPath();
  addLimb(
    ctx,
    [from, [from[0] + dx * 0.5, from[1] + dy * 0.5], to],
    [wideFrom, (wideFrom + wideTo) * 0.47, wideTo]
  );
  ctx.fill();
  for (let row = 0; row < rows; row++) {
    const t = row / (rows - 1);
    const half = lerp(wideFrom, wideTo, Math.sqrt(t)) * 0.44;
    for (let i = 0; i < 7; i++) {
      const across = ((i + (row % 2) * 0.5) / 6.5) * 2 - 1;
      const tone = t * 3.4 + noise(row * 9 + i) * 0.9;
      ctx.fillStyle = PLUME[Math.min(Math.floor(tone), 4)] as string;
      const x = from[0] + dx * t - ay * across * half;
      const y = from[1] + dy * t + ax * across * half;
      const long = lerp(27, 17, t);
      const splay = across * long * 0.35;
      fillTuft(
        ctx,
        x,
        y,
        x - ax * long * 0.5 - ay * splay,
        y - ay * long * 0.5 + ax * splay,
        x - ax * long - ay * splay * 1.1,
        y - ay * long + ax * splay * 1.1 + 2,
        lerp(12, 9, t)
      );
    }
  }
}

/** A foot of an eagle: scales, three toes and long claws. */
function drawTalon(
  ctx: Ctx,
  joints: readonly Point[],
  angle: number,
  open: number,
  far: boolean
): void {
  const end = joints[joints.length - 1] as Point;
  ctx.fillStyle = far ? HORN.deep : HORN.mid;
  ctx.beginPath();
  addLimb(ctx, joints, [9, 7, 6]);
  ctx.fill();
  ctx.save();
  ctx.translate(end[0], end[1]);
  ctx.rotate(angle);
  for (const [turn, long] of [
    [2.7, 9],
    [open, 14],
    [0, 16],
    [-open, 14],
  ] as const) {
    ctx.save();
    ctx.rotate(turn);
    ctx.fillStyle = CLAW;
    fillTuft(ctx, long - 3, 0, long + 6, 0, long + 9, 8, 5);
    ctx.fillStyle = far ? HORN.deep : HORN.light;
    ctx.beginPath();
    addLimb(
      ctx,
      [
        [-2, 0],
        [long * 0.5, -1.5],
        [long, 0],
      ],
      [6, 5.4, 4]
    );
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

function drawPaw(ctx: Ctx, x: number, y: number, angle: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.beginPath();
  addBlob(ctx, [
    [-7, -5],
    [3, -7],
    [12, -4],
    [14, 2],
    [10, 5],
    [-5, 5],
  ]);
  ctx.fill();
  ctx.strokeStyle = withAlpha(FUR.deep, 0.8);
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(8, 0);
  ctx.lineTo(9, 4.6);
  ctx.moveTo(4, 0.6);
  ctx.lineTo(4.6, 4.8);
  ctx.stroke();
  ctx.restore();
}

function drawTail(ctx: Ctx, joints: readonly Point[], far = false): void {
  const last = joints[joints.length - 1] as Point;
  const before = joints[joints.length - 2] as Point;
  const angle = Math.atan2(last[1] - before[1], last[0] - before[0]);
  ctx.fillStyle = far ? FUR.deep : FUR.mid;
  ctx.beginPath();
  addLimb(
    ctx,
    joints,
    joints.map((_, i) => lerp(9, 4.4, i / (joints.length - 1)))
  );
  ctx.fill();
  for (let i = 0; i < 5; i++) {
    const spread = (((i * 2) % 5) - 2) * 0.24;
    ctx.fillStyle = i < 3 ? PLUME[0] : PLUME[2];
    fillTuft(
      ctx,
      last[0] - Math.cos(angle) * 4,
      last[1] - Math.sin(angle) * 4,
      last[0] + Math.cos(angle + spread * 2) * 12,
      last[1] + Math.sin(angle + spread * 2) * 12,
      last[0] + Math.cos(angle + spread) * 28,
      last[1] + Math.sin(angle + spread) * 28,
      11
    );
  }
}

/** Gold light from the storm below, cold light from the sky above. */
function lightUp(ctx: Ctx, top: number, bottom: number): void {
  const light = ctx.createLinearGradient(0, top, 0, bottom);
  light.addColorStop(0, withAlpha('#5a6fb0', 0.3));
  light.addColorStop(0.45, withAlpha('#2a1a20', 0.12));
  light.addColorStop(1, withAlpha('#ffc04a', 0.32));
  ctx.globalCompositeOperation = 'source-atop';
  ctx.fillStyle = light;
  ctx.fillRect(-400, top - 200, 800, bottom - top + 400);
  ctx.globalCompositeOperation = 'source-over';
}

function furGradient(ctx: Ctx, top: number, bottom: number): CanvasGradient {
  const coat = ctx.createLinearGradient(0, top, 0, bottom);
  coat.addColorStop(0, FUR.light);
  coat.addColorStop(0.55, FUR.mid);
  coat.addColorStop(1, FUR.deep);
  return coat;
}

const FLYER = { width: 300, height: 352, originX: 165, originY: 212 } as const;
const FLYER_SCALE = 1.9;
const POSES = 18;
const BEAT_SECONDS = 1.15;
const SHOULDER: Point = [16, -17];

/** The wings go down faster than they come up. */
function wingsAt(turn: number, side: 1 | -1): WingPose {
  const phase = turn * TAU + 0.45 * Math.sin(turn * TAU);
  const late = phase - 0.75;
  return {
    arm: 0.42 + 0.72 * Math.cos(phase),
    hand: 0.32 + 0.98 * Math.cos(late),
    // The hand folds a little on the way up.
    sweep: 0.14 - 0.16 * Math.sin(phase),
    side,
  };
}

const DIVE = { arm: 1.02, hand: 0.72, sweep: 0.86 } as const;

/** @param turn part of the wing beat, or null for the dive. */
function drawFlyer(ctx: Ctx, turn: number | null): void {
  const beat = (turn ?? 0.2) * TAU;
  const wing = (side: 1 | -1): WingPose =>
    turn === null ? { ...DIVE, side } : wingsAt(turn, side);
  const kick = 4 * Math.sin(beat + 0.8);

  ctx.save();
  ctx.translate(SHOULDER[0] + 7, SHOULDER[1] - 2);
  drawWing(ctx, wing(-1), FAR_WING);
  ctx.restore();

  drawTail(ctx, [
    [-50, -12],
    [-72, -16 + 3 * Math.sin(beat)],
    [-94, -8 + 7 * Math.sin(beat - 0.8)],
    [-114, -14 + 11 * Math.sin(beat - 1.6)],
    [-128, -28 + 13 * Math.sin(beat - 2.3)],
  ]);

  ctx.fillStyle = FAR_FUR;
  ctx.beginPath();
  addLimb(
    ctx,
    [
      [-34, 0],
      [-40, 24 + kick * 0.4],
      [-66, 30 + kick],
      [-80, 42 + kick],
    ],
    [30, 19, 9, 8]
  );
  ctx.fill();
  drawPaw(ctx, -82, 44 + kick, 2.3);
  drawTalon(
    ctx,
    [
      [38, 14],
      [48, 30 - kick * 0.3],
      [66, 32 - kick * 0.5],
    ],
    0.5,
    0.5,
    true
  );

  const coat = furGradient(ctx, -26, 36);
  ctx.fillStyle = coat;
  ctx.beginPath();
  addFurryBlob(
    ctx,
    [
      [34, -20],
      [8, -21],
      [-20, -20],
      [-44, -23],
      [-58, -12],
      [-56, 6],
      [-38, 14],
      [-14, 12],
      [12, 20],
      [36, 18],
      [46, 0],
    ],
    4,
    -0.9,
    0.3
  );
  ctx.fill();

  ctx.fillStyle = coat;
  ctx.beginPath();
  addFurryBlob(
    ctx,
    [
      [-28, -14],
      [-20, 8],
      [-34, 26 - kick * 0.4],
      [-50, 31 - kick * 0.6],
      [-60, 22],
      [-58, -8],
    ],
    4,
    -0.8,
    0.5
  );
  addLimb(
    ctx,
    [
      [-46, 20 - kick * 0.4],
      [-66, 24 - kick],
      [-88, 20 - kick],
      [-102, 28 - kick],
    ],
    [26, 15, 9, 8]
  );
  ctx.fill();
  drawPaw(ctx, -104, 30 - kick, 2.5);

  // Feathered thigh, then the bare leg of the eagle.
  drawTalon(
    ctx,
    [
      [27, 24],
      [38, 40 + kick * 0.3],
      [58, 45 + kick * 0.5],
    ],
    0.55,
    0.5,
    false
  );
  for (let i = 0; i < 7; i++) {
    ctx.fillStyle = PLUME[1 + (i % 2)] as string;
    fillTuft(
      ctx,
      16 + i * 4,
      4,
      14 + i * 4,
      22,
      24 + i * 3 - (i % 3) * 4,
      38 - Math.abs(i - 3) * 2,
      13
    );
  }

  const nod = 2 * Math.sin(beat + 2);
  drawNeck(ctx, [26, -1], [68, -30 + nod], 44, 25);
  ctx.save();
  ctx.translate(76, -36 + nod);
  ctx.rotate(0.06 + 0.03 * Math.sin(beat));
  drawHead(ctx);
  ctx.restore();

  ctx.save();
  ctx.translate(SHOULDER[0], SHOULDER[1] + 5);
  drawWing(ctx, wing(1), NEAR_WING);
  ctx.restore();
  lightUp(ctx, -120, 60);
}

// The griffin on the ledge. Its feet are at y = 0.
interface Perched {
  body: Part;
  head: Part;
  nearWing: Part;
  farWing: Part;
}
const PERCH_DETAIL = 1.7;
const PERCH_NECK: Point = [47, -106];
const PERCH_SHOULDER: Point = [12, -76];

function createPerched(): Perched {
  const wing = (side: 1 | -1, look: WingLook) =>
    createPart(-165, -165, 40, 64, PERCH_DETAIL, ctx => {
      drawWing(ctx, { arm: 1.12, hand: 0.98, sweep: 0.62, side }, look);
      lightUp(ctx, -130, 40);
    });
  const body = createPart(-80, -130, 80, 12, PERCH_DETAIL, ctx => {
    ctx.fillStyle = FAR_FUR;
    ctx.beginPath();
    addLimb(
      ctx,
      [
        [-30, -54],
        [-20, -30],
        [-36, -16],
        [-32, -5],
      ],
      [30, 19, 9, 9]
    );
    ctx.fill();
    drawPaw(ctx, -30, -5, 0);
    drawTalon(
      ctx,
      [
        [38, -40],
        [46, -20],
        [46, -5],
      ],
      0.05,
      0.3,
      true
    );

    const coat = furGradient(ctx, -84, -18);
    ctx.fillStyle = coat;
    ctx.beginPath();
    addFurryBlob(
      ctx,
      [
        [30, -86],
        [6, -80],
        [-20, -73],
        [-42, -74],
        [-57, -62],
        [-54, -44],
        [-34, -36],
        [-8, -34],
        [20, -32],
        [42, -44],
        [46, -66],
      ],
      4,
      -0.6,
      0.6
    );
    ctx.fill();
    ctx.beginPath();
    addFurryBlob(
      ctx,
      [
        [-28, -66],
        [-20, -44],
        [-28, -26],
        [-44, -22],
        [-58, -36],
        [-57, -60],
      ],
      4,
      -0.6,
      0.7
    );
    addLimb(
      ctx,
      [
        [-40, -34],
        [-46, -24],
        [-56, -16],
        [-52, -5],
      ],
      [28, 18, 10, 10]
    );
    ctx.fill();
    drawPaw(ctx, -49, -5, 0);

    drawTalon(
      ctx,
      [
        [27, -34],
        [29, -18],
        [28, -4],
      ],
      0.05,
      0.3,
      false
    );
    for (let i = 0; i < 7; i++) {
      ctx.fillStyle = PLUME[1 + (i % 2)] as string;
      fillTuft(
        ctx,
        14 + i * 4,
        -52,
        13 + i * 4,
        -36,
        20 + i * 2.6,
        -18 - Math.abs(i - 3) * 3,
        13
      );
    }
    drawNeck(ctx, [27, -58], [44, -100], 46, 26);
    lightUp(ctx, -140, 0);
  });
  const head = createPart(-45, -50, 50, 35, PERCH_DETAIL, ctx => {
    drawHead(ctx);
    lightUp(ctx, -60, 90);
  });
  return {
    body,
    head,
    nearWing: wing(1, NEAR_WING),
    farWing: wing(-1, FAR_WING),
  };
}

// ------------------------------------------------------------- The storm

const TILE_WIDTH = 900;
const TILE_HEIGHT = 380;

function createPuff(lit: string, body: string, rim: number): Sprite {
  return paintPicture(160, 160, 1, 80, 80, ctx => {
    const shape = ctx.createRadialGradient(0, 0, 0, 0, 0, 80);
    shape.addColorStop(0, withAlpha(body, 1));
    shape.addColorStop(0.7, withAlpha(body, 0.95));
    shape.addColorStop(0.88, withAlpha(body, 0.42));
    shape.addColorStop(1, withAlpha(body, 0));
    ctx.fillStyle = shape;
    ctx.fillRect(-80, -80, 160, 160);
    ctx.globalCompositeOperation = 'source-atop';
    const cap = ctx.createRadialGradient(-10, -84, 0, -10, -84, 78);
    cap.addColorStop(0, withAlpha(lit, rim));
    cap.addColorStop(0.35, withAlpha(lit, rim * 0.5));
    cap.addColorStop(1, withAlpha(lit, 0));
    ctx.fillStyle = cap;
    ctx.fillRect(-80, -80, 160, 160);
  });
}

/** A row of clouds that joins at its two ends. The light is at the top. */
function createBank(
  lit: string,
  body: string,
  deep: string,
  rim: number,
  heaps: number
): Sprite {
  const puff = createPuff(lit, body, rim);
  return paintPicture(TILE_WIDTH, TILE_HEIGHT, 1, 0, 0, ctx => {
    const floor = 190;
    for (let heap = 0; heap < heaps; heap++) {
      const middle = ((heap + random(-0.25, 0.25)) / heaps) * TILE_WIDTH;
      const reach = (TILE_WIDTH / heaps) * random(0.55, 0.9);
      const tall = random(50, 135);
      const count = 17;
      for (let i = 0; i < count; i++) {
        const t = i / (count - 1);
        const across = random(-1, 1) * Math.sqrt(t);
        const y = floor - tall * (1 - t) * (1 - across * across * 0.4) + t * 30;
        const size = lerp(74, 150, t) * random(0.75, 1.2);
        for (const shift of [-TILE_WIDTH, 0, TILE_WIDTH]) {
          const x = middle + across * reach + shift;
          drawCentred(ctx, puff, x, y, size * 1.15, size);
        }
      }
    }
    const depth = ctx.createLinearGradient(0, 110, 0, TILE_HEIGHT);
    depth.addColorStop(0, withAlpha(deep, 0));
    depth.addColorStop(0.45, withAlpha(deep, 0.85));
    depth.addColorStop(0.6, withAlpha(deep, 1));
    depth.addColorStop(1, withAlpha(deep, 1));
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = depth;
    ctx.fillRect(0, 0, TILE_WIDTH, TILE_HEIGHT);
    ctx.globalCompositeOperation = 'destination-over';
    ctx.fillStyle = deep;
    ctx.fillRect(0, 226, TILE_WIDTH, TILE_HEIGHT - 226);
  });
}

/** A free cloud with gold light on its belly. */
function createCloud(seed: number): Sprite {
  const puff = createPuff('#e0a04a', '#2a2731', 0.7);
  return paintPicture(420, 220, 1, 210, 110, ctx => {
    // The puff has its light at the top, so paint the cloud upside down.
    ctx.scale(1, -1);
    for (let i = 0; i < 34; i++) {
      const t = i / 33;
      const x = (noise(seed + i) * 2 - 1) * 140;
      const swell = 1 - (x / 170) ** 2;
      const y = lerp(-1, 1, t) * -34 * swell + (noise(seed + i * 3) - 0.5) * 26;
      const size = lerp(56, 104, noise(seed + i * 5)) * (0.45 + 0.6 * swell);
      drawCentred(ctx, puff, x, y, size * 1.3, size);
    }
  });
}

/** A thin far bolt. It is only seen through the glow around it. */
function createBolt(seed: number): Sprite {
  return paintPicture(120, 200, 1, 60, 0, ctx => {
    ctx.lineCap = 'round';
    const line = (
      x: number,
      y: number,
      steps: number,
      lean: number,
      key: number
    ) => {
      ctx.moveTo(x, y);
      for (let i = 0; i < steps; i++) {
        x += (noise(key + i) - 0.5) * 22 + lean;
        y += 9 + noise(key + i * 7) * 10;
        ctx.lineTo(x, y);
        if (steps > 4 && (i === 3 || i === 6)) {
          line(x, y, 4, i === 3 ? 7 : -7, key + 31 + i);
          ctx.moveTo(x, y);
        }
      }
    };
    ctx.beginPath();
    line(0, 4, 11, 0, seed);
    for (const [width, color] of [
      [7, withAlpha('#8fb4ff', 0.14)],
      [3, withAlpha('#b8ccff', 0.3)],
      [1.2, withAlpha('#f2f5ff', 0.8)],
    ] as const) {
      ctx.lineWidth = width;
      ctx.strokeStyle = color;
      ctx.stroke();
    }
  });
}

// ----------------------------------------------------------- The islands

interface IslandLook {
  seed: number;
  /** Half of the width, in units. The top is at y = 0. */
  half: number;
  depth: number;
  /** x, height and thickness. */
  pillars: readonly (readonly [number, number, number])[];
  beam?: readonly [from: number, to: number, y: number];
}

function drawPillar(ctx: Ctx, x: number, tall: number, wide: number): void {
  const half = wide / 2;
  const stone = ctx.createLinearGradient(x - half, 0, x + half, 0);
  stone.addColorStop(0, '#8d7452');
  stone.addColorStop(0.35, '#6a5747');
  stone.addColorStop(1, '#3a2f33');
  ctx.fillStyle = stone;
  ctx.beginPath();
  ctx.moveTo(x - half, 3);
  ctx.lineTo(x - half * 0.86, -tall + 4);
  // The broken edge.
  ctx.lineTo(x - half * 0.3, -tall - 5);
  ctx.lineTo(x + half * 0.1, -tall + 2);
  ctx.lineTo(x + half * 0.5, -tall - 2);
  ctx.lineTo(x + half * 0.86, -tall + 7);
  ctx.lineTo(x + half, 3);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(x - half * 1.4, -4, wide * 1.4, 7);
  ctx.strokeStyle = withAlpha('#1c1519', 0.55);
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (const side of [-0.45, 0, 0.45]) {
    ctx.moveTo(x + side * half, -5);
    ctx.lineTo(x + side * half * 0.9, -tall + 8);
  }
  for (let y = 17; y < tall - 6; y += 17) {
    ctx.moveTo(x - half, -y);
    ctx.lineTo(x + half, -y);
  }
  ctx.stroke();
}

function createIsland(look: IslandLook, detail: number): Part {
  const { seed, half, depth, pillars, beam } = look;
  return createPart(-half - 14, -110, half + 14, depth + 12, detail, ctx => {
    for (const [x, tall, wide] of pillars) drawPillar(ctx, x, tall, wide);
    if (beam) {
      const [from, to, y] = beam;
      ctx.fillStyle = '#75604a';
      ctx.beginPath();
      ctx.moveTo(from, -y - 9);
      ctx.lineTo(to - 5, -y - 9);
      ctx.lineTo(to, -y - 4);
      ctx.lineTo(to - 8, -y + 1);
      ctx.lineTo(from, -y + 1);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#a58453';
      ctx.fillRect(from - 2, -y - 11, to - from - 6, 2.4);
    }

    const steps = 13;
    const edge: Point[] = [];
    for (let i = 0; i <= steps; i++) {
      const x = 1 - (2 * i) / steps;
      const body = (1 - Math.abs(x) ** 1.7) * depth;
      const tooth = i % 2 === 0 ? 0.62 : 1;
      const y = body * tooth * (0.78 + 0.22 * noise(seed + i));
      edge.push([x * half, Math.max(y, 6)]);
    }
    const rock = ctx.createLinearGradient(0, 0, 0, depth);
    rock.addColorStop(0, '#2c2329');
    rock.addColorStop(0.5, '#493629');
    rock.addColorStop(1, '#a06a26');
    ctx.fillStyle = rock;
    ctx.beginPath();
    ctx.moveTo(-half, 0);
    ctx.lineTo(half, 0);
    for (const [x, y] of edge) ctx.lineTo(x, y);
    ctx.closePath();
    ctx.fill();
    // Facets: one side of each tooth is in the shadow.
    for (let i = 1; i < steps; i += 2) {
      const tip = edge[i] as Point;
      const next = edge[i + 1] as Point;
      const before = edge[i - 1] as Point;
      const topX = tip[0] * 0.86;
      ctx.fillStyle = withAlpha('#120c12', 0.42);
      ctx.beginPath();
      ctx.moveTo(topX, 5);
      ctx.lineTo(tip[0], tip[1]);
      ctx.lineTo(before[0], before[1]);
      ctx.lineTo(before[0] * 0.92, 5);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = withAlpha('#ffc562', 0.55);
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(tip[0], tip[1]);
      ctx.lineTo(next[0], next[1]);
      ctx.stroke();
    }
    // Dry grass hangs over the edge.
    const blades = Math.round(half * 0.9);
    for (let i = 0; i < blades; i++) {
      const x = lerp(-half, half, (i + 0.5) / blades);
      const lean = (noise(seed + i * 3) - 0.5) * 8;
      ctx.fillStyle = ['#4d4426', '#66592c', '#837038'][i % 3] as string;
      fillTuft(ctx, x, -2, x + lean, 5, x + lean * 1.3, 8 + (i % 4) * 3, 6);
      fillTuft(ctx, x, 2, x + lean * 0.5, -4, x + lean, -5 - (i % 3) * 3, 4);
    }
    ctx.fillStyle = '#5b4f2b';
    ctx.fillRect(-half + 2, -2, half * 2 - 4, 4);
  });
}

const RUIN: IslandLook = {
  seed: 3,
  half: 100,
  depth: 104,
  pillars: [
    [-58, 74, 17],
    [-24, 78, 17],
    [26, 42, 17],
    [62, 20, 17],
  ],
  beam: [-72, 0, 74],
};
const ROCK: IslandLook = {
  seed: 11,
  half: 74,
  depth: 88,
  pillars: [
    [-34, 58, 13],
    [30, 30, 13],
  ],
};
const LEDGE: IslandLook = {
  seed: 23,
  half: 118,
  depth: 96,
  pillars: [
    [-98, 44, 16],
    [101, 82, 17],
  ],
};

/** `fall` is the x of the waterfall, in units of the island. */
const ISLANDS = [
  { look: 0, x: 0.13, y: 0.245, size: 0.3, alpha: 0.5, fall: 78, phase: 0 },
  { look: 1, x: 0.93, y: 0.37, size: 0.26, alpha: 0.42, fall: -52, phase: 2 },
  { look: 1, x: 0.7, y: 0.565, size: 0.13, alpha: 0.42, fall: 48, phase: 4 },
  { look: 0, x: 0.03, y: 0.64, size: 0.42, alpha: 0.8, fall: 80, phase: 1 },
] as const;

const FLOORS = [
  { bank: 0, y: 0.7, size: 0.95, speed: 0.012 },
  { bank: 0, y: 0.775, size: 1.2, speed: 0.028 },
  { bank: 1, y: 0.87, size: 1.45, speed: 0.06 },
] as const;

const DRIFTERS = [
  { cloud: 0, x: 0.1, y: 0.32, size: 0.95, speed: 0.006, alpha: 0.36 },
  { cloud: 1, x: 0.75, y: 0.23, size: 0.8, speed: 0.009, alpha: 0.36 },
  { cloud: 1, x: 0.35, y: 0.6, size: 0.85, speed: 0.012, alpha: 0.4 },
  { cloud: 0, x: 0.95, y: 0.66, size: 1.05, speed: 0.015, alpha: 0.43 },
] as const;

/** Places in the wedge that the far flight keeps. */
const FLIGHT = [
  { back: 0, side: 0, size: 1 },
  { back: 0.12, side: -0.045, size: 0.86 },
  { back: 0.13, side: 0.05, size: 0.9 },
  { back: 0.25, side: -0.08, size: 0.76 },
  { back: 0.27, side: 0.09, size: 0.8 },
] as const;

const FLASH_SECONDS = 2.2;
/** Slow and rare, for players who are sensitive to light. */
const FLASH_PAUSE = 2.8;
const DIVE_EVERY = 9;
const DIVE_SECONDS = 3.4;
const MAX_EMBERS = 34;

/** Stage 14: the king of the storm above the lost islands. */
export const createThunderGriffin: SceneFactory = palette => {
  const gold = createGlow('#ffb340');
  const cold = createGlow(palette.accentAlt, 256);
  const water = createTail('#cfe0ff');
  const ember = createTwinkle(palette.accent);
  const spark = createTwinkle(palette.accentAlt);
  const banks = [
    createBank('#ffc466', '#2e2a36', '#17131c', 0.8, 5),
    createBank('#e0a04a', '#1c1922', '#08070c', 0.7, 4),
  ];
  const roof = createBank('#e2a246', '#22202b', '#0a090f', 0.7, 4);
  const clouds = [createCloud(5), createCloud(40)];
  const bolts = [createBolt(2), createBolt(17)];
  const islands = [createIsland(RUIN, 1.5), createIsland(ROCK, 1.2)];
  const poses = new Map<number, Sprite>();
  let divePose: Sprite | null = null;
  let perched: Perched | null = null;
  let ledge: Part | null = null;

  const embers = fill(MAX_EMBERS, () => ({
    x: Math.random(),
    at: Math.random(),
    size: random(0.012, 0.03),
    pace: random(0.03, 0.08),
    phase: random(0, TAU),
  }));
  const flash = { x: 0.3, y: 0.2, size: 1, bolt: 0, age: FLASH_SECONDS };
  let nextFlashIn = 1;

  const paintFlyer = (turn: number | null): Sprite =>
    paintPicture(
      FLYER.width,
      FLYER.height,
      FLYER_SCALE,
      FLYER.originX,
      FLYER.originY,
      ctx => drawFlyer(ctx, turn)
    );

  function poseAt(turn: number): Sprite {
    const index = Math.floor(fract(turn) * POSES) % POSES;
    let pose = poses.get(index);
    if (!pose) {
      pose = paintFlyer(index / POSES);
      poses.set(index, pose);
    }
    return pose;
  }

  function placeFlyer(
    ctx: Ctx,
    pose: Sprite,
    x: number,
    y: number,
    unit: number
  ): void {
    ctx.drawImage(
      pose,
      x - FLYER.originX * unit,
      y - FLYER.originY * unit,
      FLYER.width * unit,
      FLYER.height * unit
    );
  }

  function unitFor({ minSide, width, height }: SceneFrame): number {
    return Math.min(minSide * 0.0024, width * 0.0024, height * 0.0015);
  }

  function drawSky(ctx: Ctx, frame: SceneFrame): void {
    const { width, height, minSide, time, alpha, energy } = frame;
    ctx.globalCompositeOperation = 'lighter';
    const breath = 0.62 + 0.05 * Math.sin(time * 0.6) + 0.1 * energy;
    setAlpha(ctx, breath * alpha);
    drawCentred(ctx, gold, width / 2, height * 0.86, width * 2, height * 0.72);
    ctx.globalCompositeOperation = 'source-over';
    for (const { cloud, x, y, size, speed, alpha: strength } of DRIFTERS) {
      const sprite = clouds[cloud];
      if (!sprite) continue;
      const wide = size * Math.max(minSide, width * 0.45);
      const room = width + wide;
      const left = fract(x + time * speed) * room - wide / 2;
      setAlpha(ctx, strength * alpha);
      drawCentred(ctx, sprite, left, y * height, wide, wide * 0.52);
    }
  }

  function drawRoof(ctx: Ctx, frame: SceneFrame): void {
    const { width, height, minSide, time, alpha } = frame;
    const tall = Math.max(minSide * 0.46, height * 0.22);
    ctx.save();
    ctx.scale(1, -1);
    for (let copy = 0; copy < 2; copy++) {
      const wide = Math.round(
        tall * (TILE_WIDTH / TILE_HEIGHT) * (1.35 - copy * 0.2)
      );
      const start = fract(time * (0.008 + copy * 0.006) + copy * 0.43);
      setAlpha(ctx, (copy === 0 ? 0.7 : 0.9) * alpha);
      for (let x = -Math.round(start * wide); x < width; x += wide) {
        ctx.drawImage(roof, x, -tall * (0.66 - copy * 0.17), wide, tall);
      }
    }
    ctx.restore();
  }

  function drawFlash(ctx: Ctx, frame: SceneFrame): void {
    const { x, y, size, bolt, age } = flash;
    if (age >= FLASH_SECONDS) return;
    const { width, height, minSide, alpha } = frame;
    const t = age / FLASH_SECONDS;
    const light = smoothstep(t / 0.3) * (1 - smoothstep((t - 0.3) / 0.7));
    const wide = size * minSide;
    ctx.globalCompositeOperation = 'lighter';
    setAlpha(ctx, 0.34 * light * alpha);
    drawCentred(ctx, cold, x * width, y * height, wide * 1.5, wide * 0.7);
    const sprite = bolts[bolt];
    if (sprite) {
      setAlpha(ctx, 0.36 * light * alpha);
      const tall = wide * 0.46;
      ctx.drawImage(
        sprite,
        x * width - tall * 0.3,
        y * height,
        tall * 0.6,
        tall
      );
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  function drawWaterfall(
    ctx: Ctx,
    x: number,
    y: number,
    wide: number,
    tall: number,
    time: number,
    strength: number
  ): void {
    setAlpha(ctx, 0.4 * strength);
    ctx.drawImage(water, x - wide / 2, y, wide, tall);
    for (let i = 0; i < 5; i++) {
      const t = fract(time * 0.42 + i * 0.2);
      const thin = wide * 0.24;
      setAlpha(ctx, 0.75 * Math.sin(Math.PI * t) * strength);
      const left = x + (noise(i + 4) - 0.5) * wide * 0.8 - thin / 2;
      ctx.drawImage(water, left, y + t * tall * 0.7, thin, tall * 0.26);
    }
    setAlpha(ctx, 0.22 * strength);
    drawCentred(ctx, cold, x, y + tall * 0.86, wide * 5, wide * 3);
  }

  function drawIslands(ctx: Ctx, frame: SceneFrame): void {
    const { width, height, minSide, time, alpha } = frame;
    for (const isle of ISLANDS) {
      const part = islands[isle.look];
      if (!part) continue;
      const unit = (isle.size * minSide) / 200;
      const x = isle.x * width;
      const y = isle.y * height + Math.sin(time * 0.5 + isle.phase) * 5 * unit;
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(unit, unit);
      setAlpha(ctx, isle.alpha * alpha);
      drawPart(ctx, part);
      drawWaterfall(ctx, isle.fall, 1, 11, 150, time, isle.alpha * alpha);
      ctx.restore();
    }
  }

  function drawFloor(ctx: Ctx, frame: SceneFrame, index: number): void {
    const layer = FLOORS[index];
    const bank = layer && banks[layer.bank];
    if (!layer || !bank) return;
    const { width, height, minSide, time, alpha } = frame;
    const tall = Math.max(minSide * 0.42, height * 0.2) * layer.size;
    const wide = Math.round(tall * (TILE_WIDTH / TILE_HEIGHT));
    const bob = Math.sin(time * 0.5 + index * 1.7) * 0.005;
    const y = (layer.y + bob) * height;
    const start = fract((time * layer.speed * minSide) / wide + index * 0.37);
    setAlpha(ctx, solid(alpha));
    for (let x = -Math.round(start * wide); x < width; x += wide) {
      ctx.drawImage(bank, x, y, wide, tall);
    }
    const foot = y + tall;
    if (foot < height) {
      ctx.fillStyle = index === FLOORS.length - 1 ? '#0a070c' : '#1d1418';
      ctx.fillRect(0, foot - 1, width, height - foot + 1);
    }
  }

  function drawFlight(ctx: Ctx, frame: SceneFrame): void {
    const shown = arrive(frame.crowd, 0.66);
    if (shown <= 0) return;
    const { width, height, minSide, time, alpha } = frame;
    const unit = unitFor(frame) * 0.27;
    const reach = minSide * 0.5;
    const room = width + reach * 2;
    const lead = width + reach - fract(time * 0.034 + 0.12) * room;
    for (const { back, side, size } of FLIGHT) {
      const turn = time / (BEAT_SECONDS * 0.9) + back * 3.1;
      const x = lead + back * minSide * 1.35;
      const y =
        height * (0.125 + side * 0.8) +
        Math.sin(time * 0.7 + back * 20) * 5 * unit;
      ctx.save();
      ctx.translate(x, y);
      // They fly to the left, against the way of the hero.
      ctx.scale(-1, 1);
      setAlpha(ctx, 0.8 * shown * alpha);
      placeFlyer(ctx, poseAt(turn), 0, 0, unit * size);
      ctx.restore();
    }
  }

  function drawLedge(ctx: Ctx, frame: SceneFrame): void {
    const shown = arrive(frame.crowd, 0.33);
    if (shown <= 0) return;
    ledge ??= createIsland(LEDGE, 1.7);
    perched ??= createPerched();
    const { width, height, time, alpha } = frame;
    const unit = unitFor(frame) * 0.76;
    const x = width * 0.985 - 100 * unit;
    const y = height * 0.9 + Math.sin(time * 0.45) * 3 * unit;
    const strength = shown * solid(alpha);
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(unit, unit);
    setAlpha(ctx, strength);
    drawPart(ctx, ledge);

    // It looks to the left, into the picture.
    ctx.scale(-1, 1);
    const breath = Math.sin(time * 1.5);
    const stretch = 0.09 * Math.sin(time * 0.8);
    const [sx, sy] = PERCH_SHOULDER;
    const wing = (part: Part, shift: number, turn: number) => {
      ctx.save();
      ctx.translate(sx + shift, sy + breath * 0.6);
      ctx.rotate(turn);
      drawPart(ctx, part);
      ctx.restore();
    };
    wing(perched.farWing, 9, stretch * 0.8 + 0.12);
    const swing = Math.sin(time * 1.3);
    drawTail(ctx, [
      [-52, -62],
      [-70, -54],
      [-84, -36 + swing * 3],
      [-98 - swing * 5, -30 + swing * 6],
      [-112 - swing * 4, -44 + swing * 13],
    ]);
    drawPart(ctx, perched.body);
    ctx.save();
    ctx.translate(PERCH_NECK[0] + 3, PERCH_NECK[1] + breath * 0.7);
    ctx.rotate(0.09 * Math.sin(time * 0.55) + 0.04);
    drawPart(ctx, perched.head);
    ctx.restore();
    wing(perched.nearWing, 0, stretch);
    ctx.restore();
  }

  function drawHero(ctx: Ctx, frame: SceneFrame): void {
    const { width, height, time, alpha, energy } = frame;
    const unit = unitFor(frame);
    const turn = time / BEAT_SECONDS;
    const x = (0.35 + 0.035 * Math.sin(time * 0.31)) * width;
    // The body rises when the wings push down.
    const lift = 7 * Math.sin(turn * TAU - 0.5);
    const y = (0.742 + 0.012 * Math.sin(time * 0.43)) * height - lift * unit;
    ctx.globalCompositeOperation = 'lighter';
    setAlpha(ctx, (0.2 + 0.08 * energy) * alpha);
    drawCentred(ctx, gold, x, y + 20 * unit, 330 * unit, 230 * unit);
    ctx.globalCompositeOperation = 'source-over';
    setAlpha(ctx, solid(alpha));
    placeFlyer(ctx, poseAt(turn), x, y, unit);
  }

  function drawDiver(ctx: Ctx, frame: SceneFrame): void {
    const shown = arrive(frame.crowd, 0.95);
    const t =
      (fract(frame.time / DIVE_EVERY + 0.55) * DIVE_EVERY) / DIVE_SECONDS;
    if (shown <= 0 || t >= 1) return;
    divePose ??= paintFlyer(null);
    const { width, height, time, alpha } = frame;
    const unit = unitFor(frame) * 0.8;
    const margin = 150 * unit;
    // A curve that falls first and then levels out.
    const x = lerp(-margin, width + margin, t);
    const y = height * lerp(0.05, 0.42, Math.sin((t * Math.PI) / 2));
    const slope =
      (height * 0.37 * Math.cos((t * Math.PI) / 2) * Math.PI) /
      2 /
      (width + margin * 2);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.atan(slope));
    setAlpha(ctx, shown * solid(alpha));
    placeFlyer(ctx, divePose, 0, 0, unit);

    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = palette.accentAlt;
    for (const side of [1, -1] as const) {
      const tip = onWing({ ...DIVE, side }, 146, 2);
      const tipX = (SHOULDER[0] + tip[0]) * unit;
      const tipY = (SHOULDER[1] + tip[1]) * unit;
      for (let i = 0; i < 6; i++) {
        const age = fract(time * 0.9 + i / 6);
        setAlpha(ctx, 0.9 * (1 - age) * shown * alpha);
        drawCentred(
          ctx,
          spark,
          tipX - age * 120 * unit,
          tipY + (noise(i + side) - 0.5) * 40 * age * unit,
          (30 - 18 * age) * unit
        );
      }
      // The small bolts change shape about twice in a second, and fade between.
      const step = time * 1.8 + side * 0.25;
      const seed = Math.floor(step) * 13 + side;
      ctx.lineWidth = 1.5 * unit;
      ctx.beginPath();
      for (let arm = 0; arm < 2; arm++) {
        ctx.moveTo(tipX, tipY);
        for (let i = 1; i < 6; i++) {
          ctx.lineTo(
            tipX - i * 11 * unit,
            tipY + (noise(seed + arm * 7 + i) - 0.5 + arm * 0.3) * 24 * unit
          );
        }
      }
      setAlpha(ctx, 0.75 * Math.sin(Math.PI * fract(step)) * shown * alpha);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawEmbers(ctx: Ctx, frame: SceneFrame): void {
    const { width, height, minSide, time, alpha, crowd } = frame;
    const count = 14 + 20 * Math.min(crowd, 1);
    ctx.globalCompositeOperation = 'lighter';
    embers.forEach(({ x, at, size, pace, phase }, i) => {
      if (i >= count) return;
      const t = fract(at + time * pace);
      const drift = Math.sin(time * 0.5 + phase) * 0.03 + t * 0.12;
      const late = Math.min(count - i, 1);
      setAlpha(ctx, 0.7 * Math.sin(Math.PI * t) * late * alpha);
      drawCentred(
        ctx,
        ember,
        fract(x + drift) * width,
        height * (1 - t * 0.62),
        size * minSide
      );
    });
    ctx.globalCompositeOperation = 'source-over';
  }

  return {
    resize() {},
    update({ dt, speed }) {
      // A fast game must not bring the flashes closer together.
      const step = dt / Math.max(speed, 1);
      flash.age = Math.min(flash.age + step, FLASH_SECONDS);
      nextFlashIn -= step;
      if (nextFlashIn > 0) return;
      nextFlashIn = FLASH_SECONDS + FLASH_PAUSE * random(0.4, 1.2);
      flash.x = random(0.1, 0.9);
      flash.y = Math.random() < 0.6 ? random(0.1, 0.2) : random(0.5, 0.6);
      flash.size = random(0.7, 1);
      flash.bolt = Math.random() < 0.5 ? 0 : 1;
      flash.age = 0;
    },
    draw(ctx, frame) {
      drawSky(ctx, frame);
      drawFlash(ctx, frame);
      drawRoof(ctx, frame);
      drawFlight(ctx, frame);
      drawIslands(ctx, frame);
      drawFloor(ctx, frame, 0);
      drawFloor(ctx, frame, 1);
      drawDiver(ctx, frame);
      drawLedge(ctx, frame);
      drawHero(ctx, frame);
      drawFloor(ctx, frame, 2);
      drawEmbers(ctx, frame);
    },
  };
};
