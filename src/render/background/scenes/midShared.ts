import { setAlpha, type Sprite } from '../canvas';
import { paintSoon } from '../paintQueue';
import { PoseTimer } from '../poseTimer';
import { clamp, fract, lerp, smoothstep, TAU } from '../math';

/** The third number scales the fur at this point. It is 1 when absent. */
export type Point = readonly [x: number, y: number, fur?: number];

/** The same "random" number for the same seed, so that shapes never flicker. */
export function noise(seed: number): number {
  return fract(Math.sin(seed * 127.1 + 11.7) * 43758.5453);
}

export function paintCanvas(
  width: number,
  height: number,
  paint: (ctx: CanvasRenderingContext2D) => void
): Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(Math.round(width), 1);
  canvas.height = Math.max(Math.round(height), 1);
  const ctx = canvas.getContext('2d');
  if (ctx) paintSoon(canvas, () => paint(ctx));
  return canvas;
}

export interface Part {
  sprite: Sprite;
  left: number;
  top: number;
  width: number;
  height: number;
}

/** A sprite that is painted in the units of its owner. */
export function createPart(
  left: number,
  top: number,
  right: number,
  bottom: number,
  detail: number,
  paint: (ctx: CanvasRenderingContext2D) => void
): Part {
  const width = right - left;
  const height = bottom - top;
  const sprite = paintCanvas(width * detail, height * detail, ctx => {
    ctx.scale(detail, detail);
    ctx.translate(-left, -top);
    paint(ctx);
  });
  return { sprite, left, top, width, height };
}

export function drawPart(ctx: CanvasRenderingContext2D, part: Part): void {
  ctx.drawImage(part.sprite, part.left, part.top, part.width, part.height);
}

export interface Fur {
  length: number;
  /** Where the hair lies, as a part of its length. */
  flow?: Point;
  /** Fixed count of steps between points, for shapes that change each frame. */
  steps?: number;
}

const catmull = (a: number, b: number, c: number, d: number, t: number) =>
  0.5 *
  (2 * b +
    (c - a) * t +
    (2 * a - 5 * b + 4 * c - d) * t * t +
    (3 * b - a - 3 * c + d) * t * t * t);

/** Starts a path: a smooth closed line through the points, with tufts. */
export function traceShape(
  ctx: CanvasRenderingContext2D,
  points: readonly Point[],
  fur: Fur = { length: 0 }
): void {
  const count = points.length;
  const at = (index: number): Point => points[(index + count) % count]!;
  let area = 0;
  for (let i = 0; i < count; i++) {
    area += at(i)[0] * at(i + 1)[1] - at(i + 1)[0] * at(i)[1];
  }
  const outward = area > 0 ? 1 : -1;
  const [flowX, flowY] = fur.flow ?? [-0.7, 0.35];
  let tuft = 0;
  ctx.beginPath();
  for (let i = 0; i < count; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const span = Math.hypot(c[0] - b[0], c[1] - b[1]);
    const steps =
      fur.steps ?? Math.max(Math.round(span / (fur.length > 0 ? 2 : 4)), 3);
    for (let step = 0; step < steps; step++) {
      const t = step / steps;
      let x = catmull(a[0], b[0], c[0], d[0], t);
      let y = catmull(a[1], b[1], c[1], d[1], t);
      const amount = fur.length * lerp(b[2] ?? 1, c[2] ?? 1, t);
      if (amount > 0 && tuft % 2 === 1) {
        // Few long tufts between short ones: an even row looks like a saw.
        const reach = amount * (0.12 + 1.1 * noise(tuft) ** 2);
        const normalX = ((c[1] - b[1]) / (span || 1)) * outward;
        const normalY = ((b[0] - c[0]) / (span || 1)) * outward;
        x += (normalX + flowX) * reach;
        y += (normalY + flowY) * reach;
      }
      tuft++;
      if (tuft === 1) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
  }
  ctx.closePath();
}

/** The outline of a limb: a line of joints with half a width at each one. */
export function limbOutline(
  joints: readonly Point[],
  widths: readonly number[]
): Point[] {
  const near: Point[] = [];
  const far: Point[] = [];
  joints.forEach(([x, y, fur], i) => {
    const before = joints[Math.max(i - 1, 0)]!;
    const after = joints[Math.min(i + 1, joints.length - 1)]!;
    const dx = after[0] - before[0];
    const dy = after[1] - before[1];
    const scale = (widths[i] ?? 1) / (Math.hypot(dx, dy) || 1);
    near.push([x - dy * scale, y + dx * scale, fur]);
    far.push([x + dy * scale, y - dx * scale, fur]);
  });
  return [...near, ...far.reverse()];
}

export interface LegShape {
  /** The shoulder or the hip. */
  x: number;
  y: number;
  upper: number;
  lower: number;
  /** From the wrist or the heel to the ground. */
  foot: number;
  /** 1: the middle joint points forward. -1: it points back. */
  bend: 1 | -1;
  widths: readonly [number, number, number, number];
}

/** Joints from the hip to the paw. The paw moves in when it is out of reach. */
export function solveLeg(
  leg: LegShape,
  pawX: number,
  pawY: number,
  tilt: number
): Point[] {
  const footX = Math.sin(tilt) * leg.foot;
  const footY = Math.cos(tilt) * leg.foot;
  const dx = pawX - footX - leg.x;
  const dy = pawY - footY - leg.y;
  const { upper, lower } = leg;
  const reach = clamp(
    Math.hypot(dx, dy),
    Math.abs(upper - lower) + 1,
    (upper + lower) * 0.995
  );
  const angle = Math.atan2(dy, dx);
  const fold = Math.acos(
    clamp((upper ** 2 + reach ** 2 - lower ** 2) / (2 * upper * reach), -1, 1)
  );
  const kneeAngle = angle - fold * leg.bend;
  const ankleX = leg.x + Math.cos(angle) * reach;
  const ankleY = leg.y + Math.sin(angle) * reach;
  return [
    [leg.x, leg.y],
    [leg.x + Math.cos(kneeAngle) * upper, leg.y + Math.sin(kneeAngle) * upper],
    [ankleX, ankleY],
    [ankleX + footX, ankleY + footY],
  ];
}

export interface Gait {
  /** How far a paw goes over the ground in one step. */
  stride: number;
  lift: number;
  /** The part of the cycle with the paw on the ground. */
  duty: number;
  /** Start of the cycle: near hind, near front, far hind, far front. */
  offsets: readonly [number, number, number, number];
  bob: number;
  /** Nose up and nose down, in radians. */
  pitch: number;
}

/** The ground that one cycle covers. With it the paws do not slide. */
export const cycleLength = (gait: Gait): number => gait.stride / gait.duty;

export interface Coat {
  /** A gradient or a colour for the near legs and the tail. */
  near: string | CanvasGradient;
  far: string | CanvasGradient;
  paw: string;
  farPaw: string;
  mark: string | null;
}

export interface Quadruped {
  body: Part;
  head: Part;
  /** Where the head turns, in the units of the body. */
  neck: Point;
  hind: LegShape;
  front: LegShape;
  tail: {
    x: number;
    y: number;
    link: number;
    widths: readonly number[];
    /** Direction at the root and the turn at each link. */
    angle: number;
    curl: number;
    fur: number;
  };
  pawSize: number;
}

export interface QuadrupedPose {
  /** Cycles walked. */
  phase: number;
  gait: Gait;
  /** 0: the paws rest under the body. 1: the full gait. */
  walk: number;
  time: number;
  headTurn: number;
  jaw?: (ctx: CanvasRenderingContext2D) => void;
}

function drawLeg(
  ctx: CanvasRenderingContext2D,
  look: Quadruped,
  leg: LegShape,
  { phase, gait, walk }: QuadrupedPose,
  offset: number,
  fillStyle: string | CanvasGradient,
  coat: Coat
): void {
  const isHind = leg.bend === 1;
  const cycle = fract(phase + offset);
  const swing = Math.max((cycle - gait.duty) / (1 - gait.duty), 0);
  const along =
    cycle < gait.duty ? 0.5 - cycle / gait.duty : smoothstep(swing) - 0.5;
  const raised = Math.sin(Math.PI * swing) * walk;
  const pawX = leg.x + (isHind ? -4 : 2) + along * gait.stride * walk;
  const pawY = -raised * gait.lift;
  // A heel folds back in the swing, and rolls up when the paw is behind.
  const tilt = isHind
    ? 0.3 + raised * 0.75 - along * 0.35 * walk
    : -0.05 - raised * 1.05;
  const joints = solveLeg(leg, pawX, pawY, tilt);
  const paw = joints[3]!;
  ctx.fillStyle = fillStyle;
  traceShape(ctx, limbOutline(joints, leg.widths), { length: 0, steps: 5 });
  ctx.fill();
  if (coat.mark) {
    ctx.strokeStyle = coat.mark;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    for (let i = 0; i < 7; i++) {
      const place = 0.25 + i * 0.29;
      const part = Math.min(Math.floor(place), 2);
      const t = place - part;
      const [from, to] = [joints[part]!, joints[part + 1]!];
      const half = lerp(leg.widths[part]!, leg.widths[part + 1]!, t) * 0.9;
      const x = lerp(from[0], to[0], t);
      const y = lerp(from[1], to[1], t);
      const side = i % 2 ? 1 : -1;
      ctx.moveTo(x + side * half, y - 1);
      ctx.quadraticCurveTo(x, y + 3, x - side * half * 0.35, y + 1);
    }
    ctx.stroke();
  }
  const size = look.pawSize;
  ctx.save();
  ctx.translate(paw[0], paw[1]);
  ctx.rotate(raised * (isHind ? 0.7 : 0.9));
  ctx.fillStyle = coat.paw;
  ctx.beginPath();
  ctx.moveTo(-size * 0.55, 0);
  ctx.bezierCurveTo(
    -size * 0.8,
    -size,
    size * 0.3,
    -size,
    size * 0.9,
    -size * 0.6
  );
  ctx.bezierCurveTo(size * 1.35, -size * 0.45, size * 1.3, 0, size, 0);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawTail(
  ctx: CanvasRenderingContext2D,
  { tail }: Quadruped,
  pose: QuadrupedPose,
  coat: Coat
): void {
  const joints: Point[] = [];
  let { x, y, angle } = tail;
  tail.widths.forEach((_, i) => {
    joints.push([x, y]);
    angle += tail.curl * i + 0.13 * Math.sin(pose.time * 1.7 - i * 0.7);
    x += Math.cos(angle) * tail.link;
    y += Math.sin(angle) * tail.link;
  });
  ctx.fillStyle = coat.near;
  traceShape(ctx, limbOutline(joints, tail.widths), {
    length: tail.fur,
    steps: 6,
    flow: [-0.6, 0.3],
  });
  ctx.fill();
  if (!coat.mark) return;
  ctx.strokeStyle = coat.mark;
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  for (let i = 1; i < joints.length - 1; i++) {
    const [fromX, fromY] = joints[i]!;
    const [toX, toY] = joints[i + 1]!;
    const across = Math.atan2(toY - fromY, toX - fromX) + Math.PI / 2;
    const half = tail.widths[i]! * 0.75;
    ctx.moveTo(
      fromX + Math.cos(across) * half,
      fromY + Math.sin(across) * half
    );
    ctx.lineTo(
      fromX - Math.cos(across) * half,
      fromY - Math.sin(across) * half
    );
  }
  const tip = joints.at(-1)!;
  const last = joints.at(-2)!;
  ctx.moveTo(lerp(last[0], tip[0], 0.6), lerp(last[1], tip[1], 0.6));
  ctx.lineTo(tip[0], tip[1]);
  ctx.stroke();
}

/** Draws an animal that looks to the right, with its paws on y = 0. */
export function drawQuadruped(
  ctx: CanvasRenderingContext2D,
  look: Quadruped,
  pose: QuadrupedPose,
  coat: Coat
): void {
  const { gait, phase, walk } = pose;
  const beat = phase * TAU * (gait.pitch > 0.05 ? 1 : 2);
  const bob = Math.sin(beat) * gait.bob * walk;
  const pitch = Math.sin(phase * TAU + 1) * gait.pitch * walk;
  const raise = <T extends LegShape>(leg: T): T => ({
    ...leg,
    y: leg.y + bob + Math.sin(pitch) * leg.x,
  });
  const hind = raise(look.hind);
  const front = raise(look.front);
  // The shoulders of a cat go up and down one after the other.
  const roll = Math.sin(phase * TAU) * 2 * walk;
  const [nearHind, nearFront, farHind, farFront] = gait.offsets;
  ctx.lineCap = 'round';
  const farLeg = (leg: LegShape, dx: number, offset: number): void =>
    drawLeg(ctx, look, { ...leg, x: leg.x + dx }, pose, offset, coat.far, {
      ...coat,
      paw: coat.farPaw,
    });
  farLeg(hind, 9, farHind);
  farLeg({ ...front, y: front.y - roll }, 8, farFront);
  ctx.save();
  ctx.translate(0, bob);
  ctx.rotate(pitch);
  drawTail(ctx, look, pose, coat);
  drawPart(ctx, look.body);
  ctx.restore();
  drawLeg(ctx, look, hind, pose, nearHind, coat.near, coat);
  drawLeg(
    ctx,
    look,
    { ...front, y: front.y + roll },
    pose,
    nearFront,
    coat.near,
    coat
  );
  ctx.save();
  ctx.translate(0, bob);
  ctx.rotate(pitch);
  ctx.translate(look.neck[0], look.neck[1] + bob * 0.4);
  ctx.rotate(pose.headTurn - pitch * 0.7);
  pose.jaw?.(ctx);
  drawPart(ctx, look.head);
  ctx.restore();
}

/**
 * A small canvas for one animal. The parts overlap, so they must be joined
 * before the alpha of the scene; the joined shape also gives the rim light.
 */
export class Puppet {
  private readonly canvas: Sprite;
  private readonly rim: Sprite;
  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly rimCtx: CanvasRenderingContext2D | null;
  private readonly timer = new PoseTimer();

  constructor(
    private readonly left: number,
    private readonly top: number,
    private readonly right: number,
    private readonly bottom: number,
    private readonly detail: number,
    private readonly rimColor: string,
    private readonly rimAlpha = 0.6,
    private readonly rimSide = -1
  ) {
    const width = (right - left) * detail;
    const height = (bottom - top) * detail;
    this.canvas = paintCanvas(width, height, () => {});
    this.rim = paintCanvas(width, height, () => {});
    this.ctx = this.canvas.getContext('2d');
    this.rimCtx = this.rim.getContext('2d');
  }

  pose(paint: (ctx: CanvasRenderingContext2D) => void): void {
    const { ctx, rimCtx, detail } = this;
    if (!ctx || !rimCtx || !this.timer.isDue()) return;
    const { width, height } = this.canvas;
    ctx.clearRect(0, 0, width, height);
    ctx.save();
    ctx.scale(detail, detail);
    ctx.translate(-this.left, -this.top);
    paint(ctx);
    ctx.restore();

    rimCtx.globalCompositeOperation = 'copy';
    rimCtx.drawImage(this.canvas, 0, 0);
    rimCtx.globalCompositeOperation = 'source-in';
    rimCtx.fillStyle = this.rimColor;
    rimCtx.fillRect(0, 0, width, height);
    rimCtx.globalCompositeOperation = 'destination-out';
    rimCtx.drawImage(this.canvas, -this.rimSide * detail, 1.7 * detail);
    ctx.globalAlpha = this.rimAlpha;
    ctx.drawImage(this.rim, 0, 0);
    ctx.globalAlpha = 1;
  }

  draw(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    scale: number,
    alpha: number,
    direction: number
  ): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale * direction, scale);
    setAlpha(ctx, alpha);
    ctx.drawImage(
      this.canvas,
      this.left,
      this.top,
      this.right - this.left,
      this.bottom - this.top
    );
    ctx.restore();
  }
}

/** Walks over the screen, waits out of view, and comes back. */
export class Crossing {
  /** All in the units of the animal. */
  travelled: number;
  direction: 1 | -1;
  private wait = 0;

  constructor(
    start: number,
    private readonly margin: number,
    private readonly pause: number,
    direction: 1 | -1 = 1
  ) {
    this.travelled = start;
    this.direction = direction;
  }

  update(step: number, dt: number, span: number): void {
    if (this.wait > 0) {
      this.wait -= dt;
      return;
    }
    this.travelled += step;
    if (this.travelled > span + this.margin * 2) {
      this.travelled = 0;
      this.direction = this.direction === 1 ? -1 : 1;
      this.wait = this.pause;
    }
  }

  /** The place on a screen that is `span` units wide. */
  x(span: number): number {
    const x = this.travelled - this.margin;
    return this.direction === 1 ? x : span - x;
  }
}

/** 0 before `from`, 1 after `to`: the fade for a new part of the crowd. */
export const reveal = (crowd: number, from: number, to: number): number =>
  smoothstep((crowd - from) / (to - from));

/** For near things: what is behind them must not show through. */
export const solid = (alpha: number): number => alpha * 1.3;

/** A long leaf with a point, from (0, 0) to the right. */
export function traceBlade(
  ctx: CanvasRenderingContext2D,
  length: number,
  half: number,
  droop = 0
): void {
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(
    length * 0.2,
    -half * 1.3,
    length * 0.6,
    -half + droop * 0.4,
    length,
    droop
  );
  ctx.bezierCurveTo(
    length * 0.6,
    half + droop * 0.4,
    length * 0.2,
    half * 1.2,
    0,
    0
  );
  ctx.closePath();
}
