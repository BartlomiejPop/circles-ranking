import {
  cacheGradient,
  createGlow,
  createTwinkle,
  drawCentred,
  fillRays,
  RayPicture,
  setAlpha,
  type Sprite,
} from '../canvas';
import {
  clamp,
  clamp01,
  fill,
  fract,
  lerp,
  random,
  smoothstep,
  TAU,
} from '../math';
import { withAlpha } from '../palette';
import type { SceneFactory, SceneFrame } from '../types';
import { fillTuft, paintPicture } from './finaleShared';
import { addBlob, addLimb, inSpace, solid, type Point } from './lateShared';

type Ctx = CanvasRenderingContext2D;

// ---------------------------------------------------------------- The sky

/** Threads of fire that follow one current, so it is not a blurred spot. */
function createFireCloud(colors: readonly string[]): Sprite {
  const size = 420;
  return paintPicture(size, size, 1, size / 2, size / 2, ctx => {
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    const seed = random(0, TAU);
    const current = (x: number, y: number): number =>
      seed +
      1.5 * Math.sin(x * 0.011 + seed) +
      1.3 * Math.cos(y * 0.014 - seed) +
      0.6 * Math.sin((x + y) * 0.023);
    const haze = colors.map(color => createGlow(color, 64));
    for (let i = 0; i < 250; i++) {
      const angle = random(0, TAU);
      const reach = random(0, 1) ** 0.7 * 150;
      let x = Math.cos(angle) * reach;
      let y = Math.sin(angle) * reach;
      const tint = i % colors.length;
      const fade = 1 - reach / 175;
      if (i < 90) {
        ctx.globalAlpha = 0.1 * fade;
        drawCentred(ctx, haze[tint] as Sprite, x, y, random(70, 150));
      }
      ctx.strokeStyle = colors[tint] as string;
      ctx.lineWidth = random(0.6, 2.6);
      ctx.globalAlpha = random(0.05, 0.22) * fade;
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let step = 0; step < 12; step++) {
        const turn = current(x, y);
        x += Math.cos(turn) * 6;
        y += Math.sin(turn) * 6;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  });
}

/** A feather of thin gas, as large as a part of the sky. */
function createFeatherNebula(color: string, edge: string): Sprite {
  return paintPicture(460, 200, 1, 20, 100, ctx => {
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    const spine = (t: number): Point => [t * 400, 34 * Math.sin(t * 2.6) - 14];
    const mist = createGlow(color, 64);
    for (let i = 0; i < 40; i++) {
      const t = i / 40;
      const [x, y] = spine(t);
      ctx.globalAlpha = 0.1;
      drawCentred(ctx, mist, x, y, 40 + 95 * Math.sin(Math.PI * t ** 0.8));
    }
    for (let i = 0; i < 260; i++) {
      const t = i / 260;
      const [x, y] = spine(t);
      const side = i % 2 === 0 ? 1 : -1;
      const long = 70 * Math.sin(Math.PI * (0.06 + 0.9 * t ** 0.8));
      const reach = long * random(0.7, 1.08);
      ctx.strokeStyle = i % 5 === 0 ? edge : color;
      ctx.globalAlpha = random(0.1, 0.34);
      ctx.lineWidth = random(0.6, 1.8);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(
        x + reach * 0.35,
        y + side * reach * 0.62,
        x + reach * 1.05,
        y + side * reach * 0.86
      );
      ctx.stroke();
    }
    ctx.strokeStyle = edge;
    ctx.globalAlpha = 0.5;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let i = 0; i <= 30; i++) ctx.lineTo(...at2(spine(i / 30)));
    ctx.stroke();
  });
}

const at2 = (point: Point): [number, number] => [point[0], point[1]];

// ------------------------------------------------------------- The phoenix

interface FeatherLook {
  root: string;
  mid: string;
  tip: string;
  rim: string;
}

const PRIMARY: FeatherLook = {
  root: '#7a0f22',
  mid: '#d23a1a',
  tip: '#ffb13d',
  rim: '#ffd884',
};
const SECONDARY: FeatherLook = {
  root: '#8f1424',
  mid: '#e2501c',
  tip: '#ffa233',
  rim: '#ffc766',
};
const COVERT: FeatherLook = {
  root: '#a81c20',
  mid: '#ef6a20',
  tip: '#ffc650',
  rim: '#ffe29a',
};

/** Every feather picture is 100 long and 30 wide, with the root at 0, 0. */
const FEATHER = { left: 4, half: 19, width: 112, scale: 2 } as const;

function pathFeather(ctx: Ctx, long: number, wide: number): void {
  // The front edge is flat and the back edge full, as in a real wing feather.
  ctx.beginPath();
  ctx.moveTo(-2, 0);
  ctx.bezierCurveTo(
    long * 0.2,
    -wide * 0.42,
    long * 0.72,
    -wide * 0.5,
    long,
    wide * 0.12
  );
  ctx.bezierCurveTo(
    long * 0.93,
    wide * 0.2,
    long * 0.9,
    wide * 0.22,
    long * 0.86,
    wide * 0.44
  );
  ctx.bezierCurveTo(
    long * 0.82,
    wide * 0.32,
    long * 0.79,
    wide * 0.36,
    long * 0.72,
    wide * 0.6
  );
  ctx.bezierCurveTo(long * 0.4, wide * 0.66, long * 0.12, wide * 0.4, -2, 0);
  ctx.closePath();
}

function paintFeather({ root, mid, tip, rim }: FeatherLook): Sprite {
  const { left, half, width, scale } = FEATHER;
  return paintPicture(width, half * 2, scale, left, half, ctx => {
    ctx.fillStyle = rim;
    pathFeather(ctx, 100, 30);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-atop';
    const fire = ctx.createLinearGradient(0, 0, 100, 0);
    fire.addColorStop(0, root);
    fire.addColorStop(0.5, mid);
    fire.addColorStop(1, tip);
    ctx.fillStyle = fire;
    ctx.save();
    ctx.translate(-0.6, 1.3);
    pathFeather(ctx, 98.5, 27.5);
    ctx.fill();
    ctx.restore();
    ctx.lineCap = 'round';
    for (let i = 0; i < 34; i++) {
      const x = 4 + i * 2.8;
      ctx.strokeStyle = i % 3 === 0 ? rim : root;
      ctx.globalAlpha = i % 3 === 0 ? 0.3 : 0.32;
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(x + 13, 19);
      ctx.quadraticCurveTo(x + 6, 6, x, 0.5);
      ctx.quadraticCurveTo(x + 7, -7, x + 13, -15);
      ctx.stroke();
    }
    ctx.globalAlpha = 0.85;
    ctx.strokeStyle = rim;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-2, 0);
    ctx.quadraticCurveTo(60, -3, 97, 3);
    ctx.stroke();
  });
}

const ARM = { length: 60, width: 88, top: -16, height: 62 } as const;

/** The small feathers that cover one bone of the wing. The bone is `x`. */
function paintArm(): Sprite {
  return paintPicture(ARM.width, ARM.height, 2, 14, -ARM.top, ctx => {
    const rows = [
      { y: 9, long: 31, wide: 13, tone: '#c22e1c', edge: '#ff9a3c', count: 7 },
      { y: 3, long: 25, wide: 12, tone: '#e35a1f', edge: '#ffbe58', count: 8 },
      { y: -3, long: 20, wide: 11, tone: '#f58a2c', edge: '#ffd680', count: 9 },
      { y: -7, long: 14, wide: 9, tone: '#ffae45', edge: '#ffe6a6', count: 10 },
    ];
    for (const { y, long, wide, tone, edge, count } of rows) {
      for (let i = count - 1; i >= 0; i--) {
        const x = -6 + (i / (count - 1)) * (ARM.length + 6);
        const lean = long * 0.42;
        ctx.fillStyle = edge;
        fillTuft(
          ctx,
          x,
          y - 3,
          x + lean * 0.7,
          y + long * 0.6,
          x + lean,
          y + long,
          wide
        );
        ctx.fillStyle = tone;
        fillTuft(
          ctx,
          x - 0.6,
          y - 4,
          x + lean * 0.66,
          y + long * 0.52,
          x + lean * 0.9,
          y + long * 0.88,
          wide * 0.8
        );
      }
    }
    for (let i = 0; i < 13; i++) {
      const x = -8 + i * 5.6;
      ctx.fillStyle = i % 2 === 0 ? '#ffd27c' : '#ff9d3a';
      fillTuft(ctx, x, -9, x + 7, -10, x + 14, -5, 6);
    }
  });
}

const PLUME = { length: 330, half: 26, scale: 1.7 } as const;
const PLUME_PARTS = 11;

/** A tail plume: loose fire barbs and a flame-shaped mark near the tip. */
function paintPlume(): Sprite {
  const { length, half, scale } = PLUME;
  return paintPicture(length + 8, half * 2, scale, 4, half, ctx => {
    const tones = ['#8c1230', '#c72a1c', '#ef6420', '#ffa83a', '#ffd47a'];
    const tuft = (x: number, long: number, tone: string, wide: number) => {
      ctx.fillStyle = tone;
      for (const side of [-1, 1]) {
        fillTuft(
          ctx,
          x,
          0,
          x + long * 0.7,
          side * long * 0.42,
          x + long * 1.5,
          side * long * random(0.55, 0.75),
          wide
        );
      }
    };
    for (let layer = 0; layer < 2; layer++) {
      const count = 64;
      for (let i = 0; i < count; i++) {
        const t = i / count;
        const x = 6 + t * (length - 64);
        const swell = 9 + 8 * t + 13 * smoothstep((t - 0.72) / 0.2);
        const tone = clamp(Math.floor(t * 3.4 + layer + (i % 2)), 0, 4);
        tuft(x, swell * (layer === 0 ? 1.15 : 0.7), tones[tone] as string, 6);
      }
    }
    const flame = (x: number, long: number, wide: number, tone: string) => {
      ctx.fillStyle = tone;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.bezierCurveTo(
        x + long * 0.2,
        -wide,
        x + long * 0.6,
        -wide,
        x + long,
        0
      );
      ctx.bezierCurveTo(x + long * 0.6, wide, x + long * 0.2, wide, x, 0);
      ctx.fill();
    };
    flame(length - 82, 80, 19, '#ffcf6a');
    flame(length - 77, 62, 14, '#e2481c');
    flame(length - 72, 46, 9.5, '#7d1048');
    flame(length - 68, 30, 5, '#ff9a4a');
    ctx.strokeStyle = '#ffdc94';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-2, 0);
    ctx.lineTo(length - 74, 0);
    ctx.stroke();
  });
}

const BODY = { width: 84, height: 142, x: 42, y: 50 } as const;

function pathBody(ctx: Ctx): void {
  ctx.beginPath();
  ctx.moveTo(0, -46);
  ctx.bezierCurveTo(20, -44, 32, -26, 31, -6);
  ctx.bezierCurveTo(29, 24, 13, 46, 0, 84);
  ctx.bezierCurveTo(-13, 46, -29, 24, -31, -6);
  ctx.bezierCurveTo(-32, -26, -20, -44, 0, -46);
  ctx.closePath();
}

function paintBody(): Sprite {
  return paintPicture(BODY.width, BODY.height, 2, BODY.x, BODY.y, ctx => {
    // Loose feathers at the legs break the smooth outline.
    for (let i = 0; i < 12; i++) {
      const side = i % 2 === 0 ? 1 : -1;
      const y = 10 + i * 4;
      ctx.fillStyle = i % 3 === 0 ? '#ff9c3a' : '#c22a1c';
      fillTuft(
        ctx,
        side * 11,
        y,
        side * 21,
        y + 14,
        side * (21 - i),
        y + 34,
        11
      );
    }
    const shade = ctx.createLinearGradient(-28, 0, 28, 0);
    shade.addColorStop(0, '#8c1424');
    shade.addColorStop(0.5, '#e8641f');
    shade.addColorStop(1, '#8c1424');
    ctx.fillStyle = shade;
    pathBody(ctx);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-atop';
    for (let row = 9; row >= 0; row--) {
      const y = -40 + row * 11;
      for (let i = -4; i <= 4; i++) {
        const x = (i + (row % 2) * 0.5) * 7.6;
        const near = 1 - Math.min(Math.abs(x) / 26, 1);
        ctx.globalAlpha = 0.4 + 0.5 * near;
        ctx.fillStyle = near > 0.5 ? '#ffd27a' : '#ff9a3c';
        fillTuft(ctx, x, y - 6, x, y + 7, x * 0.96, y + 15, 9);
        ctx.globalAlpha = 0.9;
        ctx.fillStyle = near > 0.5 ? '#f08a2c' : '#c43a1c';
        fillTuft(ctx, x, y - 7, x, y + 5, x * 0.96, y + 12.5, 7.4);
      }
    }
  });
}

const HEAD = { width: 104, height: 146, x: 44, y: 112 } as const;

/** Neck and head in side view. It looks to the right, the neck ends at 0, 0. */
function paintHead(): Sprite {
  return paintPicture(HEAD.width, HEAD.height, 2, HEAD.x, HEAD.y, ctx => {
    const neck: readonly Point[] = [
      [0, 10],
      [-5, -14],
      [-5, -38],
      [4, -60],
      [15, -74],
    ];
    const shade = ctx.createLinearGradient(-16, 0, 20, 0);
    shade.addColorStop(0, '#a01a22');
    shade.addColorStop(0.55, '#ee6c20');
    shade.addColorStop(1, '#ffb648');
    ctx.fillStyle = shade;
    ctx.beginPath();
    addLimb(ctx, neck, [46, 30, 20, 17, 18]);
    ctx.fill();
    // Rows of pointed feathers from the chest up. The low ones hang over the
    // body, so that the neck has no lower edge.
    for (let row = 0; row < 15; row++) {
      const t = row / 14;
      const y = lerp(4, -72, t);
      const middle = lerp(-1, 12, t) - 8 * Math.sin(Math.PI * t);
      const half = lerp(21, 7, Math.min(t * 1.5, 1));
      const long = lerp(21, 11, t);
      for (let i = -3; i <= 3; i++) {
        const part = (i + (row % 2) * 0.5) / 3.2;
        if (Math.abs(part) > 1) continue;
        const x = middle + part * half;
        const back = part < -0.45;
        const lean = -3 + part * 2;
        ctx.fillStyle = back ? '#ef6a22' : '#ffcf78';
        fillTuft(ctx, x, y - 5, x, y + long * 0.4, x + lean, y + long, 7.5);
        ctx.fillStyle = back ? '#a81e20' : part > 0.4 ? '#f79a36' : '#df531e';
        fillTuft(
          ctx,
          x,
          y - 6,
          x,
          y + long * 0.3,
          x + lean * 0.9,
          y + long * 0.8,
          6.2
        );
      }
    }
    // Hackles: loose feathers along the back of the neck.
    for (let i = 0; i < 12; i++) {
      const t = i / 11;
      const y = lerp(-76, -16, t);
      const x = lerp(6, -11, Math.sin(t * 1.7));
      ctx.fillStyle = ['#c22a1c', '#f07a26', '#ffba4e'][i % 3] as string;
      fillTuft(ctx, x, y, x - 8, y + 8, x - 12 - 3 * t, y + 23, 7);
    }
    // The beak is under the face, so that the feathers cover its root.
    ctx.fillStyle = '#7a3412';
    ctx.beginPath();
    addBlob(ctx, [
      [24, -72, 1],
      [35, -72],
      [42, -69, 1],
      [34, -66],
      [24, -66, 1],
    ]);
    ctx.fill();
    ctx.fillStyle = '#ffe3a0';
    ctx.beginPath();
    ctx.moveTo(22, -86);
    ctx.bezierCurveTo(36, -88, 50, -82, 49, -63);
    ctx.bezierCurveTo(45, -71, 38, -73, 23, -72);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f59434';
    ctx.beginPath();
    addBlob(ctx, [
      [2, -72],
      [5, -87],
      [16, -93],
      [27, -87],
      [31, -80],
      [28, -72],
      [20, -65],
      [8, -62],
    ]);
    ctx.fill();
    ctx.fillStyle = '#ffce72';
    fillTuft(ctx, 27, -76, 14, -70, 0, -58, 9);
    fillTuft(ctx, 28, -86, 14, -92, -2, -90, 7);
    // A narrow eye under a brow: proud, and never a round spot.
    ctx.fillStyle = '#3a0812';
    ctx.beginPath();
    addBlob(ctx, [
      [13, -82, 1],
      [18, -84.5],
      [24, -80, 1],
      [18, -79.5],
    ]);
    ctx.fill();
  });
}

const CREST = { width: 84, height: 78, x: 74, y: 66 } as const;

function paintCrest(): Sprite {
  return paintPicture(CREST.width, CREST.height, 2, CREST.x, CREST.y, ctx => {
    const plumes = [
      [-34, -4, -60, 4, '#b8241e'],
      [-34, -18, -66, -18, '#dc451c'],
      [-26, -30, -58, -40, '#ef7024'],
      [-14, -36, -38, -56, '#ff9a38'],
      [-2, -30, -14, -52, '#ffbe58'],
    ] as const;
    for (const [bendX, bendY, tipX, tipY, tone] of plumes) {
      ctx.fillStyle = tone;
      fillTuft(ctx, 0, 0, bendX, bendY, tipX, tipY, 6);
      ctx.save();
      ctx.translate(tipX, tipY);
      ctx.rotate(Math.atan2(tipY - bendY, tipX - bendX));
      for (const [scale, color] of [
        [1, '#ffd884'],
        [0.6, '#c2281c'],
      ] as const) {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(-13 * scale, 0);
        ctx.quadraticCurveTo(-3 * scale, -8 * scale, 7 * scale, 0);
        ctx.quadraticCurveTo(-3 * scale, 8 * scale, -13 * scale, 0);
        ctx.fill();
      }
      ctx.restore();
    }
  });
}

/** How wide the open wings are, in units of the bird. */
const WING_SPAN = 416;
const ENTRANCE_SECONDS = 5;
const ROUND_SECONDS = 28;

interface Flight {
  /** From the centre of the canvas, as a part of its width. */
  x: number;
  /** As a part of the height. */
  y: number;
  scale: number;
  /** 0: the wings are closed. 1: they are fully open. */
  open: number;
}

/** Up at 0, down at 1: it waits at both ends and goes fast between them. */
function levelAt(turn: number): number {
  return (
    smoothstep((turn - 0.42) / 0.13) * (1 - smoothstep((turn - 0.87) / 0.13))
  );
}

function flightAt(age: number, out: Flight): void {
  if (age < ENTRANCE_SECONDS) {
    const rise = smoothstep((age - 0.1) / 2.5);
    const climb = smoothstep((age - 2.9) / 2.1);
    out.x = 0.05 * Math.sin(age * 1.6) * (1 - climb);
    out.y = lerp(lerp(1.24, 0.46, rise), 0.23, climb);
    out.scale = lerp(lerp(0.8, 1.06, rise), 1, climb);
    out.open = smoothstep((age - 1.1) / 1.5);
    return;
  }
  const since = age - ENTRANCE_SECONDS;
  // The first round starts in the middle of the upper part.
  const turn = fract(since / ROUND_SECONDS + 0.17);
  const low = levelAt(turn);
  // The turn of -1 to 1 is at the two ways between up and down.
  const swing = -Math.cos(TAU * (turn + 0.02));
  const settle = smoothstep(since / 3);
  out.x = 0.36 * swing * (0.15 + 0.85 * swing ** 4) * settle;
  out.y = lerp(0.23, 0.695, low) + 0.014 * Math.sin(since * 0.9) * settle;
  // Small on the way through the middle, as if it flies far behind it.
  out.scale = lerp(1, 0.74, low) - 1.3 * low * (1 - low);
  out.open = 1;
}

const PLUMES = [
  { side: -1, long: 1, wide: 1, phase: 0 },
  { side: 1, long: 1, wide: 1, phase: 2.2 },
  { side: -0.66, long: 0.86, wide: 1, phase: 1.1 },
  { side: 0.66, long: 0.86, wide: 1, phase: 3.4 },
  { side: -0.26, long: 0.6, wide: 0.86, phase: 4.6 },
  { side: 0.26, long: 0.6, wide: 0.86, phase: 5.3 },
] as const;

const PRIMARIES = 9;
const SECONDARIES = 7;
const COVERTS = 7;

// ------------------------------------------------------------- The spirits

/** Two tones of gold make the marks that a silhouette needs. */
type Tone = 'body' | 'dark' | 'light';
interface Layer {
  tone: Tone;
  shape(ctx: Ctx): void;
}
interface Runner {
  /** Paints the animal at a part of its stride. It looks to the right. */
  layers(phase: number): Layer[];
  size: number;
  /** Strides in a second. */
  pace: number;
  hop: number;
}

const BOX = { left: -98, top: -178, width: 196, height: 192 } as const;
const STRIDE_FRAMES = 10;

interface LegBuild {
  x: number;
  y: number;
  long: number;
  wide: number;
  swing: number;
}

function addRunLeg(
  ctx: Ctx,
  leg: LegBuild,
  hind: boolean,
  phase: number
): void {
  const { x, y, long, wide, swing } = leg;
  const angle = swing * Math.sin(phase * TAU);
  // A leg on its way to the front is bent and off the ground.
  const bent = Math.max(Math.cos(phase * TAU), 0);
  const bones: readonly (readonly [part: number, turn: number])[] = hind
    ? [
        [0.36, angle + 0.42],
        [0.36, angle - 0.6 - 0.75 * bent],
        [0.32, angle + 0.12 - 0.35 * bent],
      ]
    : [
        [0.4, angle + 0.02 + 0.25 * bent],
        [0.36, angle - 0.06 - 1.15 * bent],
        [0.24, angle - 0.1 - 1.5 * bent],
      ];
  const joints: Point[] = [[x, y]];
  let atX = x;
  let atY = y;
  for (const [part, turn] of bones) {
    atX += Math.sin(turn) * part * long;
    atY += Math.cos(turn) * part * long;
    joints.push([atX, atY]);
  }
  const last = bones[2]?.[1] ?? 0;
  joints.push([
    atX + Math.cos(last * 0.6) * wide * 0.8,
    atY - Math.sin(last * 0.6) * wide * 0.8,
  ]);
  addLimb(
    ctx,
    joints,
    hind
      ? [wide * 3, wide * 1.7, wide, wide * 0.95, wide * 0.5]
      : [wide * 2.3, wide * 1.4, wide, wide * 0.95, wide * 0.5]
  );
}

interface Beast {
  torso: readonly Point[];
  front: LegBuild;
  hind: LegBuild;
  neck: readonly [from: Point, to: Point, wideFrom: number, wideTo: number];
  head: { at: Point; angle: number; scale: number };
  size: number;
  pace: number;
  hop?: number;
  legTone?: Tone;
  /** Drawn behind the body, in the space of the body. */
  back?(phase: number): Layer[];
  /** Drawn in the space of the head. */
  skull: readonly Layer[];
  /** Drawn on the body, for example stripes. */
  marks?(phase: number): Layer[];
}

/** The gait is a gallop: the two front legs, then the two hind legs. */
function createRunner(beast: Beast): Runner {
  const { front, hind, neck, head, legTone = 'body' } = beast;
  return {
    size: beast.size,
    pace: beast.pace,
    hop: beast.hop ?? 5,
    layers(phase) {
      const pitch = 0.055 * Math.sin((phase + 0.1) * TAU);
      const lean = (shape: (ctx: Ctx) => void) => (ctx: Ctx) =>
        inSpace(ctx, [0, front.y], pitch, 1, () => {
          ctx.translate(0, -front.y);
          shape(ctx);
        });
      const legs = (shift: number, tone: Tone): Layer => ({
        tone,
        shape: lean(ctx => {
          addRunLeg(ctx, front, false, phase + shift);
          addRunLeg(ctx, hind, true, phase + 0.5 + shift);
        }),
      });
      const nod = 0.06 * Math.sin((phase + 0.35) * TAU);
      const all = (layers: readonly Layer[]): Layer[] =>
        layers.map(({ tone, shape }) => ({ tone, shape: lean(shape) }));
      return [
        legs(0.14, 'dark'),
        ...all(beast.back?.(phase) ?? []),
        legs(0, legTone),
        {
          tone: 'body',
          shape: lean(ctx => {
            addBlob(ctx, beast.torso);
            addLimb(
              ctx,
              [
                neck[0],
                [(neck[0][0] + neck[1][0]) / 2, (neck[0][1] + neck[1][1]) / 2],
                neck[1],
              ],
              [neck[2], (neck[2] + neck[3]) / 2, neck[3]]
            );
          }),
        },
        ...all(beast.marks?.(phase) ?? []),
        ...beast.skull.map(({ tone, shape }) => ({
          tone,
          shape: lean(ctx =>
            inSpace(ctx, head.at, head.angle + nod, head.scale, () =>
              shape(ctx)
            )
          ),
        })),
      ];
    },
  };
}

const layer = (tone: Tone, ...outlines: (readonly Point[])[]): Layer => ({
  tone,
  shape: ctx => outlines.forEach(outline => addBlob(ctx, outline)),
});

const limb = (
  tone: Tone,
  joints: readonly Point[],
  widths: readonly number[]
): Layer => ({ tone, shape: ctx => addLimb(ctx, joints, widths) });

const wag = (phase: number, late = 0): number => Math.sin((phase - late) * TAU);

const CAT_SKULL: readonly Layer[] = [
  layer('dark', [
    [0, -9],
    [3, -23, 1],
    [11, -10],
  ]),
  layer(
    'body',
    [
      [-13, 0],
      [-10, -10],
      [1, -13],
      [11, -8],
      [18, 1],
      [16, 7],
      [5, 11],
      [-8, 10],
    ],
    [
      [-12, -5],
      [-9, -25, 1],
      [2, -11],
    ]
  ),
];

const dogSkull = (ruff: number): readonly Layer[] => [
  layer('dark', [
    [0, -9],
    [4, -27, 1],
    [11, -9],
  ]),
  layer(
    'body',
    [
      [-12, 2],
      [-9, -10],
      [3, -13],
      [13, -7],
      [32, 1],
      [33, 5],
      [20, 9],
      [6, 12],
      [-6, 13],
    ],
    [
      [-11, -4],
      [-8, -30, 1],
      [3, -10],
    ],
    [
      [2, 6],
      [-2, 14 + ruff, 1],
      [-10, 10],
      [-14, 16 + ruff, 1],
      [-16, 2],
      [-8, -4],
    ]
  ),
];

const BIG_CAT_FACE: readonly Point[] = [
  [-14, 0],
  [-11, -12],
  [2, -16],
  [13, -11],
  [24, -3],
  [26, 5],
  [22, 12],
  [8, 14],
  [-8, 12],
];
const BIG_CAT_EAR: readonly Point[] = [
  [-12, -9],
  [-13, -19],
  [-6, -23],
  [1, -18],
  [1, -11],
];

const HORSE_FACE: readonly Point[] = [
  [-12, -2],
  [-6, -13],
  [6, -12],
  [22, 3],
  [33, 13],
  [33, 20],
  [25, 22],
  [12, 14],
  [2, 13],
  [-8, 10],
];

const rabbit = createRunner({
  size: 0.74,
  pace: 2.1,
  hop: 15,
  torso: [
    [-38, -26],
    [-32, -44],
    [-12, -52],
    [12, -44],
    [28, -36],
    [30, -22],
    [16, -14],
    [-8, -12],
    [-28, -12],
  ],
  front: { x: 18, y: -24, long: 26, wide: 6, swing: 0.95 },
  hind: { x: -22, y: -26, long: 36, wide: 7.5, swing: 1 },
  neck: [[16, -34], [34, -46], 26, 18],
  head: { at: [38, -50], angle: 0.1, scale: 1 },
  back: () => [
    layer('light', [
      [-34, -34],
      [-42, -42],
      [-52, -38],
      [-53, -28],
      [-44, -22],
      [-35, -25],
    ]),
  ],
  skull: [
    limb(
      'dark',
      [
        [-3, -7],
        [-9, -26],
        [-22, -45],
      ],
      [6, 11, 3]
    ),
    layer('body', [
      [-11, 1],
      [-8, -9],
      [3, -12],
      [13, -6],
      [19, 2],
      [16, 9],
      [4, 11],
      [-8, 9],
    ]),
    limb(
      'body',
      [
        [-5, -6],
        [-19, -22],
        [-38, -33],
      ],
      [6, 12, 3]
    ),
  ],
});

const cat = createRunner({
  size: 0.84,
  pace: 1.9,
  torso: [
    [-42, -48],
    [-34, -56],
    [-8, -52],
    [18, -56],
    [32, -50],
    [32, -36],
    [18, -30],
    [-8, -34],
    [-30, -32],
    [-42, -38],
  ],
  front: { x: 24, y: -42, long: 42, wide: 6, swing: 0.85 },
  hind: { x: -32, y: -44, long: 46, wide: 6, swing: 0.8 },
  neck: [[24, -46], [40, -60], 24, 18],
  head: { at: [45, -64], angle: 0.05, scale: 1.08 },
  back: phase => [
    limb(
      'body',
      [
        [-38, -48],
        [-56, -56],
        [-68, -74 + 3 * wag(phase)],
        [-66, -94 + 4 * wag(phase, 0.15)],
        [-54, -104 + 4 * wag(phase, 0.25)],
      ],
      [8, 6.5, 6, 6, 4]
    ),
  ],
  skull: CAT_SKULL,
});

const fox = createRunner({
  size: 0.88,
  pace: 1.8,
  torso: [
    [-40, -46],
    [-32, -54],
    [-6, -52],
    [20, -56],
    [36, -48],
    [36, -34],
    [22, -27],
    [-6, -33],
    [-28, -31],
    [-40, -36],
  ],
  front: { x: 26, y: -40, long: 40, wide: 5, swing: 0.95 },
  hind: { x: -30, y: -42, long: 44, wide: 5.4, swing: 0.9 },
  neck: [[26, -44], [40, -54], 28, 20],
  head: { at: [46, -57], angle: 0.12, scale: 0.98 },
  back: phase => {
    const up = 6 * wag(phase, 0.1);
    return [
      layer('body', [
        [-34, -48],
        [-50, -56],
        [-70, -60 - up],
        [-88, -50 - up, 1],
        [-76, -36 - up],
        [-54, -34],
        [-36, -40],
      ]),
      layer('light', [
        [-72, -60 - up],
        [-91, -50 - up, 1],
        [-75, -36 - up],
        [-79, -46 - up, 1],
        [-71, -50 - up, 1],
      ]),
    ];
  },
  skull: dogSkull(2),
});

const wolf = createRunner({
  size: 1.02,
  pace: 1.6,
  torso: [
    [-44, -58],
    [-34, -66],
    [-6, -64],
    [22, -72],
    [40, -60],
    [40, -42],
    [24, -32],
    [-4, -40],
    [-30, -40],
    [-44, -46],
  ],
  front: { x: 28, y: -50, long: 52, wide: 6.4, swing: 0.8 },
  hind: { x: -34, y: -54, long: 57, wide: 6.6, swing: 0.75 },
  neck: [[26, -56], [46, -72], 42, 28],
  head: { at: [52, -76], angle: 0.08, scale: 1.08 },
  back: phase => [
    layer('body', [
      [-38, -60],
      [-54, -60],
      [-74, -48 - 5 * wag(phase, 0.1)],
      [-90, -30 - 9 * wag(phase, 0.2), 1],
      [-68, -34 - 5 * wag(phase, 0.1)],
      [-50, -44],
      [-38, -48],
    ]),
  ],
  marks: () => [
    layer(
      'light',
      // Rough hair on the shoulders tells a wolf from a fox.
      [
        [34, -80],
        [22, -88, 1],
        [20, -76],
        [8, -82, 1],
        [8, -68],
        [-6, -72, 1],
        [2, -62],
        [22, -66],
        [36, -72],
      ]
    ),
  ],
  skull: dogSkull(8),
});

const panda = createRunner({
  size: 0.98,
  pace: 1.35,
  hop: 3,
  legTone: 'dark',
  torso: [
    [-46, -46],
    [-42, -66],
    [-20, -76],
    [10, -72],
    [30, -66],
    [36, -46],
    [26, -26],
    [0, -22],
    [-28, -22],
    [-44, -32],
  ],
  front: { x: 22, y: -36, long: 37, wide: 12, swing: 0.55 },
  hind: { x: -30, y: -36, long: 38, wide: 12, swing: 0.5 },
  neck: [[22, -52], [40, -60], 42, 34],
  head: { at: [48, -62], angle: 0.08, scale: 1.18 },
  marks: () => [
    layer('dark', [
      [10, -73],
      [26, -70],
      [36, -50],
      [32, -28],
      [16, -22],
      [12, -44],
    ]),
  ],
  skull: [
    layer(
      'dark',
      [
        [-14, -12],
        [-16, -23],
        [-7, -26],
        [0, -19],
        [-3, -11],
      ],
      [
        [5, -13],
        [5, -23],
        [13, -23],
        [16, -14],
      ]
    ),
    layer('light', [
      [-17, 0],
      [-13, -13],
      [2, -18],
      [16, -11],
      [25, 1],
      [23, 9],
      [8, 15],
      [-10, 13],
    ]),
    layer('dark', [
      [5, -3],
      [9, -9],
      [15, -7],
      [14, -1],
      [8, 3],
    ]),
  ],
});

const TIGER_STRIPES: readonly (readonly [
  x: number,
  top: number,
  low: number,
])[] = [
  [-36, -64, -42],
  [-25, -66, -46],
  [-13, -64, -44],
  [-1, -64, -46],
  [11, -67, -44],
  [23, -68, -46],
];

const tiger = createRunner({
  size: 1.06,
  pace: 1.5,
  torso: [
    [-46, -56],
    [-36, -65],
    [-6, -62],
    [22, -69],
    [38, -60],
    [38, -42],
    [22, -33],
    [-6, -37],
    [-32, -36],
    [-46, -44],
  ],
  front: { x: 26, y: -48, long: 48, wide: 9, swing: 0.8 },
  hind: { x: -36, y: -50, long: 52, wide: 9, swing: 0.75 },
  neck: [[24, -54], [42, -66], 36, 28],
  head: { at: [50, -68], angle: 0.08, scale: 1.06 },
  back: phase => [
    limb(
      'body',
      [
        [-42, -56],
        [-60, -56],
        [-74, -66 + 4 * wag(phase)],
        [-82, -82 + 5 * wag(phase, 0.15)],
        [-74, -96 + 5 * wag(phase, 0.25)],
      ],
      [9, 7.5, 7, 7, 5]
    ),
    ...[0.2, 0.55].map(t =>
      limb(
        'dark',
        [
          [lerp(-60, -84, t), lerp(-52, -68, t) + 4 * wag(phase, 0.1)],
          [lerp(-64, -76, t), lerp(-66, -78, t) + 4 * wag(phase, 0.1)],
        ],
        [3.4, 3.4]
      )
    ),
  ],
  marks: () =>
    TIGER_STRIPES.map(([x, top, low]) =>
      limb(
        'dark',
        [
          [x, top - 1],
          [x - 3, (top + low) / 2],
          [x + 2, low],
        ],
        [5.4, 4, 0.6]
      )
    ),
  skull: [
    layer('body', BIG_CAT_FACE, BIG_CAT_EAR),
    limb(
      'dark',
      [
        [-4, -15],
        [-1, -8],
      ],
      [4, 1]
    ),
    limb(
      'dark',
      [
        [4, -16],
        [6, -9],
      ],
      [4, 1]
    ),
    limb(
      'dark',
      [
        [-10, 11],
        [-6, 4],
        [2, 2],
      ],
      [4, 3.4, 0.8]
    ),
  ],
});

const lion = createRunner({
  size: 1.1,
  pace: 1.5,
  torso: [
    [-46, -56],
    [-36, -64],
    [-6, -61],
    [22, -68],
    [38, -60],
    [38, -40],
    [22, -32],
    [-6, -38],
    [-32, -37],
    [-46, -44],
  ],
  front: { x: 26, y: -48, long: 48, wide: 8.4, swing: 0.8 },
  hind: { x: -36, y: -50, long: 52, wide: 8.4, swing: 0.75 },
  neck: [[24, -54], [40, -66], 38, 32],
  head: { at: [52, -71], angle: 0.06, scale: 1 },
  back: phase => {
    const tipY = -40 + 6 * wag(phase, 0.2);
    return [
      limb(
        'body',
        [
          [-42, -56],
          [-60, -52],
          [-72, -50 + 3 * wag(phase)],
          [-81, tipY],
        ],
        [8, 5.4, 4.4, 4]
      ),
      layer('dark', [
        [-78, tipY - 5],
        [-86, tipY - 7],
        [-97, tipY + 4, 1],
        [-86, tipY + 7],
        [-78, tipY + 4],
      ]),
    ];
  },
  skull: [
    layer('dark', maneOutline(37, 13)),
    layer('light', maneOutline(26, 11)),
    layer('body', BIG_CAT_FACE, BIG_CAT_EAR),
  ],
});

/** Locks of hair from the brow over the neck to the chest. */
function maneOutline(size: number, locks: number): Point[] {
  const points: Point[] = [];
  for (let i = 0; i < locks; i++) {
    const angle = -1.15 - (i / (locks - 1)) * 3.7;
    const long =
      size * (1.12 + 0.12 * (i % 2)) * (Math.sin(angle) > 0 ? 1.12 : 1);
    points.push(
      [Math.cos(angle) * size - 5, Math.sin(angle) * size + 3],
      [Math.cos(angle - 0.2) * long - 5, Math.sin(angle - 0.2) * long + 5, 1]
    );
  }
  // The face side is hollow, so that no hair hides the muzzle.
  points.push([-2, size * 0.5], [-2, -size * 0.4]);
  return points;
}

const ANTLER: readonly (readonly [readonly Point[], readonly number[]])[] = [
  [
    [
      [0, -10],
      [-9, -24],
      [-17, -40],
      [-16, -56],
      [-6, -70],
    ],
    [6, 5, 4.6, 4, 1.4],
  ],
  [
    [
      [-4, -17],
      [8, -24],
      [15, -36],
    ],
    [4.4, 3.6, 1.2],
  ],
  [
    [
      [-12, -31],
      [1, -39],
      [8, -52],
    ],
    [4.4, 3.6, 1.2],
  ],
  [
    [
      [-17, -44],
      [-28, -54],
      [-30, -67],
    ],
    [4, 3.4, 1.2],
  ],
];

const stag = createRunner({
  size: 1.08,
  pace: 1.55,
  hop: 9,
  torso: [
    [-42, -68],
    [-32, -76],
    [-6, -71],
    [20, -76],
    [34, -66],
    [34, -50],
    [18, -43],
    [-6, -48],
    [-30, -48],
    [-42, -56],
  ],
  front: { x: 24, y: -58, long: 60, wide: 5, swing: 0.85 },
  hind: { x: -32, y: -60, long: 64, wide: 5.2, swing: 0.8 },
  neck: [[22, -62], [44, -92], 32, 15],
  head: { at: [46, -95], angle: -0.06, scale: 0.92 },
  back: () => [
    layer('light', [
      [-40, -70],
      [-50, -76],
      [-55, -66, 1],
      [-46, -58],
      [-39, -60],
    ]),
  ],
  skull: [
    {
      tone: 'dark',
      shape: ctx =>
        inSpace(ctx, [6, 0], 0.26, 0.94, () => {
          for (const [joints, widths] of ANTLER) addLimb(ctx, joints, widths);
        }),
    },
    layer(
      'body',
      [
        [-11, -5],
        [-2, -13],
        [10, -11],
        [30, 1],
        [34, 6],
        [30, 10],
        [12, 10],
        [-6, 9],
      ],
      [
        [-4, -6],
        [-14, -14],
        [-26, -13, 1],
        [-18, -5],
        [-8, -1],
      ]
    ),
    {
      tone: 'light',
      shape: ctx => {
        for (const [joints, widths] of ANTLER) addLimb(ctx, joints, widths);
      },
    },
  ],
});

const unicorn = createRunner({
  size: 1.1,
  pace: 1.5,
  hop: 8,
  torso: [
    [-46, -64],
    [-36, -75],
    [-8, -70],
    [20, -76],
    [36, -66],
    [36, -48],
    [20, -40],
    [-6, -44],
    [-32, -44],
    [-46, -52],
  ],
  front: { x: 24, y: -56, long: 58, wide: 6.2, swing: 0.9 },
  hind: { x: -36, y: -58, long: 62, wide: 6.6, swing: 0.8 },
  neck: [[22, -58], [46, -88], 40, 21],
  head: { at: [50, -92], angle: 0.1, scale: 0.94 },
  back: phase =>
    [0, 1, 2].map(i =>
      limb(
        i === 1 ? 'light' : 'dark',
        [
          [-42, -66],
          [-56, -72 + i * 5],
          [-72, -62 + i * 8 + 5 * wag(phase, 0.15 + i * 0.05)],
          [-90, -62 + i * 13 + 8 * wag(phase, 0.3 + i * 0.05)],
        ],
        [8, 10, 8, 1]
      )
    ),
  marks: phase =>
    [0, 1, 2, 3].map(i => {
      const x = lerp(42, 18, i / 3);
      const y = lerp(-104, -76, i / 3);
      const flow = 5 * wag(phase, i * 0.1);
      return limb(
        i % 2 === 0 ? 'light' : 'dark',
        [
          [x + 4, y + 2],
          [x - 11, y - 5 + flow * 0.4],
          [x - 30, y + 3 + flow],
        ],
        [12, 11, 1]
      );
    }),
  skull: [
    layer('light', [
      [4, -11, 1],
      [30, -47, 1],
      [13, -8, 1],
    ]),
    layer('body', HORSE_FACE, [
      [-8, -8],
      [-9, -24, 1],
      [1, -11],
    ]),
  ],
});

interface Spirit {
  runner: Runner;
  /** Along the row, 0 to 1. */
  x: number;
  row: 0 | 1;
  /** The crowd that it joins at. */
  after: number;
}

// The big ones run behind, so that all nine are in view at the same time.
const SPIRITS: readonly Spirit[] = [
  { runner: tiger, x: 0.105, row: 0, after: 0.5 },
  { runner: lion, x: 0.35, row: 0, after: 0.6 },
  { runner: stag, x: 0.595, row: 0, after: 0.72 },
  { runner: unicorn, x: 0.835, row: 0, after: 0.8 },
  { runner: rabbit, x: 0.92, row: 1, after: -1 },
  { runner: cat, x: 0.765, row: 1, after: -1 },
  { runner: fox, x: 0.57, row: 1, after: -1 },
  { runner: wolf, x: 0.342, row: 1, after: 0.4 },
  { runner: panda, x: 0.1, row: 1, after: 0.3 },
];

const TONES: Record<Tone, readonly [top: string, foot: string]> = {
  body: ['#f7b548', '#c86a1c'],
  dark: ['#a8541c', '#7c3414'],
  light: ['#ffe2a0', '#eeb050'],
};

function paintSpirit(runner: Runner, phase: number): Sprite {
  const { left, top, width, height } = BOX;
  return paintPicture(width, height, 1.5, -left, -top, ctx => {
    const layers = runner.layers(phase);
    // The light of the phoenix is on their backs.
    ctx.fillStyle = '#fff0c2';
    ctx.save();
    ctx.translate(-0.7, -2);
    ctx.beginPath();
    for (const { shape } of layers) shape(ctx);
    ctx.fill();
    ctx.restore();
    for (const { tone, shape } of layers) {
      const [high, low] = TONES[tone];
      const gold = ctx.createLinearGradient(0, -100, 0, 0);
      gold.addColorStop(0, high);
      gold.addColorStop(1, low);
      ctx.fillStyle = gold;
      ctx.beginPath();
      shape(ctx);
      ctx.fill();
    }
    // The outline in soft steps gives the glow. A filter is too slow.
    ctx.globalCompositeOperation = 'destination-over';
    ctx.fillStyle = '#ffcf70';
    for (const [reach, strength] of [
      [1.4, 0.3],
      [3.6, 0.075],
      [7, 0.035],
    ] as const) {
      ctx.globalAlpha = strength;
      for (let i = 0; i < 8; i++) {
        ctx.save();
        ctx.translate(
          Math.cos((i / 8) * TAU) * reach,
          Math.sin((i / 8) * TAU) * reach
        );
        ctx.beginPath();
        for (const { shape } of layers) shape(ctx);
        ctx.fill();
        ctx.restore();
      }
    }
  });
}

const RIBBON = { width: 640, height: 96, middle: 28, swell: 9 } as const;
/** The length of the picture, in widths of the canvas. */
const RIBBON_REACH = 1.15;
const ribbonUnit = (minSide: number): number => (minSide / 390) * 0.62;

/** One wave of light with star dust in it. The two ends join. */
function paintRibbon(edge: string): Sprite {
  const { width, height, middle, swell } = RIBBON;
  return paintPicture(width, height, 1.5, 0, 0, ctx => {
    const light = ctx.createLinearGradient(0, 0, 0, 56);
    light.addColorStop(0, withAlpha('#ffb04a', 0));
    light.addColorStop(0.1, withAlpha('#ffb850', 0.5));
    light.addColorStop(0.3, withAlpha('#f0641e', 0.26));
    light.addColorStop(1, withAlpha('#c02a1c', 0));
    const waveAt = (x: number) => middle + swell * Math.sin((x / width) * TAU);
    for (let x = 0; x < width; x++) {
      ctx.save();
      ctx.translate(x, waveAt(x) - 5);
      ctx.fillStyle = light;
      ctx.fillRect(0, 0, 1, 56);
      ctx.fillStyle = edge;
      ctx.globalAlpha = 0.6 + 0.25 * Math.sin((x / width) * TAU * 3);
      ctx.fillRect(0, 4, 1, 1.8);
      ctx.restore();
    }
    for (let i = 0; i < 190; i++) {
      const x = random(4, width - 8);
      const size = random(0.5, 1.4);
      ctx.globalAlpha = random(0.25, 0.9);
      ctx.fillStyle = i % 3 === 0 ? edge : '#ffb95c';
      const drop = random(0, 1) ** 2 * 44;
      ctx.fillRect(x, waveAt(x) + drop, size * 1.6, size);
    }
  });
}

// --------------------------------------------------------------- The scene

const CLOUDS = [
  { paint: 0, x: 0.1, y: 0.08, size: 1.25, alpha: 0.6 },
  { paint: 1, x: 0.95, y: 0.24, size: 1.05, alpha: 0.5 },
  { paint: 0, x: 0.98, y: 0.7, size: 1.1, alpha: 0.5 },
  { paint: 1, x: 0.02, y: 0.66, size: 1.1, alpha: 0.5 },
] as const;

const FEATHERS = [
  { x: 0.76, y: 0.12, size: 1.05, turn: -0.75, after: -1 },
  { x: 0.14, y: 0.42, size: 0.95, turn: -1.9, after: 0.2 },
  { x: 0.9, y: 0.56, size: 0.85, turn: -1.1, after: 0.55 },
] as const;

const MAX_SPARKS = 26;
const MAX_EMBERS = 70;
/** The largest turn of the rays, in radians. */
const RAY_TURN = 0.09;
/** Three fans add up in one picture, so each one must be weaker. */
const RAY_STRENGTH = 2 / 3;

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  left: number;
  life: number;
  size: number;
  turn: number;
  feather: boolean;
}

/** The last stage: the phoenix, and all the animals of the way behind it. */
export const createInfinityPhoenix: SceneFactory = palette => {
  const clouds = [
    createFireCloud(['#8a1420', '#d8401c', '#ff9a3c']),
    createFireCloud(['#5c1450', '#a81c48', '#ff7a2c']),
  ];
  const featherCloud = createFeatherNebula('#d8481f', '#ffb85a');
  const shade = createGlow('#12000a', 256);
  const fireGlow = createGlow('#ff6a20');
  const goldGlow = createGlow('#ffb347');
  const ember = createGlow('#ff9a3c', 32);
  const gold = createTwinkle('#ffc860');
  const primary = paintFeather(PRIMARY);
  const secondary = paintFeather(SECONDARY);
  const covert = paintFeather(COVERT);
  const arm = paintArm();
  const plume = paintPlume();
  const body = paintBody();
  const head = paintHead();
  const crest = paintCrest();
  /** Pictures of the strides, painted a few in each frame. */
  const strides: Sprite[][] = SPIRITS.map(() => []);

  const rays = fill(9, index => ({
    angle: -Math.PI / 2 + (index - 4) * 0.34 + random(-0.08, 0.08),
    spread: random(0.035, 0.085),
  }));
  /** A thin ray in each wide one makes their sides softer. */
  const rayCores = rays.map(({ angle, spread }) => ({
    angle,
    spread: spread * 0.66,
  }));
  const rayHearts = rays.map(({ angle, spread }) => ({
    angle,
    spread: spread * 0.33,
  }));
  const rayPicture = new RayPicture();
  const rayLight = cacheGradient((ctx, width, height) => {
    const reach = Math.hypot(width, height);
    const light = ctx.createRadialGradient(
      width / 2,
      height * 1.1,
      0,
      width / 2,
      height * 1.1,
      reach
    );
    light.addColorStop(0, withAlpha('#ff9a3a', 0.4));
    light.addColorStop(0.45, withAlpha('#e2481c', 0.26));
    light.addColorStop(1, withAlpha('#a01a20', 0));
    return light;
  });
  const ribbon = paintRibbon(palette.accent);

  const stars = fill(70, () => ({
    x: Math.random(),
    y: Math.random() ** 1.3,
    size: random(0.7, 1.8),
  }));
  const embers = fill(MAX_EMBERS, () => ({
    x: Math.random(),
    y: Math.random(),
    size: random(0.8, 2.4),
    pace: random(0.03, 0.09),
    sway: random(0, TAU),
  }));
  const dust = fill(18, index => ({
    of: index % SPIRITS.length,
    at: Math.random(),
    lift: random(0.05, 0.75),
    size: random(0.5, 1.2),
  }));
  const sparks = fill<Spark>(MAX_SPARKS, () => ({
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    left: 0,
    life: 1,
    size: 1,
    turn: 0,
    feather: false,
  }));

  const flight: Flight = { x: 0, y: 0, scale: 1, open: 1 };
  const before: Flight = { x: 0, y: 0, scale: 1, open: 1 };
  const spine = fill(PLUME_PARTS + 1, () => ({ x: 0, y: 0 }));
  let age = 0;
  let lastTime = -1;
  let nextSpark = 0;
  /** -1 to 1: the way it flies. The head turns to this side. */
  let drift = 0;
  let facing = 1;

  const unitFor = ({ width, height }: SceneFrame): number =>
    (Math.min(width, height * 0.74) * 0.95) / WING_SPAN;

  // --------------------------------------------------------------- The sky

  function drawSky(ctx: Ctx, frame: SceneFrame): void {
    const { width, height, minSide, time, alpha, crowd, energy } = frame;
    const span = Math.max(minSide, height * 0.6);
    ctx.fillStyle = '#ffd9a8';
    for (let group = 0; group < 2; group++) {
      setAlpha(ctx, (0.35 + 0.2 * Math.sin(time + group * 2.5)) * alpha);
      for (let i = group; i < stars.length; i += 2) {
        const star = stars[i];
        if (star) {
          ctx.fillRect(star.x * width, star.y * height, star.size, star.size);
        }
      }
    }

    ctx.globalCompositeOperation = 'lighter';
    const shine = 0.14 + 0.03 * Math.sin(time * 0.4) + 0.06 * energy;
    setAlpha(ctx, (shine / RAY_STRENGTH) * alpha);
    const turn = RAY_TURN * Math.sin(time * 0.09);
    rayPicture.draw(ctx, width / 2, height * 1.1, turn);

    CLOUDS.forEach(({ paint, x, y, size, alpha: glow }, index) => {
      ctx.save();
      ctx.translate(
        (x + 0.03 * Math.sin(time * 0.13 + index)) * width,
        (y + 0.02 * Math.cos(time * 0.17 + index)) * height
      );
      ctx.rotate(time * 0.014 * (index % 2 === 0 ? 1 : -1) + index * 1.7);
      setAlpha(ctx, glow * (0.8 + 0.3 * crowd) * alpha);
      drawCentred(ctx, clouds[paint] as Sprite, 0, 0, size * span);
      ctx.restore();
    });

    FEATHERS.forEach(({ x, y, size, turn, after }, index) => {
      const shown = after < 0 ? 1 : smoothstep((crowd - after) / 0.25);
      if (shown <= 0) return;
      ctx.save();
      ctx.translate(
        x * width,
        (y + 0.015 * Math.sin(time * 0.2 + index)) * height
      );
      ctx.rotate(turn + 0.08 * Math.sin(time * 0.11 + index * 2));
      setAlpha(ctx, 0.36 * shown * alpha);
      drawCentred(ctx, featherCloud, 0, 0, size * span, size * span * 0.435);
      ctx.restore();
    });
  }

  function drawEmbers(ctx: Ctx, frame: SceneFrame): void {
    const { width, height, time, alpha, crowd } = frame;
    const count = Math.round(lerp(0.5, 1, crowd) * MAX_EMBERS);
    const tones = ['#ff7a2a', '#ffb04a', '#ffd990'];
    tones.forEach((tone, group) => {
      ctx.fillStyle = tone;
      setAlpha(ctx, (0.42 + 0.14 * Math.sin(time * 2 + group * 2)) * alpha);
      for (let i = group; i < count; i += tones.length) {
        const spot = embers[i];
        if (!spot) break;
        const up = fract(spot.y + time * spot.pace);
        const x =
          spot.x * width + Math.sin(time * 0.8 + spot.sway + up * 6) * 12;
        const size = spot.size * (1 - up * 0.6);
        ctx.fillRect(x, (1.02 - up * 1.06) * height, size, size * 1.5);
      }
    });
  }

  // ----------------------------------------------------------- The spirits

  /** How far the ribbon went, in lengths of its picture. */
  const ribbonWay = (time: number, row: number): number =>
    time * (0.11 + 0.04 * row) + row * 0.4;

  function ribbonY(frame: SceneFrame, x: number, row: number): number {
    const { width, height, minSide, time } = frame;
    const base = row === 0 ? 0.868 : 0.962;
    const along = x / (width * RIBBON_REACH) + ribbonWay(time, row);
    return (
      base * height + Math.sin(along * TAU) * ribbonUnit(minSide) * RIBBON.swell
    );
  }

  function drawRibbon(ctx: Ctx, frame: SceneFrame, row: number): void {
    const { width, height, minSide, time, alpha } = frame;
    // The upper way is only for the big animals, which come later.
    const used = row === 0 ? smoothstep((frame.crowd - 0.3) / 0.2) : 1;
    const late = smoothstep((age - 1.2) / 1.6) * used;
    const unit = ribbonUnit(minSide);
    const long = Math.round(width * RIBBON_REACH);
    const top = (row === 0 ? 0.868 : 0.962) * height - RIBBON.middle * unit;
    ctx.globalCompositeOperation = 'lighter';
    setAlpha(ctx, 0.85 * late * alpha);
    // Whole pixels, or a dark line shows where two pictures join.
    const start = -Math.round(fract(ribbonWay(time, row)) * long);
    for (let x = start; x < width; x += long) {
      ctx.drawImage(ribbon, x, top, long, RIBBON.height * unit);
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  function spiritX(frame: SceneFrame, index: number): number {
    const spirit = SPIRITS[index] as Spirit;
    const { width, time } = frame;
    const surge = 0.012 * Math.sin(time * 0.43 + index * 2.1);
    // They run in from the left, one after the other.
    const late = smoothstep((age - 0.8 - (1 - spirit.x) * 0.9) / 2.4);
    return (spirit.x + surge - (1 - late) * 1.1) * width;
  }

  const spiritShown = (index: number, crowd: number): number => {
    const { after } = SPIRITS[index] as Spirit;
    return after < 0 ? 1 : smoothstep((crowd - after) / 0.14);
  };

  function drawSpirits(ctx: Ctx, frame: SceneFrame, row: number): void {
    const { width, height, time, alpha, crowd } = frame;
    const unit = Math.min(width, height * 0.62) * 0.00172;
    drawRibbon(ctx, frame, row);
    SPIRITS.forEach((spirit, index) => {
      const pictures = strides[index];
      const shown = spiritShown(index, crowd);
      if (spirit.row !== row || shown <= 0 || !pictures) return;
      if (pictures.length < STRIDE_FRAMES) return;
      const { runner } = spirit;
      const stride = fract(time * runner.pace + index * 0.37);
      const picture = pictures[Math.floor(stride * STRIDE_FRAMES)];
      if (!picture) return;
      const x = spiritX(frame, index);
      const size = unit * runner.size;
      const hop = runner.hop * (0.5 - 0.5 * Math.cos(stride * TAU)) * size;
      setAlpha(ctx, solid(alpha) * 0.95 * shown);
      ctx.drawImage(
        picture,
        x + BOX.left * size,
        ribbonY(frame, x, row) + 3 * size - hop + BOX.top * size,
        BOX.width * size,
        BOX.height * size
      );
    });
    ctx.globalCompositeOperation = 'lighter';
    for (const { of, at, lift, size } of dust) {
      const spirit = SPIRITS[of] as Spirit;
      if (spirit.row !== row) continue;
      const way = fract(at + time * 0.55);
      const x = spiritX(frame, of) - (25 + way * 95) * unit;
      const y = ribbonY(frame, x, row) - lift * 70 * unit * (1 - way * 0.4);
      setAlpha(
        ctx,
        0.8 * Math.sin(Math.PI * way) * spiritShown(of, crowd) * alpha
      );
      drawCentred(ctx, gold, x, y, 26 * unit * size);
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  // ----------------------------------------------------------- The phoenix

  function drawFeather(
    ctx: Ctx,
    picture: Sprite,
    x: number,
    y: number,
    angle: number,
    long: number,
    wide: number
  ): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(long / 100, wide / 30);
    ctx.drawImage(
      picture,
      -FEATHER.left,
      -FEATHER.half,
      FEATHER.width,
      FEATHER.half * 2
    );
    ctx.restore();
  }

  function drawArm(
    ctx: Ctx,
    x: number,
    y: number,
    angle: number,
    long: number,
    size: number
  ): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(long / ARM.length, size);
    ctx.drawImage(arm, -14, ARM.top, ARM.width, ARM.height);
    ctx.restore();
  }

  /** The right wing. The caller mirrors the canvas for the left one. */
  function drawWing(ctx: Ctx, open: number, bank: number): void {
    const strength = 0.55 + 0.45 * smoothstep(0.5 + 0.5 * Math.sin(age * 0.37));
    const beatAt = (late: number): number =>
      Math.sin((age - late) * 2.3) * strength;
    // Angles go up from the horizon. A closed wing hangs along the body.
    const upper = -lerp(-1.2, 0.42 + 0.34 * beatAt(0) + bank, open);
    const lower = -lerp(-1.45, 0.62 + 0.3 * beatAt(0.16) + bank, open);
    const hand = -lerp(-1.5, 0.3 + 0.44 * beatAt(0.34) + bank, open);
    const shoulderX = 13;
    const shoulderY = -24;
    const elbowX = shoulderX + Math.cos(upper) * 44;
    const elbowY = shoulderY + Math.sin(upper) * 44;
    const wristX = elbowX + Math.cos(lower) * 50;
    const wristY = elbowY + Math.sin(lower) * 50;
    const endX = wristX + Math.cos(hand) * 26;
    const endY = wristY + Math.sin(hand) * 26;

    for (let i = 0; i < PRIMARIES; i++) {
      const t = i / (PRIMARIES - 1);
      const flutter = 0.03 * Math.sin(age * 5 + i * 0.9);
      const fan = lerp(0.03, 1.12, t) * lerp(0.25, 1, open);
      drawFeather(
        ctx,
        primary,
        lerp(endX, wristX, t),
        lerp(endY, wristY, t),
        lerp(hand, -0.3, 0.35 * t) + fan + flutter - 0.1 * beatAt(0.6) * open,
        [98, 112, 118, 118, 114, 108, 102, 97, 93][i] ?? 90,
        24
      );
    }
    for (let i = 0; i < SECONDARIES; i++) {
      const t = i / (SECONDARIES - 1);
      const onLower = t < 0.6;
      const part = onLower ? t / 0.6 : (t - 0.6) / 0.4;
      drawFeather(
        ctx,
        secondary,
        onLower ? lerp(wristX, elbowX, part) : lerp(elbowX, shoulderX, part),
        onLower ? lerp(wristY, elbowY, part) : lerp(elbowY, shoulderY, part),
        lerp(1.05, 1.62, t) + 0.025 * Math.sin(age * 4 + i) - 0.12 * bank,
        lerp(94, 62, t),
        26
      );
    }
    for (let i = 0; i < COVERTS; i++) {
      const t = i / (COVERTS - 1);
      const place = t * 3;
      const from = Math.min(Math.floor(place), 2);
      const part = place - from;
      const xs = [endX, wristX, elbowX, shoulderX];
      const ys = [endY, wristY, elbowY, shoulderY];
      drawFeather(
        ctx,
        covert,
        lerp(xs[from] ?? 0, xs[from + 1] ?? 0, part),
        lerp(ys[from] ?? 0, ys[from + 1] ?? 0, part),
        lerp(hand + 0.5, 1.5, Math.sqrt(t)),
        lerp(60, 44, t),
        21
      );
    }
    drawArm(ctx, wristX, wristY, hand, 32, 0.72);
    drawArm(ctx, elbowX, elbowY, lower, 54, 0.88);
    drawArm(ctx, shoulderX, shoulderY, upper, 50, 1);
  }

  function drawPlumes(ctx: Ctx, open: number, wind: number): void {
    const { length, half, scale } = PLUME;
    const slice = length / PLUME_PARTS;
    for (const { side, long, wide, phase } of PLUMES) {
      const spread = side * lerp(0.3, 1, open);
      const step = (290 * long) / PLUME_PARTS;
      let x = side * 7;
      let y = 58;
      for (let i = 0; i <= PLUME_PARTS; i++) {
        const spot = spine[i] as { x: number; y: number };
        spot.x = x;
        spot.y = y;
        const t = i / PLUME_PARTS;
        const wave = 0.5 * Math.sin(age * 1.5 - t * 4.4 + phase) * (0.15 + t);
        // Out to the side, and the end curls up: this keeps the middle free.
        const angle = spread * (0.42 + 1.5 * t * t) + wave * 0.8 - wind * t;
        x += Math.sin(angle) * step;
        y += Math.cos(angle) * step;
      }
      for (let i = 0; i < PLUME_PARTS; i++) {
        const from = spine[i] as { x: number; y: number };
        const to = spine[i + 1] as { x: number; y: number };
        ctx.save();
        ctx.translate(from.x, from.y);
        ctx.rotate(Math.atan2(to.y - from.y, to.x - from.x));
        ctx.drawImage(
          plume,
          (4 + i * slice) * scale,
          0,
          (slice + 4) * scale,
          half * 2 * scale,
          0,
          -half * wide,
          step * (1 + 4 / slice),
          half * 2 * wide
        );
        ctx.restore();
      }
    }
  }

  function drawPhoenix(ctx: Ctx, frame: SceneFrame): void {
    const { width, height, time, alpha, energy } = frame;
    const unit = unitFor(frame) * flight.scale;
    const x = (0.5 + flight.x) * width;
    // On a wide canvas the raised wings need more room above.
    const y = Math.max(flight.y * height, 178 * unit);
    if (y > height + 200 * unit) return;

    ctx.globalCompositeOperation = 'lighter';
    const breath = 1 + 0.06 * Math.sin(time * 1.3);
    setAlpha(ctx, (0.34 + 0.08 * energy) * alpha);
    drawCentred(
      ctx,
      fireGlow,
      x,
      y - 20 * unit,
      560 * unit * breath * lerp(0.5, 1, flight.open),
      380 * unit * breath
    );
    setAlpha(ctx, 0.3 * alpha);
    drawCentred(ctx, goldGlow, x, y, 190 * unit, 260 * unit);
    ctx.globalCompositeOperation = 'source-over';

    ctx.save();
    ctx.translate(x, y);
    ctx.scale(unit, unit);
    ctx.rotate(drift * 0.3);
    setAlpha(ctx, solid(alpha) * 0.92);
    drawPlumes(ctx, flight.open, drift * 0.9);
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.scale(side, 1);
      drawWing(ctx, flight.open, -0.1 * drift * side);
      ctx.restore();
    }
    ctx.drawImage(body, -BODY.x, -BODY.y, BODY.width, BODY.height);
    ctx.translate(0, -34);
    ctx.scale(facing, 1);
    ctx.rotate(0.06 * Math.sin(age * 1.1) + 0.04);
    ctx.save();
    ctx.translate(9, -88);
    ctx.rotate(0.1 * Math.sin(age * 2.1) - 0.06);
    ctx.drawImage(crest, -CREST.x, -CREST.y, CREST.width, CREST.height);
    ctx.restore();
    ctx.drawImage(head, -HEAD.x, -HEAD.y, HEAD.width, HEAD.height);
    ctx.restore();
  }

  function drawSparks(ctx: Ctx, frame: SceneFrame): void {
    const { alpha } = frame;
    const unit = unitFor(frame);
    for (const spark of sparks) {
      if (spark.left <= 0) continue;
      const part = clamp01(spark.left / spark.life);
      const glow = Math.sin(Math.PI * Math.sqrt(part));
      if (spark.feather) {
        ctx.globalCompositeOperation = 'source-over';
        setAlpha(ctx, 0.75 * glow * alpha);
        const angle = spark.turn + 0.7 * Math.sin(spark.left * 2.4);
        const long = 26 * unit * spark.size;
        drawFeather(ctx, covert, spark.x, spark.y, angle, long, long * 0.34);
      } else {
        ctx.globalCompositeOperation = 'lighter';
        setAlpha(ctx, 0.8 * glow * alpha);
        drawCentred(ctx, ember, spark.x, spark.y, 13 * unit * spark.size);
      }
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  function emitSpark(frame: SceneFrame): void {
    const spark = sparks.find(({ left }) => left <= 0);
    if (!spark) return;
    const unit = unitFor(frame) * flight.scale;
    const side = random(-1, 1);
    const reach = side * 170 * flight.open;
    spark.x = (0.5 + flight.x) * frame.width + reach * unit;
    spark.y =
      flight.y * frame.height + (random(-20, 70) - Math.abs(side) * 60) * unit;
    spark.vx = random(-14, 14) - drift * 20;
    spark.feather = Math.random() < 0.22;
    spark.vy = spark.feather ? random(14, 26) : random(4, 34);
    spark.life = random(1.4, 3.2);
    spark.left = spark.life;
    spark.size = random(0.6, 1.3);
    spark.turn = random(0, TAU);
  }

  function paintNextStride(): void {
    for (let i = 0; i < strides.length; i++) {
      const pictures = strides[i];
      const spirit = SPIRITS[i];
      if (!pictures || !spirit || pictures.length >= STRIDE_FRAMES) continue;
      pictures.push(
        paintSpirit(spirit.runner, pictures.length / STRIDE_FRAMES)
      );
      return;
    }
  }

  return {
    resize(width, height) {
      rayPicture.resize(width, height, RAY_TURN, ctx => {
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = rayLight(ctx, width, height);
        setAlpha(ctx, RAY_STRENGTH);
        const reach = Math.hypot(width, height) * 1.1;
        for (const fan of [rays, rayCores, rayHearts]) {
          fillRays(ctx, fan, width / 2, height * 1.1, reach, 0);
        }
      });
    },
    update(frame) {
      const { dt, time, reducedMotion } = frame;
      // The clock went on without this scene: a new visit, a new entrance.
      if (time - lastTime > dt + 0.5) {
        age = reducedMotion ? ENTRANCE_SECONDS + 3 : 0;
        for (const spark of sparks) spark.left = 0;
        facing = 1;
        drift = 0;
      }
      lastTime = time;
      age += dt;
      // Two for each frame: all are ready before the animals run in.
      paintNextStride();
      paintNextStride();

      flightAt(age, flight);
      flightAt(Math.max(age - 0.4, 0), before);
      const pace = clamp((flight.x - before.x) * 9, -1, 1);
      drift = lerp(drift, pace, 1 - Math.exp(-2.5 * dt));
      const side =
        drift < -0.08 ? -1 : drift > 0.08 ? 1 : Math.sign(facing) || 1;
      facing = lerp(facing, side, 1 - Math.exp(-5 * dt));

      nextSpark -= dt;
      if (nextSpark <= 0) {
        nextSpark = age < 4 ? 0.05 : 0.1;
        emitSpark(frame);
      }
      for (const spark of sparks) {
        if (spark.left <= 0) continue;
        spark.left -= dt;
        spark.x += spark.vx * dt;
        spark.y += spark.vy * dt;
      }
    },
    draw(ctx, frame) {
      const { width, height, minSide, alpha } = frame;
      drawSky(ctx, frame);
      ctx.globalCompositeOperation = 'source-over';
      // The middle and the way of the spirits stay dark.
      setAlpha(ctx, 0.62 * alpha);
      const wide = Math.max(width, minSide) * 1.35;
      drawCentred(ctx, shade, width / 2, height * 0.5, wide, height * 0.62);
      setAlpha(ctx, 0.6 * alpha);
      drawCentred(
        ctx,
        shade,
        width / 2,
        height * 0.9,
        wide * 1.4,
        height * 0.4
      );
      drawEmbers(ctx, frame);
      drawPhoenix(ctx, frame);
      drawSparks(ctx, frame);
      // The spirits stay clear when the bird is low.
      setAlpha(ctx, 0.75 * alpha);
      drawCentred(ctx, shade, width / 2, height, wide * 1.5, height * 0.42);
      drawSpirits(ctx, frame, 0);
      drawSpirits(ctx, frame, 1);
    },
  };
};
