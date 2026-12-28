import {
  createGlow,
  createTail,
  createTwinkle,
  drawCentred,
  setAlpha,
  type Sprite,
} from '../canvas';
import { clamp, countForArea, fill, fract, lerp, random, TAU } from '../math';
import { withAlpha } from '../palette';
import type { SceneFactory, SceneFrame } from '../types';
import {
  createPart,
  drawPart,
  limbOutline,
  noise,
  paintCanvas,
  Puppet,
  reveal,
  solid,
  solveLeg,
  traceShape,
  type LegShape,
  type Part,
  type Point,
} from './midShared';

type Ctx = CanvasRenderingContext2D;

// --------------------------------------------------------------- The bears
// Ground is y = 0 and a bear looks to the right.

interface Tone {
  top: string;
  mid: string;
  low: string;
  far: string;
  hair: string;
}

const NIGHT: Tone = {
  top: '#2f3a8c',
  mid: '#1a2160',
  low: '#0d1240',
  far: '#0a0e30',
  hair: '#8f9ff0',
};
const DUSK: Tone = {
  top: '#5a56b4',
  mid: '#37378a',
  low: '#20225f',
  far: '#191b4c',
  hair: '#c3bcff',
};

interface Shape {
  /** left, top, right, bottom. */
  box: readonly [number, number, number, number];
  body: readonly Point[];
  head: readonly Point[];
  ears: readonly [near: Point, far: Point, size: number];
  eye: Point;
  nose: Point;
  neck: Point;
  hind: LegShape;
  front: LegShape;
  stride: number;
  lift: number;
  /** Length of a paw. */
  paw: number;
  fur: number;
}

const ADULT: Shape = {
  box: [-116, -162, 160, 12],
  body: [
    [-97, -84],
    [-95, -104],
    [-80, -120, 0.7],
    [-54, -126, 0.7],
    [-24, -120, 0.7],
    [0, -121, 0.8],
    [20, -134],
    [40, -143],
    [58, -138],
    [74, -124],
    [92, -104],
    [88, -76, 1.2],
    [70, -56, 1.6],
    [40, -44, 1.6],
    [4, -39, 1.7],
    [-32, -41, 1.5],
    [-66, -46],
    [-90, -62],
  ],
  head: [
    [58, -118, 0.4],
    [76, -124, 0.8],
    [94, -127, 0.4],
    [107, -122, 0.2],
    [116, -112, 0],
    [130, -107, 0],
    [142, -103, 0],
    [146, -97, 0],
    [142, -90, 0],
    [130, -86, 0.2],
    [116, -82, 0.5],
    [102, -72, 1.4],
    [84, -66, 1.5],
    [66, -74, 0.5],
    [56, -96, 0],
  ],
  ears: [[82, -125], [97, -127], 9],
  eye: [113, -106],
  nose: [142, -100],
  neck: [70, -100],
  hind: {
    x: -60,
    y: -80,
    upper: 42,
    lower: 34,
    foot: 11,
    bend: 1,
    widths: [33, 21, 13.5, 13],
  },
  front: {
    x: 46,
    y: -84,
    upper: 42,
    lower: 36,
    foot: 11,
    bend: -1,
    widths: [29, 19, 14.5, 14],
  },
  stride: 54,
  lift: 13,
  paw: 17,
  fur: 6.5,
};

/** A big head on a short round body. */
const CUB: Shape = {
  box: [-46, -84, 66, 8],
  body: [
    [-33, -34],
    [-30, -46],
    [-16, -52, 0.8],
    [0, -51, 0.8],
    [14, -52],
    [26, -46],
    [28, -30],
    [14, -19, 1.4],
    [-8, -17, 1.4],
    [-26, -21],
  ],
  head: [
    [12, -58, 0.6],
    [22, -67, 0.6],
    [35, -68, 0.4],
    [43, -61, 0],
    [51, -56, 0],
    [55, -51, 0],
    [51, -46, 0],
    [42, -43, 0.4],
    [32, -37, 1.3],
    [18, -37, 1.3],
    [10, -46, 0.4],
  ],
  ears: [[20, -66], [32, -68], 6.5],
  eye: [40, -55],
  nose: [53, -52],
  neck: [18, -48],
  hind: {
    x: -20,
    y: -33,
    upper: 16,
    lower: 14,
    foot: 5,
    bend: 1,
    widths: [13, 9.5, 6.5, 6.5],
  },
  front: {
    x: 14,
    y: -33,
    upper: 16,
    lower: 14,
    foot: 5,
    bend: -1,
    widths: [11, 8.5, 6.5, 6.5],
  },
  stride: 23,
  lift: 7,
  paw: 8.5,
  fur: 4.5,
};

const DUTY = 0.64;
/** A walk where the hind paw of a side leads its front paw. */
const OFFSETS = { hind: 0, front: 0.25, farHind: 0.5, farFront: 0.75 } as const;
const BEAR_CYCLE_SECONDS = 2.5;
/** Units of ground in one second. All that is near moves at this pace. */
const WALK_PACE = ADULT.stride / DUTY / BEAR_CYCLE_SECONDS;

interface Leg {
  joints: Point[];
  raised: number;
}

function poseLeg(
  shape: Shape,
  leg: LegShape,
  shift: number,
  cycle: number,
  bob: number
): Leg {
  const isHind = leg.bend === 1;
  const swing = Math.max((cycle - DUTY) / (1 - DUTY), 0);
  const along =
    swing > 0 ? -0.5 * Math.cos(Math.PI * swing) : 0.5 - cycle / DUTY;
  const raised = Math.sin(Math.PI * swing);
  const tilt = isHind ? 0.1 + raised * 0.5 - along * 0.3 : -raised * 0.85;
  return {
    joints: solveLeg(
      { ...leg, x: leg.x + shift, y: leg.y + bob },
      leg.x +
        shift +
        (isHind ? -6 : 3) * (shape.paw / 17) +
        along * shape.stride,
      -raised * shape.lift,
      tilt
    ),
    raised,
  };
}

interface Rig {
  bob: number;
  nod: number;
  hind: Leg;
  front: Leg;
  farHind: Leg;
  farFront: Leg;
}

function poseRig(shape: Shape, phase: number, headTurn: number): Rig {
  const size = shape.paw / 17;
  const bob = Math.sin(phase * TAU * 2) * 1.8 * size;
  // The heavy shoulders roll: each one sinks when its paw takes the weight.
  const roll = Math.sin(phase * TAU + 0.6) * 2.6 * size;
  const at = (offset: number) => fract(phase + offset);
  const far = 11 * size;
  return {
    bob,
    nod: headTurn + Math.sin(phase * TAU * 2 - 0.8) * 0.035,
    hind: poseLeg(shape, shape.hind, 0, at(OFFSETS.hind), bob),
    front: poseLeg(shape, shape.front, 0, at(OFFSETS.front), bob + roll),
    farHind: poseLeg(shape, shape.hind, far, at(OFFSETS.farHind), bob),
    farFront: poseLeg(
      shape,
      shape.front,
      far,
      at(OFFSETS.farFront),
      bob - roll
    ),
  };
}

function coatGradient(ctx: Ctx, shape: Shape, tone: Tone): CanvasGradient {
  const gradient = ctx.createLinearGradient(0, shape.box[1] * 0.9, 0, 0);
  gradient.addColorStop(0, tone.top);
  gradient.addColorStop(0.42, tone.mid);
  gradient.addColorStop(1, tone.low);
  return gradient;
}

/** Locks over the whole coat. They get fewer and darker to the belly. */
function combFur(ctx: Ctx, shape: Shape, tone: Tone, count: number): void {
  const [left, top, right] = shape.box;
  const size = shape.fur;
  ctx.lineCap = 'round';
  for (let i = 0; i < count; i++) {
    const x = random(left, right);
    const y = random(top, 0);
    const height = y / top;
    const length = size * random(0.8, 1.9);
    const isLight = Math.random() < height * 0.95;
    ctx.strokeStyle = isLight ? tone.hair : tone.far;
    ctx.globalAlpha = isLight ? random(0.05, 0.34) * height : random(0.1, 0.4);
    ctx.lineWidth = size * random(0.08, 0.2);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(
      x - length * 0.7,
      y + length * 0.1,
      x - length,
      y + length * 0.6
    );
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function paintEar(ctx: Ctx, [x, y]: Point, size: number): void {
  ctx.beginPath();
  ctx.moveTo(x - size, y + size * 0.7);
  ctx.bezierCurveTo(
    x - size * 1.25,
    y - size * 1.25,
    x + size * 0.75,
    y - size * 1.5,
    x + size * 0.9,
    y + size * 0.6
  );
  ctx.closePath();
  ctx.fill();
}

function paintHead(ctx: Ctx, shape: Shape, tone: Tone): void {
  const [near, far, earSize] = shape.ears;
  ctx.fillStyle = tone.far;
  paintEar(ctx, far, earSize * 0.9);
  ctx.fillStyle = coatGradient(ctx, shape, tone);
  traceShape(ctx, shape.head, { length: shape.fur, flow: [-0.6, 0.6] });
  ctx.fill();
  paintEar(ctx, near, earSize);
  ctx.globalCompositeOperation = 'source-atop';
  combFur(ctx, shape, tone, 900);
  const [eyeX, eyeY] = shape.eye;
  const [noseX, noseY] = shape.nose;
  const size = shape.paw / 17;
  ctx.fillStyle = tone.far;
  ctx.globalAlpha = 0.75;
  paintEar(ctx, [near[0] + 0.5, near[1] + earSize * 0.2], earSize * 0.55);
  // A pale muzzle, as brown bears have.
  const muzzle = ctx.createRadialGradient(
    noseX - 6 * size,
    noseY + 3 * size,
    0,
    noseX - 6 * size,
    noseY + 3 * size,
    27 * size
  );
  muzzle.addColorStop(0, withAlpha(tone.hair, 0.55));
  muzzle.addColorStop(1, withAlpha(tone.hair, 0));
  ctx.globalAlpha = 0.8;
  ctx.fillStyle = muzzle;
  ctx.fillRect(eyeX - 12 * size, eyeY - 6 * size, 60 * size, 50 * size);
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#060820';
  ctx.beginPath();
  ctx.moveTo(noseX - 6 * size, noseY - 5 * size);
  ctx.bezierCurveTo(
    noseX + 2 * size,
    noseY - 7 * size,
    noseX + 8 * size,
    noseY,
    noseX + 1 * size,
    noseY + 4 * size
  );
  ctx.bezierCurveTo(
    noseX - 3 * size,
    noseY + 4 * size,
    noseX - 6 * size,
    noseY,
    noseX - 6 * size,
    noseY - 5 * size
  );
  ctx.fill();
  // The mouth goes up at its end, and the eye is half shut: a calm face.
  ctx.strokeStyle = '#060820';
  ctx.lineCap = 'round';
  ctx.lineWidth = 1.5 * size;
  ctx.beginPath();
  ctx.moveTo(noseX - 1 * size, noseY + 6 * size);
  ctx.quadraticCurveTo(
    noseX - 12 * size,
    noseY + 10 * size,
    noseX - 25 * size,
    noseY + 6 * size
  );
  ctx.stroke();
  ctx.lineWidth = 2.6 * size;
  ctx.beginPath();
  ctx.moveTo(eyeX - 3.6 * size, eyeY + 0.6 * size);
  ctx.quadraticCurveTo(
    eyeX,
    eyeY - 3.4 * size,
    eyeX + 3.6 * size,
    eyeY + 1.4 * size
  );
  ctx.stroke();
}

function paintBody(ctx: Ctx, shape: Shape, tone: Tone): void {
  const size = shape.paw / 17;
  const [tailX, tailY] = shape.body[0]!;
  ctx.fillStyle = coatGradient(ctx, shape, tone);
  traceShape(
    ctx,
    [
      [tailX + 10 * size, tailY - 16 * size],
      [tailX - 6 * size, tailY - 12 * size],
      [tailX - 11 * size, tailY + 2 * size],
      [tailX - 2 * size, tailY + 9 * size],
      [tailX + 12 * size, tailY + 2 * size],
    ],
    { length: shape.fur * 0.7 }
  );
  ctx.fill();
  traceShape(ctx, shape.body, { length: shape.fur, flow: [-0.7, 0.5] });
  ctx.fill();
  ctx.globalCompositeOperation = 'source-atop';
  combFur(ctx, shape, tone, 2200);
}

function paintPaw(
  ctx: Ctx,
  { joints, raised }: Leg,
  size: number,
  claw: string
): void {
  const [x, y] = joints[3]!;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(raised * 0.75);
  ctx.beginPath();
  ctx.moveTo(-size * 0.85, -size * 0.1);
  ctx.bezierCurveTo(
    -size * 0.95,
    -size * 0.95,
    size * 0.1,
    -size * 1.1,
    size * 0.75,
    -size * 0.72
  );
  ctx.bezierCurveTo(size * 1.3, -size * 0.6, size * 1.45, 0, size * 1.1, 0);
  ctx.bezierCurveTo(
    size * 0.4,
    size * 0.06,
    -size * 0.7,
    size * 0.08,
    -size * 0.85,
    -size * 0.1
  );
  ctx.fill();
  ctx.strokeStyle = claw;
  ctx.lineWidth = size * 0.1;
  ctx.beginPath();
  for (const toe of [0.62, 0.92, 1.2]) {
    ctx.moveTo(size * toe, -size * 0.26);
    ctx.quadraticCurveTo(
      size * (toe + 0.12),
      -size * 0.2,
      size * (toe + 0.12),
      0
    );
  }
  ctx.stroke();
  ctx.restore();
}

/** Stars and gas that show inside the fur. */
function createInnerSky(): Sprite {
  return paintCanvas(640, 420, ctx => {
    ctx.globalCompositeOperation = 'lighter';
    const gas = ['#5a4fd8', '#3a7fd8', '#8a4fc8'].map(c => createGlow(c, 64));
    for (let i = 0; i < 26; i++) {
      ctx.globalAlpha = random(0.05, 0.17);
      const size = random(110, 260);
      drawCentred(
        ctx,
        gas[i % 3]!,
        random(0, 640),
        random(0, 420),
        size,
        size * 0.6
      );
    }
    for (let i = 0; i < 260; i++) {
      const size = random(0.8, 2.6);
      ctx.globalAlpha = random(0.25, 0.9);
      ctx.fillStyle = i % 6 === 0 ? '#ffd59a' : '#dfe5ff';
      ctx.fillRect(random(0, 640), random(0, 420), size, size);
    }
  });
}

/** Star places on the body and the head of the adult. */
const BODY_STARS: readonly Point[] = [
  [-84, -102],
  [-46, -114],
  [-2, -108],
  [38, -130],
  [62, -108],
  [36, -62],
  [-20, -56],
  [-66, -64],
];
/** The bear in the sky has only lines, so its outline needs more places. */
const SKY_BODY: readonly Point[] = [
  [-100, -92],
  [-82, -119],
  [-40, -122],
  [2, -119],
  [40, -143],
  [70, -124],
];
const SKY_HEAD: readonly Point[] = [
  [77, -125],
  [80, -138],
  [92, -138],
  [95, -127],
  [114, -112],
  [145, -100],
  [138, -88],
  [102, -76],
];
const HEAD_STARS: readonly Point[] = [
  [84, -117],
  [104, -114],
  [138, -97],
  [104, -84],
];

class Bear {
  private readonly body: Part;
  private readonly head: Part;
  private readonly puppet: Puppet;
  private readonly coat: CanvasGradient | string;
  private readonly farCoat: CanvasGradient | string;

  constructor(
    private readonly shape: Shape,
    private readonly tone: Tone,
    detail: number,
    rim: string
  ) {
    const { box } = shape;
    this.body = createPart(...box, detail, ctx => paintBody(ctx, shape, tone));
    this.head = createPart(...box, detail, ctx => paintHead(ctx, shape, tone));
    this.puppet = new Puppet(...box, detail, rim, 0.75, 1);
    const ctx = this.body.sprite.getContext('2d');
    this.coat = ctx ? coatGradient(ctx, shape, tone) : tone.mid;
    this.farCoat = tone.far;
  }

  pose(rig: Rig, marks?: (ctx: Ctx) => void): void {
    this.puppet.pose(ctx => {
      this.paintLeg(ctx, rig.farHind, this.shape.hind, true);
      this.paintLeg(ctx, rig.farFront, this.shape.front, true);
      ctx.save();
      ctx.translate(0, rig.bob);
      drawPart(ctx, this.body);
      inHead(ctx, this.shape, rig, () => drawPart(ctx, this.head));
      ctx.restore();
      this.paintLeg(ctx, rig.hind, this.shape.hind, false);
      this.paintLeg(ctx, rig.front, this.shape.front, false);
      if (!marks) return;
      ctx.globalCompositeOperation = 'source-atop';
      marks(ctx);
      ctx.globalCompositeOperation = 'source-over';
    });
  }

  private paintLeg(ctx: Ctx, leg: Leg, form: LegShape, isFar: boolean): void {
    ctx.fillStyle = isFar ? this.farCoat : this.coat;
    // No tufts at the sole: they would go into the ground.
    const joints = leg.joints.map(([x, y], i): Point => [
      x,
      y,
      i === 3 ? 0 : i === 2 ? 0.5 : 1,
    ]);
    traceShape(ctx, limbOutline(joints, form.widths), {
      length: this.shape.fur * 0.6,
      steps: 6,
      flow: [-0.6, 0.7],
    });
    ctx.fill();
    paintPaw(ctx, leg, this.shape.paw, isFar ? this.tone.low : this.tone.hair);
  }

  draw(ctx: Ctx, x: number, y: number, unit: number, alpha: number): void {
    this.puppet.draw(ctx, x, y, unit, alpha, 1);
  }
}

function inHead(ctx: Ctx, shape: Shape, rig: Rig, paint: () => void): void {
  const [x, y] = shape.neck;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rig.nod);
  ctx.translate(-x, -y);
  paint();
  ctx.restore();
}

const STANDING: readonly Point[] = [
  [-28, 0, 0.3],
  [-46, -24],
  [-52, -58],
  [-47, -96],
  [-38, -126],
  [-27, -144],
  [-20, -158, 0.6],
  [-16, -176, 0.3],
  [-4, -191, 0.2],
  [12, -194, 0.2],
  [24, -190, 0],
  [40, -192, 0],
  [51, -188, 0],
  [52, -178, 0],
  [38, -169, 0],
  [27, -158, 0.8],
  [24, -142],
  [34, -112],
  [43, -76],
  [40, -40],
  [44, -10, 0.4],
  [52, 0, 0],
];

/** The far giant: a silhouette with a lit edge, made once. */
function createStandingBear(): Part {
  const paint = (ctx: Ctx, color: string): void => {
    ctx.fillStyle = color;
    traceShape(ctx, STANDING, { length: 4.5, flow: [-0.3, 0.9] });
    ctx.fill();
    paintEar(ctx, [-9, -189], 8.5);
    paintEar(ctx, [7, -195], 7.5);
    const arm = (dx: number, dy: number): void => {
      const joints: Point[] = [
        [4 + dx, -132 + dy],
        [28 + dx, -116 + dy],
        [52 + dx, -128 + dy],
        [66 + dx, -142 + dy, 0.3],
        [72 + dx, -150 + dy, 0],
      ];
      traceShape(ctx, limbOutline(joints, [18, 13, 10, 10, 6]), {
        length: 3.5,
        flow: [-0.2, 0.9],
      });
      ctx.fill();
    };
    arm(10, 26);
    arm(0, 0);
  };
  return createPart(-66, -216, 96, 4, 2, ctx => {
    paint(ctx, '#b9c4ff');
    ctx.globalCompositeOperation = 'source-atop';
    ctx.save();
    ctx.translate(-1.6, 2);
    const shade = ctx.createLinearGradient(0, -190, 0, 0);
    shade.addColorStop(0, '#2f3b8e');
    shade.addColorStop(1, '#27327c');
    ctx.fillStyle = shade;
    // Not the same random edge, so the lit line gets thick and thin parts.
    paint(ctx, '#2b3686');
    ctx.restore();
    for (let i = 0; i < 60; i++) {
      ctx.globalAlpha = random(0.3, 0.9);
      ctx.fillStyle = i % 5 === 0 ? '#ffd59a' : '#cfd8ff';
      ctx.fillRect(random(-50, 50), random(-185, 0), 1.3, 1.3);
    }
  });
}

// ------------------------------------------------------------- The ground

const TILE = { width: 1100, height: 260 } as const;

function eachEdge(paint: (shift: number) => void): void {
  for (const shift of [-TILE.width, 0, TILE.width]) paint(shift);
}

function paintPine(ctx: Ctx, x: number, y: number, tall: number): void {
  ctx.beginPath();
  ctx.moveTo(x, y - tall);
  for (const side of [1, -1]) {
    for (let i = 0; i < 4; i++) {
      const step = side === 1 ? i : 3 - i;
      const outer = tall * (0.1 + step * 0.055) * side;
      const foot = y - tall * (0.72 - step * 0.24);
      if (side === 1) {
        ctx.lineTo(x + outer, foot);
        ctx.lineTo(x + outer * 0.45, foot - tall * 0.03);
      } else {
        ctx.lineTo(x + outer * 0.45, foot - tall * 0.03);
        ctx.lineTo(x + outer, foot);
      }
    }
  }
  ctx.closePath();
  ctx.fill();
}

interface RangeLook {
  light: string;
  dark: string;
  /** The mist that hides the feet of the mountains. */
  mist: string;
  snow: number;
  peaks: number;
  tall: number;
  pines: number;
  pineSize: number;
}

/** Small mountains with their feet in mist. The two ends join. */
function createRange(look: RangeLook): Sprite {
  const { width, height } = TILE;
  return paintCanvas(width, height, ctx => {
    const order = fill(look.peaks, i => i).sort(
      (a, b) => noise(a + look.peaks) - noise(b + look.peaks)
    );
    for (const i of order) {
      const x = ((i + random(-0.25, 0.25)) / look.peaks) * width;
      const tall = height * look.tall * random(0.45, 1);
      const half = tall * random(0.75, 1.05);
      const top = height - tall;
      const ridge = fill(6, k => ({
        x: random(-0.1, 0.1) * half * (k / 5),
        y: top + (tall * k) / 5,
      }));
      const edge = (side: number) =>
        fill(5, k => {
          const t = (k + 1) / 5;
          const bump = (noise(i * 9 + k * side) - 0.5) * 0.14;
          return {
            x: side * half * (t ** 1.15 + bump * (1 - t)),
            y: top + tall * t,
          };
        });
      const left = edge(-1);
      const right = edge(1);
      eachEdge(shift => {
        const at = x + shift;
        const fillSide = (
          points: readonly { x: number; y: number }[],
          color: string
        ): void => {
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.moveTo(at, top);
          for (const point of points) ctx.lineTo(at + point.x, point.y);
          for (const point of [...ridge].reverse()) {
            ctx.lineTo(at + point.x, point.y);
          }
          ctx.closePath();
          ctx.fill();
        };
        fillSide(left, look.dark);
        fillSide(right, look.light);
        ctx.globalAlpha = look.snow;
        ctx.fillStyle = '#c9d3ff';
        ctx.beginPath();
        ctx.moveTo(at, top);
        ctx.lineTo(at + right[0]!.x, right[0]!.y);
        ctx.lineTo(at + right[0]!.x * 1.1, top + tall * 0.3);
        ctx.lineTo(at + right[0]!.x * 0.6, top + tall * 0.24);
        ctx.lineTo(at + right[0]!.x * 0.35, top + tall * 0.36);
        ctx.lineTo(at + ridge[1]!.x, top + tall * 0.22);
        ctx.closePath();
        ctx.fill();
        ctx.globalAlpha = 1;
      });
    }
    for (let i = 0; i < look.pines; i++) {
      const x = ((i + random(-0.4, 0.4)) / look.pines) * width;
      const tall = height * look.pineSize * random(0.6, 1.2);
      const y = height * random(0.86, 1);
      ctx.fillStyle = i % 3 === 0 ? look.dark : '#0c1138';
      eachEdge(shift => paintPine(ctx, x + shift, y, tall));
    }
    const mist = ctx.createLinearGradient(0, height * 0.45, 0, height);
    mist.addColorStop(0, withAlpha(look.mist, 0));
    mist.addColorStop(1, withAlpha(look.mist, 0.9));
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = mist;
    ctx.fillRect(0, 0, width, height);
  });
}

/** A flat sea of cloud with a lit top. */
function createCloudSea(lit: string, body: string, deep: string): Sprite {
  const { width, height } = TILE;
  return paintCanvas(width, height, ctx => {
    const puff = paintCanvas(128, 128, inner => {
      const soft = inner.createRadialGradient(64, 64, 0, 64, 64, 64);
      soft.addColorStop(0, withAlpha(body, 1));
      soft.addColorStop(0.6, withAlpha(body, 0.9));
      soft.addColorStop(1, withAlpha(body, 0));
      inner.fillStyle = soft;
      inner.fillRect(0, 0, 128, 128);
      inner.globalCompositeOperation = 'source-atop';
      const cap = inner.createLinearGradient(0, 8, 0, 74);
      cap.addColorStop(0, withAlpha(lit, 0.95));
      cap.addColorStop(1, withAlpha(lit, 0));
      inner.fillStyle = cap;
      inner.fillRect(0, 0, 128, 128);
    });
    for (let i = 0; i < 150; i++) {
      const t = i / 149;
      const x = random(0, width);
      const swell =
        Math.sin((x / width) * TAU * 3) * 13 +
        Math.sin((x / width) * TAU * 5) * 9;
      const size = lerp(70, 130, t) * random(0.7, 1.25);
      const y = 62 + swell * (1 - t) + t * 90;
      eachEdge(shift => drawCentred(ctx, puff, x + shift, y, size * 1.9, size));
    }
    const depth = ctx.createLinearGradient(0, 40, 0, height);
    depth.addColorStop(0, withAlpha(deep, 0));
    depth.addColorStop(0.55, withAlpha(deep, 0.85));
    depth.addColorStop(1, withAlpha(deep, 1));
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = depth;
    ctx.fillRect(0, 0, width, height);
    ctx.globalCompositeOperation = 'destination-over';
    ctx.fillStyle = deep;
    ctx.fillRect(0, 150, width, height - 150);
  });
}

// ---------------------------------------------------------------- The sky

interface Figure {
  /** Place around the pole: turn 0 to 1, and distance 0 to 1. */
  turn: number;
  reach: number;
  size: number;
  stars: readonly Point[];
  lines: readonly (readonly [number, number])[];
}

const FIGURES: readonly Figure[] = [
  {
    turn: 0.62,
    reach: 0.36,
    size: 0.3,
    stars: [
      [-1, -0.25],
      [-0.55, -0.32],
      [-0.2, -0.12],
      [0.12, 0],
      [0.2, 0.36],
      [0.78, 0.38],
      [0.86, -0.06],
    ],
    lines: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 5],
      [5, 6],
      [6, 3],
    ],
  },
  {
    turn: 0.9,
    reach: 0.45,
    size: 0.2,
    stars: [
      [-1, 0.3],
      [-0.5, -0.35],
      [0, 0.15],
      [0.5, -0.4],
      [1, 0.2],
    ],
    lines: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
    ],
  },
  {
    turn: 0.3,
    reach: 0.5,
    size: 0.24,
    stars: [
      [0, -1],
      [0, -0.3],
      [0, 0.35],
      [0.05, 1],
      [-0.7, -0.45],
      [0.7, -0.1],
    ],
    lines: [
      [0, 1],
      [1, 2],
      [2, 3],
      [4, 1],
      [1, 5],
    ],
  },
  {
    turn: 0.1,
    reach: 0.62,
    size: 0.22,
    stars: [
      [-0.8, -0.6],
      [0.1, -0.8],
      [0.7, -0.1],
      [0.2, 0.7],
      [-0.6, 0.4],
    ],
    lines: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 0],
    ],
  },
  {
    turn: 0.47,
    reach: 0.7,
    size: 0.24,
    stars: [
      [-1, 0],
      [-0.4, -0.5],
      [0.1, -0.1],
      [0.6, -0.6],
      [1, 0.1],
      [0.3, 0.6],
    ],
    lines: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [2, 5],
    ],
  },
];

const MAX_STARS = 420;
const SKY_TURN = 0.012;
const HORIZON = 0.72;
const PAWS = 0.905;
const FALLING_STARS = 6;

/** Stage 16: a bear made of the night sky walks over the tops of the world. */
export const createAstralBear: SceneFactory = palette => {
  const glow = createGlow(palette.accent);
  const warmGlow = createGlow('#e8a070', 256);
  const twinkle = createTwinkle(palette.accent);
  const amber = createTwinkle(palette.accentAlt);
  const tail = createTail('#ffe9c8');
  const innerSky = createInnerSky();

  const mother = new Bear(ADULT, NIGHT, 2.4, '#b4c0ff');
  const cubs = [
    { bear: new Bear(CUB, DUSK, 2.6, '#ffdcae'), x: -1, phase: 0.2, size: 1 },
    {
      bear: new Bear(CUB, DUSK, 2.6, '#ffdcae'),
      x: 1.05,
      phase: 0.6,
      size: 0.86,
    },
  ];
  const giant = createStandingBear();

  const farRange = createRange({
    light: '#4453a6',
    dark: '#33408f',
    mist: '#4a58a8',
    snow: 0.25,
    peaks: 13,
    tall: 0.75,
    pines: 0,
    pineSize: 0,
  });
  const midRange = createRange({
    light: '#4a59ac',
    dark: '#26317a',
    mist: '#4452a2',
    snow: 0.55,
    peaks: 9,
    tall: 0.95,
    pines: 60,
    pineSize: 0.16,
  });
  const nearRange = createRange({
    light: '#34418f',
    dark: '#182060',
    mist: '#0e1340',
    snow: 0.4,
    peaks: 5,
    tall: 0.95,
    pines: 80,
    pineSize: 0.27,
  });
  const farClouds = createCloudSea('#8d9ae6', '#4a58ac', '#36439a');
  const nearClouds = createCloudSea('#8290e0', '#3a4794', '#161d58');

  const stars = fill(MAX_STARS, i => ({
    angle: random(0, TAU),
    // An even spread over the area of the disc.
    reach: Math.sqrt(Math.random()),
    size: random(0.8, 2.1),
    warm: i % 7 === 0,
  }));
  const bright = fill(12, i => ({
    angle: random(0, TAU),
    reach: Math.sqrt(random(0.02, 1)),
    size: random(0.03, 0.065),
    phase: random(0, TAU),
    warm: i % 2 === 0,
  }));
  let starCount = MAX_STARS;

  const unitFor = ({ minSide, height }: SceneFrame): number =>
    Math.min(minSide * 0.0034, height * 0.0021);

  function drawSky(ctx: Ctx, frame: SceneFrame): void {
    const { width, height, minSide, time, alpha, energy } = frame;
    const poleX = width * 0.5;
    const poleY = height * 0.3;
    const radius = Math.hypot(width * 0.5, height * 0.45);
    const floor = height * HORIZON;
    const turned = time * SKY_TURN;
    for (let group = 0; group < 4; group++) {
      const isWarm = group === 3;
      ctx.fillStyle = isWarm ? palette.accentAlt : '#dbe2ff';
      ctx.beginPath();
      for (let i = 0; i < starCount; i++) {
        const star = stars[i]!;
        if (star.warm !== isWarm || (!isWarm && i % 3 !== group)) continue;
        const angle = star.angle + turned;
        const x = poleX + Math.cos(angle) * star.reach * radius;
        const y = poleY + Math.sin(angle) * star.reach * radius;
        if (y > floor || y < 0 || x < 0 || x > width) continue;
        ctx.rect(x, y, star.size, star.size);
      }
      setAlpha(ctx, (0.5 + 0.22 * Math.sin(time * 0.9 + group * 1.7)) * alpha);
      ctx.fill();
    }

    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = 1;
    ctx.beginPath();
    const spots: number[] = [];
    for (const { turn, reach, size, stars: points, lines } of FIGURES) {
      const angle = turn * TAU + turned;
      const scale = size * minSide * 0.5;
      const cos = Math.cos(turned);
      const sin = Math.sin(turned);
      const middleX = poleX + Math.cos(angle) * reach * radius;
      const middleY = poleY + Math.sin(angle) * reach * radius;
      if (middleY > floor * 0.92) continue;
      const placed = points.map(([x, y]) => [
        middleX + (x * cos - y * sin) * scale,
        middleY + (x * sin + y * cos) * scale,
      ]);
      for (const [from, to] of lines) {
        ctx.moveTo(placed[from]![0]!, placed[from]![1]!);
        ctx.lineTo(placed[to]![0]!, placed[to]![1]!);
      }
      for (const [x, y] of placed) {
        if (x! > 0 && x! < width && y! > 0) spots.push(x!, y!);
      }
    }
    // The bear of stars must not get lost between the other figures.
    const calm = 1 - 0.55 * reveal(frame.crowd, 0.48, 0.66);
    setAlpha(ctx, 0.3 * calm * alpha);
    ctx.stroke();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < spots.length; i += 2) {
      setAlpha(ctx, (0.55 + 0.25 * Math.sin(time * 1.3 + i)) * calm * alpha);
      drawCentred(
        ctx,
        i % 8 === 0 ? amber : twinkle,
        spots[i]!,
        spots[i + 1]!,
        minSide * 0.036
      );
    }
    for (const { angle, reach, size, phase, warm } of bright) {
      const x = poleX + Math.cos(angle + turned) * reach * radius;
      const y = poleY + Math.sin(angle + turned) * reach * radius;
      if (y > floor) continue;
      const shine = 0.5 + 0.5 * Math.sin(time * 0.8 + phase);
      setAlpha(ctx, (0.2 + (0.45 + 0.2 * energy) * shine) * alpha);
      drawCentred(ctx, warm ? amber : twinkle, x, y, size * minSide);
    }
    // Warm light behind the edge of the world: the dark bear stands out on it.
    setAlpha(ctx, 0.42 * alpha);
    drawCentred(ctx, warmGlow, width * 0.5, floor, width * 1.7, height * 0.3);
    setAlpha(ctx, 0.4 * alpha);
    drawCentred(
      ctx,
      glow,
      width * 0.5,
      height * 0.8,
      width * 1.9,
      height * 0.45
    );
    ctx.globalCompositeOperation = 'source-over';
  }

  /** A row of tiles that moves to the left. `top` and `tall` are in pixels. */
  function drawTiles(
    ctx: Ctx,
    frame: SceneFrame,
    tile: Sprite,
    top: number,
    tall: number,
    pace: number,
    start: number,
    alpha: number
  ): void {
    // Whole pixels, so that no seam shows between two tiles.
    const wide = Math.round(tall * (TILE.width / TILE.height));
    const moved = frame.time * pace * unitFor(frame);
    setAlpha(ctx, alpha * frame.alpha);
    let x = -Math.round(fract(moved / wide + start) * wide);
    for (; x < frame.width; x += wide) ctx.drawImage(tile, x, top, wide, tall);
  }

  function drawLine(ctx: Ctx, points: readonly Point[]): void {
    points.forEach(([x, y], i) => {
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
  }

  /** The lines of a bear, for the coat and for the bear in the sky. */
  function traceStars(ctx: Ctx, rig: Rig, isSky: boolean): readonly Point[] {
    const cos = Math.cos(rig.nod);
    const sin = Math.sin(rig.nod);
    const [neckX, neckY] = ADULT.neck;
    const body = BODY_STARS.map(([x, y]): Point => [x, y + rig.bob]);
    const head = (isSky ? SKY_HEAD : HEAD_STARS).map(([x, y]): Point => {
      const dx = x - neckX;
      const dy = y - neckY;
      return [
        neckX + dx * cos - dy * sin,
        neckY + dx * sin + dy * cos + rig.bob,
      ];
    });
    const back = isSky
      ? SKY_BODY.map(([x, y]): Point => [x, y + rig.bob])
      : body.slice(0, 4);
    const chest = body[5]!;
    const belly = body[6]!;
    const rump = body[7]!;
    ctx.beginPath();
    drawLine(ctx, [rump, ...back, ...head, chest, belly, rump]);
    const spots = [...back, ...head, chest, belly, rump];
    const legs = isSky
      ? [rig.hind, rig.front, rig.farHind, rig.farFront]
      : [rig.hind, rig.front];
    for (const leg of legs) {
      const isHind = leg === rig.hind || leg === rig.farHind;
      const [, knee, ankle, paw] = leg.joints;
      const foot: Point = [ankle![0], paw![1] - 7];
      const toe: Point = [paw![0] + 12, paw![1] - 5];
      drawLine(ctx, [isHind ? rump : chest, knee!, foot, toe]);
      spots.push(knee!, foot, toe);
    }
    if (!isSky) {
      drawLine(ctx, [back[3]!, body[4]!, chest]);
      spots.push(body[4]!);
    }
    return spots;
  }

  function drawSkyBear(ctx: Ctx, frame: SceneFrame): void {
    const shown = reveal(frame.crowd, 0.48, 0.66);
    if (shown <= 0) return;
    const { width, height, minSide, time, alpha } = frame;
    const unit = Math.min(minSide * 0.0021, height * 0.0013);
    const rig = poseRig(ADULT, time / 3.4, 0);
    const span = width + 300 * unit;
    const x = -140 * unit + fract(time * 0.016 + 0.3) * span;
    ctx.save();
    ctx.translate(x, height * 0.285);
    ctx.scale(unit, unit);
    const spots = traceStars(ctx, rig, true);
    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = 1.3 / unit;
    setAlpha(ctx, 0.6 * shown * alpha);
    ctx.stroke();
    ctx.globalCompositeOperation = 'lighter';
    spots.forEach(([spotX, spotY], i) => {
      setAlpha(
        ctx,
        (0.75 + 0.25 * Math.sin(time * 1.7 + i * 2)) * shown * alpha
      );
      drawCentred(ctx, i % 5 === 3 ? amber : twinkle, spotX, spotY, 17);
    });
    ctx.restore();
  }

  function drawGiant(ctx: Ctx, frame: SceneFrame): void {
    const shown = reveal(frame.crowd, 0.72, 0.92);
    if (shown <= 0) return;
    const { width, height, minSide, time, alpha } = frame;
    const x = width * 0.18;
    const foot = height * (HORIZON + 0.025);
    const unit = Math.min(minSide * 0.0023, height * 0.0012);
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < FALLING_STARS; i++) {
      const run = time * 0.16 + i / FALLING_STARS;
      const age = fract(run) * 1.7;
      if (age >= 1) continue;
      const seed = Math.floor(run) * 7 + i;
      const fromX = x + (noise(seed) * 1.5 - 0.35) * 190 * unit;
      const fromY = foot - (225 + noise(seed + 50) * 110) * unit;
      const go = age * 150 * unit;
      ctx.save();
      ctx.translate(fromX - go * 0.55, fromY + go);
      ctx.rotate(0.5);
      const light = Math.sin(Math.PI * age) * shown * alpha;
      setAlpha(ctx, 0.75 * light);
      // The tail sprite is bright at its top, so turn it over.
      ctx.scale(1, -1);
      ctx.drawImage(tail, -1, 0, 2, 58 * unit);
      setAlpha(ctx, light);
      drawCentred(ctx, amber, 0, 0, 20 * unit);
      ctx.restore();
    }
    setAlpha(ctx, 0.35 * shown * alpha);
    drawCentred(ctx, glow, x, foot - 110 * unit, 300 * unit, 330 * unit);
    ctx.globalCompositeOperation = 'source-over';
    ctx.save();
    // It gets up from behind the mountains.
    ctx.translate(x, foot + (1 - shown) * 130 * unit);
    ctx.rotate(Math.sin(time * 0.5) * 0.02);
    ctx.scale(unit, unit * (1 + 0.008 * Math.sin(time * 1.1)));
    setAlpha(ctx, solid(alpha) * shown);
    drawPart(ctx, giant);
    ctx.restore();
  }

  function drawPuffs(
    ctx: Ctx,
    frame: SceneFrame,
    x: number,
    y: number,
    unit: number,
    phase: number
  ): void {
    const { alpha } = frame;
    ctx.globalCompositeOperation = 'lighter';
    for (const [offset, legX] of [
      [OFFSETS.hind, ADULT.hind.x],
      [OFFSETS.front, ADULT.front.x],
      [OFFSETS.farHind, ADULT.hind.x + 11],
      [OFFSETS.farFront, ADULT.front.x + 11],
    ] as const) {
      const age = fract(phase + offset);
      const light = Math.min(age * 12, 1) * (1 - age) ** 2;
      // It stays where the paw came down, so it goes back with the ground.
      const at = legX + ADULT.stride * (0.5 - age / DUTY) + 8;
      setAlpha(ctx, 0.5 * light * alpha);
      drawCentred(
        ctx,
        glow,
        x + at * unit,
        y - 2 * unit,
        (50 + 80 * age) * unit,
        (16 + 26 * age) * unit
      );
      for (let i = 0; i < 2 && light > 0.05; i++) {
        setAlpha(ctx, light * alpha);
        drawCentred(
          ctx,
          i ? amber : twinkle,
          x + (at + (i ? 20 : -16) * (0.6 + age)) * unit,
          y - (6 + (34 + i * 12) * age) * unit,
          13 * unit
        );
      }
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  function drawMother(ctx: Ctx, frame: SceneFrame): void {
    const { width, height, time, alpha, energy } = frame;
    const unit = unitFor(frame);
    const phase = time / BEAR_CYCLE_SECONDS;
    const rig = poseRig(ADULT, phase, 0.03 + Math.sin(time * 0.37) * 0.06);
    const x = width * 0.47;
    const y = height * PAWS;
    mother.pose(rig, inner => {
      // The sky in the coat moves less than the coat, like a far thing.
      const drift = Math.sin(time * 0.06) * 14;
      inner.globalAlpha = 0.85;
      inner.drawImage(innerSky, -140 + drift, -170, 320, 210);
      const spots = traceStars(inner, rig, false);
      inner.strokeStyle = '#c6d0ff';
      inner.lineWidth = 1;
      inner.globalAlpha = 0.5;
      inner.stroke();
      spots.forEach(([spotX, spotY], i) => {
        const shine = 0.75 + 0.2 * Math.sin(time * 1.6 + i * 1.9);
        setAlpha(inner, shine + 0.1 * energy);
        drawCentred(inner, i % 4 === 3 ? amber : twinkle, spotX, spotY, 17);
      });
    });
    mother.draw(ctx, x, y, unit, solid(alpha));
    drawPuffs(ctx, frame, x, y, unit, phase);
  }

  function drawCubs(ctx: Ctx, frame: SceneFrame): void {
    const { width, height, time, alpha, crowd } = frame;
    const unit = unitFor(frame);
    cubs.forEach(({ bear, x, phase, size }, i) => {
      const shown = reveal(crowd, 0.16 + i * 0.05, 0.28 + i * 0.05);
      if (shown <= 0) return;
      const scale = unit * size * 1.12;
      const turn = (time * WALK_PACE * DUTY) / (CUB.stride * size * 1.12);
      // Now and then a jump after a star that is just too high.
      const beat = fract(time / 5.2 + phase);
      const jump = beat < 0.16 ? Math.sin((beat / 0.16) * Math.PI) : 0;
      const pitch = beat < 0.16 ? Math.cos((beat / 0.16) * Math.PI) * -0.3 : 0;
      const look = -0.12 - jump * 0.25 + Math.sin(time * 0.9 + i * 2) * 0.12;
      // Close to the mother on a wide screen, and in view on a narrow one.
      const reach = Math.min(width * 0.31, unit * 165);
      const placeX =
        width * 0.47 + (x + Math.sin(time * 0.31 + i * 2.4) * 0.1) * reach;
      const placeY = height * (PAWS + 0.028);
      bear.pose(poseRig(CUB, turn + phase, look));
      ctx.save();
      ctx.translate(placeX, placeY - jump * 26 * scale);
      ctx.rotate(pitch);
      bear.draw(ctx, 0, 0, scale, solid(alpha) * shown);
      ctx.restore();
      ctx.globalCompositeOperation = 'lighter';
      const float = Math.sin(time * 1.4 + i * 3);
      setAlpha(ctx, (0.75 + 0.25 * float) * shown * alpha);
      drawCentred(
        ctx,
        amber,
        placeX + (62 + 8 * Math.sin(time * 0.8 + i)) * scale,
        placeY - (92 + 7 * float + jump * 14) * scale,
        24 * scale
      );
      ctx.globalCompositeOperation = 'source-over';
    });
  }

  return {
    resize(width, height) {
      starCount = countForArea(width, height, 1_000, 200, MAX_STARS);
    },
    update() {},
    draw(ctx, frame) {
      const { height, minSide } = frame;
      const size = clamp(height * 0.2, minSide * 0.2, minSide * 0.45);
      const horizon = height * HORIZON;
      const paws = height * PAWS;
      drawSky(ctx, frame);
      drawSkyBear(ctx, frame);
      drawGiant(ctx, frame);
      drawTiles(
        ctx,
        frame,
        farRange,
        horizon - size * 0.42,
        size * 0.7,
        3,
        0.2,
        0.9
      );
      drawTiles(
        ctx,
        frame,
        farClouds,
        horizon + size * 0.02,
        size,
        6,
        0.6,
        0.95
      );
      drawTiles(
        ctx,
        frame,
        midRange,
        paws - size * 0.6,
        size * 0.66,
        WALK_PACE * 0.6,
        0,
        1
      );
      drawTiles(
        ctx,
        frame,
        nearClouds,
        paws - size * 0.2,
        size * 1.2,
        WALK_PACE,
        0.3,
        1
      );
      drawMother(ctx, frame);
      drawCubs(ctx, frame);
      drawTiles(
        ctx,
        frame,
        nearRange,
        height - size * 0.49,
        size * 0.52,
        WALK_PACE * 1.25,
        0.5,
        1
      );
    },
  };
};
