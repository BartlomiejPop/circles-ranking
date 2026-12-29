import { pixelRatio } from '../../pixelRatio';
import {
  createGlow,
  createTwinkle,
  drawCentred,
  setAlpha,
  type Sprite,
} from '../canvas';
import { clamp, countForArea, fill, fract, lerp, random, TAU } from '../math';
import { withAlpha } from '../palette';
import { PoseTimer } from '../poseTimer';
import type { SceneFactory, SceneFrame } from '../types';
import { paintPicture } from './finaleShared';
import { addBlob, arrive, type Point, solid } from './lateShared';

type Ctx = CanvasRenderingContext2D;

// --------------------------------------------------------------- The whale

// A whale is 1000 units long. It looks to the right: the tail is at x = 0.
const LENGTH = 1000;
const SKIN = { top: -150, bottom: 150 } as const;
const FIN = { width: 390, height: 130, originX: 350, originY: 62 } as const;
const FLUKE = { width: 200, height: 440, originX: 170, originY: 220 } as const;
/** All poses stay inside this box. */
const BOX = { left: -230, top: -400, right: 1040, bottom: 400 } as const;
const FIN_ROOT = { x: 672, y: 66 } as const;
const BLOWHOLE = { x: 812, y: -104 } as const;

const BODY: readonly Point[] = [
  [-6, -17, 1],
  [90, -25],
  [200, -42],
  [292, -68],
  [322, -80],
  // The small hooked fin on the hump.
  [312, -112, 1],
  [352, -104],
  [392, -94],
  [500, -112],
  [630, -124],
  [740, -117],
  [796, -106],
  [818, -106],
  [842, -92],
  [910, -66],
  [968, -38],
  [992, -14],
  [990, 12],
  [958, 52],
  [890, 94],
  [790, 124],
  [680, 130],
  [560, 112],
  [430, 80],
  [300, 52],
  [160, 28],
  [-6, 15, 1],
];

function traceMouth(ctx: Ctx): void {
  ctx.moveTo(992, -10);
  ctx.bezierCurveTo(930, -12, 880, -14, 838, 6);
  ctx.bezierCurveTo(812, 18, 796, 34, 772, 38);
}

function paintInnerSky(ctx: Ctx, stars: number, box: readonly number[]): void {
  const [left = 0, top = 0, right = 1, bottom = 1] = box;
  for (let i = 0; i < stars; i++) {
    const size = random(1, 3.6) * (Math.random() < 0.1 ? 1.5 : 1);
    ctx.globalAlpha = random(0.2, 0.85);
    ctx.fillStyle = i % 4 === 0 ? '#e3d0ff' : '#c9f3ff';
    ctx.fillRect(random(left, right), random(top, bottom), size, size);
  }
  ctx.globalAlpha = 1;
}

function strokeRim(ctx: Ctx, points: readonly Point[], width: number): void {
  ctx.strokeStyle = '#6fdcff';
  for (const [size, alpha] of [
    [6, 0.07],
    [3.6, 0.1],
    [2, 0.16],
    [0.8, 0.5],
  ] as const) {
    ctx.lineWidth = width * size;
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    addBlob(ctx, points);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function paintSkin(): Sprite {
  const tall = SKIN.bottom - SKIN.top;
  return paintPicture(LENGTH + 20, tall, 1, 10, -SKIN.top, ctx => {
    const base = ctx.createLinearGradient(0, -125, 0, 130);
    base.addColorStop(0, '#17669a');
    base.addColorStop(0.3, '#0e4778');
    base.addColorStop(0.65, '#0a2c58');
    base.addColorStop(1, '#0d3a66');
    ctx.fillStyle = base;
    ctx.beginPath();
    addBlob(ctx, BODY);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-atop';

    const clouds = ['#7a5cff', '#1fa3d8', '#b06ae8', '#2fd0e0'].map(color =>
      createGlow(color, 64)
    );
    for (let i = 0; i < 46; i++) {
      const cloud = clouds[i % 4];
      ctx.globalAlpha = random(0.07, 0.2);
      const wide = random(90, 260);
      const x = random(40, 960);
      if (cloud) {
        drawCentred(ctx, cloud, x, random(-100, 60), wide, wide * 0.45);
      }
    }
    ctx.globalAlpha = 1;
    paintInnerSky(ctx, 330, [20, -120, 960, 90]);

    // The pale throat with its long grooves, from the chin to the belly.
    const throat: readonly Point[] = [
      [996, -10, 1],
      [930, -10],
      [880, -8],
      [838, 8],
      [806, 28],
      [772, 42],
      [690, 62],
      [580, 74],
      [440, 78, 1],
      [560, 130],
      [720, 150],
      [900, 120],
      [1000, 40],
    ];
    const pale = ctx.createLinearGradient(0, 0, 0, 130);
    pale.addColorStop(0, '#4f9fc4');
    pale.addColorStop(0.55, '#79bfd8');
    pale.addColorStop(1, '#3f86b0');
    ctx.fillStyle = pale;
    ctx.globalAlpha = 0.72;
    ctx.beginPath();
    addBlob(ctx, throat);
    ctx.fill();
    ctx.strokeStyle = '#0a2c58';
    ctx.lineCap = 'round';
    ctx.lineWidth = 3.4;
    ctx.globalAlpha = 0.75;
    ctx.beginPath();
    for (let i = 0; i < 9; i++) {
      const t = (i + 0.7) / 9;
      ctx.moveTo(lerp(978, 900, t), lerp(2, 88, t));
      ctx.bezierCurveTo(
        lerp(890, 830, t),
        lerp(24, 122, t),
        lerp(760, 700, t),
        lerp(62, 134, t),
        lerp(500, 560, t),
        lerp(82, 116, t)
      );
    }
    ctx.stroke();

    ctx.globalAlpha = 1;
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#051c3c';
    ctx.beginPath();
    traceMouth(ctx);
    ctx.stroke();
    ctx.save();
    ctx.translate(0, -5);
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = '#6fdcff';
    ctx.globalAlpha = 0.5;
    ctx.beginPath();
    traceMouth(ctx);
    ctx.stroke();
    ctx.restore();

    // The knobs on the nose, which only this whale has.
    ctx.fillStyle = '#8fe0f8';
    for (let i = 0; i < 11; i++) {
      const t = i / 10;
      ctx.globalAlpha = 0.5;
      ctx.beginPath();
      ctx.ellipse(
        lerp(862, 974, t),
        lerp(-66, -28, t) + (i % 2) * 13,
        4.6,
        3.2,
        0.4,
        0,
        TAU
      );
      ctx.fill();
    }

    // A calm eye that is half closed and looks down.
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#04122a';
    ctx.beginPath();
    ctx.moveTo(758, 14);
    ctx.quadraticCurveTo(772, 3, 788, 13);
    ctx.quadraticCurveTo(773, 26, 758, 14);
    ctx.fill();
    ctx.fillStyle = '#d8f6ff';
    ctx.fillRect(774, 10, 4.5, 4.5);
    ctx.strokeStyle = '#6fdcff';
    ctx.globalAlpha = 0.6;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(750, 11);
    ctx.quadraticCurveTo(772, -7, 794, 9);
    ctx.moveTo(760, 27);
    ctx.quadraticCurveTo(774, 33, 788, 25);
    ctx.stroke();

    ctx.globalAlpha = 1;
    strokeRim(ctx, BODY, 7);
  });
}

function paintFin(far: boolean): Sprite {
  const { width, height, originX, originY } = FIN;
  // The front edge has knobs.
  const outline: readonly Point[] = [
    [26, -40],
    [-60, -47],
    [-170, -42],
    [-270, -20],
    [-338, 16],
    [-324, 30],
    [-290, 24],
    [-262, 37],
    [-226, 33],
    [-196, 47],
    [-158, 42],
    [-126, 55],
    [-86, 50],
    [-50, 60],
    [20, 48],
  ];
  return paintPicture(width, height, 1, originX, originY, ctx => {
    const base = ctx.createLinearGradient(-340, 0, 30, 0);
    base.addColorStop(0, far ? '#0f3f6c' : '#7cc4dc');
    base.addColorStop(0.45, far ? '#0b2f58' : '#2f7fac');
    base.addColorStop(1, far ? '#08254a' : '#0c3764');
    ctx.fillStyle = base;
    ctx.beginPath();
    addBlob(ctx, outline);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-atop';
    paintInnerSky(ctx, far ? 20 : 60, [-330, -40, 20, 50]);
    ctx.globalAlpha = far ? 0.5 : 1;
    if (!far) strokeRim(ctx, outline, 5);
    // The root melts into the body.
    ctx.globalCompositeOperation = 'destination-out';
    const melt = ctx.createLinearGradient(-50, 0, 24, 0);
    melt.addColorStop(0, withAlpha('#000000', 0));
    melt.addColorStop(1, withAlpha('#000000', 1));
    ctx.globalAlpha = 1;
    ctx.fillStyle = melt;
    ctx.fillRect(-50, -70, 100, 150);
  });
}

function paintFluke(): Sprite {
  const { width, height, originX, originY } = FLUKE;
  const lobe: readonly Point[] = [
    [24, 15],
    [-8, 28],
    [-48, 92],
    [-98, 164],
    [-152, 206, 1],
    [-142, 140],
    [-118, 74],
    [-112, 26],
    [-88, 0, 1],
  ];
  const outline: readonly Point[] = [
    ...lobe,
    ...lobe
      .slice(0, -1)
      .reverse()
      .map(([x, y, sharp]): Point => (sharp ? [x, -y, 1] : [x, -y])),
  ];
  return paintPicture(width, height, 1, originX, originY, ctx => {
    const base = ctx.createLinearGradient(-150, 0, 20, 0);
    base.addColorStop(0, '#3a90bc');
    base.addColorStop(0.5, '#125286');
    base.addColorStop(1, '#0e4070');
    ctx.fillStyle = base;
    ctx.beginPath();
    addBlob(ctx, outline);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-atop';
    paintInnerSky(ctx, 60, [-150, -200, 10, 200]);
    strokeRim(ctx, outline, 5);
  });
}

interface Kit {
  /** Pixels for each unit of the whale. */
  scale: number;
  skin: Sprite;
  fin: Sprite;
  farFin: Sprite;
  fluke: Sprite;
}

/** Half the size. A large picture on a small whale gives a rough edge. */
function halve(kit: Kit): Kit {
  const half = (sprite: Sprite): Sprite =>
    paintPicture(sprite.width, sprite.height, 0.5, 0, 0, ctx =>
      ctx.drawImage(sprite, 0, 0)
    );
  return {
    scale: kit.scale / 2,
    skin: half(kit.skin),
    fin: half(kit.fin),
    farFin: half(kit.farFin),
    fluke: half(kit.fluke),
  };
}

/** How far the spine is from a straight line. The wave runs to the tail. */
function bend(x: number, beat: number): number {
  const u = 1 - x / LENGTH;
  const back = Math.max(u, 0);
  return (
    -165 * back ** 2.3 +
    62 * back ** 1.7 * Math.sin(beat - 1.9 * u) -
    9 * Math.sin(beat + 0.4) * (1 - back)
  );
}

/** A whale on its own canvas, so that its parts fade as one thing. */
class Whale {
  private readonly canvas = document.createElement('canvas');
  private readonly ctx = this.canvas.getContext('2d');
  private readonly timer = new PoseTimer();
  private detail = 1;
  private kit: Kit;

  /** @param kits the largest pictures first. */
  constructor(
    private readonly kits: readonly [Kit, ...Kit[]],
    private readonly slices: number,
    /** A calf is thicker for its length. */
    private readonly girth = 1
  ) {
    this.kit = kits[0];
  }

  /** @param unit CSS pixels for each unit of the whale. */
  resize(unit: number): void {
    const ratio = pixelRatio();
    this.timer.reset();
    this.detail = clamp(unit * ratio, 0.05, 1);
    for (const kit of this.kits) {
      if (kit.scale >= this.detail * 0.85) this.kit = kit;
    }
    this.canvas.width = Math.ceil((BOX.right - BOX.left) * this.detail);
    this.canvas.height = Math.ceil((BOX.bottom - BOX.top) * this.detail);
  }

  pose(beat: number): void {
    const { ctx, canvas, detail, kit, slices, girth } = this;
    if (!ctx || !this.timer.isDue()) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.scale(detail, detail);
    ctx.translate(-BOX.left, -BOX.top);
    const stroke = Math.sin(beat * 0.5 + 0.8);
    this.drawFin(kit.farFin, 74, 0.95 + 0.2 * stroke, 0.72, beat);

    const slope = (bend(30, beat) - bend(0, beat)) / 30;
    ctx.save();
    ctx.translate(4, bend(0, beat));
    ctx.rotate(Math.atan(slope) + 0.16 - 0.24 * Math.cos(beat - 2.3));
    // Seen from the side and a little from above, so one half is shorter.
    const open = 0.5 + 0.16 * Math.sin(beat - 2.6);
    ctx.transform(1, 0, 0.34, open, 0, 0);
    const { width, height, originX, originY } = FLUKE;
    ctx.drawImage(kit.fluke, -originX, -originY, width, height);
    ctx.restore();

    const step = (LENGTH + 10) / slices;
    const tall = SKIN.bottom - SKIN.top;
    for (let i = 0; i < slices; i++) {
      const x = -10 + i * step;
      const y = bend(x, beat);
      const wide = Math.min(step + 1.5, LENGTH + 10 - x);
      ctx.save();
      // A slanted slice joins the next one without a step.
      ctx.transform(1, (bend(x + step, beat) - y) / step, 0, girth, x, y);
      ctx.drawImage(
        kit.skin,
        (x + 10) * kit.scale,
        0,
        wide * kit.scale,
        tall * kit.scale,
        0,
        SKIN.top,
        wide,
        tall
      );
      ctx.restore();
    }
    this.drawFin(kit.fin, 0, 0.62 + 0.3 * stroke, 1, beat);
    ctx.restore();
  }

  private drawFin(
    sprite: Sprite,
    ahead: number,
    angle: number,
    size: number,
    beat: number
  ): void {
    const { ctx } = this;
    if (!ctx) return;
    const x = FIN_ROOT.x + ahead;
    ctx.save();
    ctx.translate(x, FIN_ROOT.y * this.girth + bend(x, beat));
    ctx.rotate(-angle);
    ctx.scale(size, size);
    const { width, height, originX, originY } = FIN;
    ctx.drawImage(sprite, -originX, -originY, width, height);
    ctx.restore();
  }

  /** The middle of the body goes to `x`, `y`. */
  draw(ctx: Ctx, x: number, y: number, unit: number, tilt: number): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt);
    ctx.scale(unit, unit);
    ctx.drawImage(
      this.canvas,
      BOX.left - LENGTH / 2,
      BOX.top,
      BOX.right - BOX.left,
      BOX.bottom - BOX.top
    );
    ctx.restore();
  }
}

// ----------------------------------------------------------------- The sea

function createCloud(color: string, edge: string): Sprite {
  const size = 300;
  return paintPicture(size, size, 1, size / 2, size / 2, ctx => {
    const main = createGlow(color, 64);
    const rim = createGlow(edge, 64);
    ctx.globalCompositeOperation = 'lighter';
    for (let strand = 0; strand < 8; strand++) {
      let x = random(-70, 70);
      let y = random(-70, 70);
      let angle = random(0, TAU);
      for (let i = 0; i < 15; i++) {
        angle += random(-0.5, 0.5);
        x += Math.cos(angle) * 13;
        y += Math.sin(angle) * 9;
        if (Math.hypot(x, y) > 85) angle = Math.atan2(-y, -x);
        ctx.globalAlpha = 0.09;
        const wide = random(45, 120);
        drawCentred(ctx, i % 3 === 0 ? rim : main, x, y, wide, wide * 0.7);
      }
    }
  });
}

const WAVE = { width: 640, height: 260 } as const;

/** One long wave of gas. Its left and right ends join. */
function createWave(foam: string, body: string, seed: number): Sprite {
  const { width, height } = WAVE;
  const crest = (x: number): number =>
    58 +
    26 * Math.sin((x / width) * TAU * 2 + seed) +
    13 * Math.sin((x / width) * TAU * 5 + seed * 2.3);
  return paintPicture(width, height, 1, 0, 0, ctx => {
    ctx.globalCompositeOperation = 'lighter';
    for (let layer = 0; layer < 5; layer++) {
      const drop = layer * 13;
      const light = ctx.createLinearGradient(0, 30 + drop, 0, height);
      light.addColorStop(0, withAlpha(body, 0.34));
      light.addColorStop(0.4, withAlpha(body, 0.13));
      light.addColorStop(1, withAlpha(body, 0));
      ctx.fillStyle = light;
      ctx.beginPath();
      ctx.moveTo(0, height);
      for (let x = 0; x <= width; x += 8) {
        const sway = 9 * Math.sin((x / width) * TAU * 3 + layer * 1.4 + seed);
        ctx.lineTo(x, crest(x) + drop + (layer > 0 ? sway : 0));
      }
      ctx.lineTo(width, height);
      ctx.fill();
    }
    const mist = createGlow(foam, 32);
    for (let i = 0; i < 330; i++) {
      const x = random(0, width);
      const below = random(0, 1) ** 2;
      const wide = random(8, 40);
      ctx.globalAlpha = 0.12 * (1 - below * 0.7);
      for (const shift of [-width, 0, width]) {
        const y = crest(x) + below * 60 + 2;
        drawCentred(ctx, mist, x + shift, y, wide, wide * 0.4);
      }
    }
    ctx.fillStyle = foam;
    for (let i = 0; i < 240; i++) {
      const x = random(0, width);
      const size = random(0.6, 1.8);
      ctx.globalAlpha = random(0.15, 0.7);
      ctx.fillRect(x, crest(x) + random(0, 1) ** 2 * 80, size, size);
    }
  });
}

/** A shaft of light from above: soft at the sides and gone at the foot. */
function createShaft(color: string): Sprite {
  return paintPicture(96, 256, 1, 0, 0, ctx => {
    const light = ctx.createLinearGradient(0, 0, 0, 256);
    light.addColorStop(0, withAlpha(color, 1));
    light.addColorStop(0.45, withAlpha(color, 0.4));
    light.addColorStop(1, withAlpha(color, 0));
    ctx.fillStyle = light;
    for (let x = 0; x < 96; x++) {
      const side = Math.sin((Math.PI * (x + 0.5)) / 96);
      ctx.globalAlpha = side * side * (0.8 + 0.2 * Math.sin(x * 0.5));
      ctx.fillRect(x, 0, 1, 256);
    }
  });
}

const CLOUDS = [
  { paint: 0, x: 0.1, y: 0.16, size: 1.5, alpha: 0.55 },
  { paint: 1, x: 0.95, y: 0.3, size: 1.2, alpha: 0.4 },
  { paint: 2, x: 0.12, y: 0.62, size: 1.3, alpha: 0.4 },
  { paint: 0, x: 0.85, y: 0.78, size: 1.6, alpha: 0.5 },
] as const;

const WAVES = [
  { paint: 0, y: 0.56, size: 1.5, pace: 0.01, alpha: 0.3 },
  { paint: 1, y: 0.73, size: 1.9, pace: 0.022, alpha: 0.34 },
  { paint: 0, y: 0.885, size: 2.4, pace: 0.045, alpha: 0.32 },
] as const;

const SHAFTS = [
  { x: 0.05, wide: 0.3, lean: 0.3, phase: 0 },
  { x: 0.3, wide: 0.16, lean: 0.22, phase: 1.9 },
  { x: 0.52, wide: 0.34, lean: 0.12, phase: 3.7 },
  { x: 0.78, wide: 0.18, lean: 0.03, phase: 5.2 },
  { x: 0.98, wide: 0.28, lean: -0.06, phase: 2.6 },
] as const;

const POD = [
  { behind: 0, y: 0.155, size: 1, phase: 0 },
  { behind: 0.3, y: 0.215, size: 0.72, phase: 2.2 },
  { behind: 0.52, y: 0.135, size: 0.84, phase: 4.1 },
] as const;

const RAYS = [
  { behind: 0, y: 0, size: 1, phase: 0 },
  { behind: 0.24, y: 0.05, size: 0.74, phase: 1.7 },
  { behind: 0.36, y: -0.035, size: 0.6, phase: 3.4 },
] as const;

const MAX_PLANKTON = 150;
const TRAIL = 38;
const TRAIL_SECONDS = 7;
const SPOUT = 14;
const SPOUT_EVERY = 11;
const ENTRANCE_SECONDS = 4.5;
const BEAT = 1.05;

/** Stage 11: a whale as large as a moon, in the sea between the galaxies. */
export const createCosmicWhale: SceneFactory = palette => {
  const clouds = [
    createCloud('#0f5fb0', '#1fb4d8'),
    createCloud('#5a3cc0', palette.accentAlt),
    createCloud('#0c7f9c', '#3f6cf0'),
  ];
  const waves = [
    createWave('#6fdcff', '#1466a8', 0.6),
    createWave(palette.accentAlt, '#3a46a8', 2.7),
  ];
  const shaft = createShaft('#7fdcff');
  const aura = createGlow('#1c86c8', 256);
  const mist = createGlow(palette.accent, 64);
  const sparkle = createTwinkle(palette.accent);
  const violet = createTwinkle(palette.accentAlt);

  const kit: Kit = {
    scale: 1,
    skin: paintSkin(),
    fin: paintFin(false),
    farFin: paintFin(true),
    fluke: paintFluke(),
  };
  const middle = halve(kit);
  const kits = [kit, middle, halve(middle)] as const;
  const mother = new Whale(kits, 24);
  const calf = new Whale(kits, 12, 1.16);
  const pod = POD.map(() => new Whale(kits, 8));

  const plankton = fill(MAX_PLANKTON, index => ({
    x: Math.random(),
    y: Math.random(),
    depth: random(0.25, 1),
    phase: random(0, TAU),
    group: index % 3,
  }));
  const trail = fill(TRAIL, index => ({
    at: (index + Math.random()) / TRAIL,
    side: random(-1, 1),
    size: random(0.6, 1.5),
    phase: random(0, TAU),
  }));
  const spout = fill(SPOUT, index => ({
    late: random(0, 0.35),
    side: random(-1, 1),
    size: random(0.6, 1.3),
    high: 0.6 + (0.4 * index) / SPOUT,
  }));

  let planktonCount = MAX_PLANKTON;
  /** CSS pixels for each unit of the mother. */
  let unit = 0.4;
  let age = 0;
  let lastTime = -1;

  // ------------------------------------------------------------- Drawing

  function drawSea(ctx: Ctx, frame: SceneFrame): void {
    const { width, height, minSide, time, alpha, energy } = frame;
    ctx.globalCompositeOperation = 'lighter';
    CLOUDS.forEach((cloud, index) => {
      const sprite = clouds[cloud.paint];
      if (!sprite) return;
      const size = cloud.size * Math.max(minSide, height * 0.6);
      ctx.save();
      ctx.translate(
        (cloud.x + 0.04 * Math.sin(time * 0.11 + index * 2)) * width,
        (cloud.y + 0.02 * Math.cos(time * 0.15 + index)) * height
      );
      ctx.rotate(0.12 * Math.sin(time * 0.07 + index));
      setAlpha(ctx, cloud.alpha * (1 + 0.25 * energy) * alpha);
      drawCentred(ctx, sprite, 0, 0, size * 1.2, size * 0.8);
      ctx.restore();
    });

    for (const ray of SHAFTS) {
      const shine = 0.5 + 0.5 * Math.sin(time * 0.33 + ray.phase);
      ctx.save();
      ctx.translate(ray.x * width, -height * 0.02);
      ctx.rotate(ray.lean + 0.05 * Math.sin(time * 0.17 + ray.phase));
      setAlpha(ctx, (0.05 + 0.13 * shine) * (1 + 0.4 * energy) * alpha);
      const wide = ray.wide * Math.max(minSide, width * 0.6);
      ctx.drawImage(shaft, -wide / 2, 0, wide, height * 0.85);
      ctx.restore();
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  function drawWave(ctx: Ctx, frame: SceneFrame, index: number): void {
    const { width, height, minSide, time, alpha } = frame;
    const wave = WAVES[index];
    const sprite = wave && waves[wave.paint];
    if (!wave || !sprite) return;
    const wide = Math.max(wave.size * minSide, width * 0.55);
    const tall = Math.max(wide * (WAVE.height / WAVE.width), height * 0.24);
    const y = (wave.y + 0.008 * Math.sin(time * 0.4 + index * 2)) * height;
    ctx.globalCompositeOperation = 'lighter';
    setAlpha(ctx, wave.alpha * alpha);
    const first = -fract(time * wave.pace + index * 0.37) * wide;
    for (let x = first; x < width; x += wide) {
      ctx.drawImage(sprite, x, y - tall * 0.2, wide, tall);
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  function drawPlankton(ctx: Ctx, frame: SceneFrame): void {
    const { width, height, time, alpha, energy } = frame;
    for (let group = 0; group < 3; group++) {
      ctx.fillStyle = group === 1 ? palette.accentAlt : '#bfeeff';
      const shine = 0.42 + 0.2 * Math.sin(time * 1.1 + group * 2.1);
      setAlpha(ctx, (shine + 0.15 * energy) * alpha);
      for (let i = group; i < planktonCount; i += 3) {
        const grain = plankton[i];
        if (!grain) break;
        const x = fract(grain.x - time * 0.018 * grain.depth) * width;
        const y =
          grain.y * height +
          Math.sin(time * 0.6 + grain.phase) * 7 * grain.depth;
        const size = 0.7 + 1.5 * grain.depth;
        ctx.fillRect(x, y, size, size);
      }
    }
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 10; i++) {
      const grain = plankton[i];
      if (!grain) break;
      const x = fract(grain.x - time * 0.022 * grain.depth) * width;
      const shine = Math.max(Math.sin(time * 0.9 + grain.phase), 0);
      setAlpha(ctx, 0.6 * shine * alpha);
      const y =
        grain.y * height + Math.sin(time * 0.6 + grain.phase) * 7 * grain.depth;
      drawCentred(ctx, i % 3 ? sparkle : violet, x, y, 9 + 9 * grain.depth);
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  interface Place {
    x: number;
    y: number;
    tilt: number;
  }

  function motherAt(frame: SceneFrame, time: number): Place {
    const { width, height, reducedMotion } = frame;
    const since = age - (frame.time - time);
    const late = reducedMotion
      ? 0
      : (1 - clamp(since / ENTRANCE_SECONDS, 0, 1)) ** 2.4;
    const room = Math.max(width - LENGTH * unit, 0) * 0.3 + width * 0.015;
    return {
      x:
        width * 0.535 +
        room * Math.sin(time * 0.1) -
        late * (width * 0.5 + LENGTH * unit * 0.7),
      y: height * (0.74 + 0.012 * Math.sin(time * 0.37)),
      tilt: -0.1 + 0.035 * Math.sin(time * 0.31 + 1),
    };
  }

  /** From a point of the mother to the screen. */
  function pointOf(place: Place, x: number, y: number): [number, number] {
    const cos = Math.cos(place.tilt) * unit;
    const sin = Math.sin(place.tilt) * unit;
    const along = x - LENGTH / 2;
    return [place.x + along * cos - y * sin, place.y + along * sin + y * cos];
  }

  function drawTrail(ctx: Ctx, frame: SceneFrame): void {
    const { time, alpha, energy } = frame;
    const length = LENGTH * unit;
    ctx.globalCompositeOperation = 'lighter';
    trail.forEach((grain, index) => {
      const way = fract(grain.at + time / TRAIL_SECONDS);
      // The dust stays where the tail was, and the current takes it back.
      const then = time - way * TRAIL_SECONDS;
      const place = motherAt(frame, then);
      const [x, y] = pointOf(place, -70, bend(-70, then * BEAT));
      const spread = grain.side * length * (0.035 + 0.11 * way);
      const px = x - way * length * 0.75;
      const py = y + spread + way * length * 0.06;
      const fade = Math.min(way * 9, 1) * (1 - way);
      if (index % 3 === 0) {
        setAlpha(ctx, 0.3 * fade * alpha);
        drawCentred(ctx, mist, px, py, length * (0.12 + 0.16 * way));
        return;
      }
      const shine = 0.6 + 0.4 * Math.sin(time * 2.4 + grain.phase);
      setAlpha(ctx, (0.8 + 0.2 * energy) * fade * shine * alpha);
      const size = grain.size * length * 0.045;
      drawCentred(ctx, index % 4 ? sparkle : violet, px, py, size);
    });
    ctx.globalCompositeOperation = 'source-over';
  }

  /** Star dust instead of water, from the top of the head. */
  function drawSpout(ctx: Ctx, frame: SceneFrame, place: Place): void {
    const { time, alpha } = frame;
    const way = fract((time + 4) / SPOUT_EVERY) * SPOUT_EVERY;
    if (way > 3.6 || age < 3) return;
    const beat = time * BEAT;
    const [x, y] = pointOf(
      place,
      BLOWHOLE.x,
      BLOWHOLE.y + bend(BLOWHOLE.x, beat)
    );
    const length = LENGTH * unit;
    ctx.globalCompositeOperation = 'lighter';
    for (const drop of spout) {
      const t = (way / 3.6 - drop.late) / 0.65;
      if (t <= 0 || t >= 1) continue;
      const rise = Math.sin(Math.min(t * 1.35, 1.9)) * drop.high;
      const px = x + drop.side * length * 0.1 * t - length * 0.07 * t * t;
      const py = y - rise * length * 0.2;
      setAlpha(ctx, 0.7 * Math.min(t * 8, 1) * (1 - t) * alpha);
      drawCentred(ctx, sparkle, px, py, drop.size * length * 0.04);
      setAlpha(ctx, 0.12 * Math.min(t * 8, 1) * (1 - t) * alpha);
      drawCentred(ctx, mist, px, py, length * (0.05 + 0.1 * t));
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  function drawMother(ctx: Ctx, frame: SceneFrame, place: Place): void {
    const { time, alpha, energy } = frame;
    const length = LENGTH * unit;
    ctx.globalCompositeOperation = 'lighter';
    setAlpha(ctx, (0.34 + 0.12 * energy) * alpha);
    drawCentred(ctx, aura, place.x, place.y, length * 1.5, length * 0.75);
    ctx.globalCompositeOperation = 'source-over';
    mother.pose(time * BEAT);
    setAlpha(ctx, solid(alpha));
    mother.draw(ctx, place.x, place.y, unit, place.tilt);
  }

  function drawCalf(ctx: Ctx, frame: SceneFrame, place: Place): void {
    const { height, time, alpha, crowd } = frame;
    const shown = arrive(crowd, 1 / 3);
    if (shown <= 0) return;
    const length = LENGTH * unit;
    calf.pose(time * BEAT * 1.9 + 1);
    setAlpha(ctx, solid(alpha) * shown);
    calf.draw(
      ctx,
      place.x +
        length * (-0.16 + 0.06 * Math.sin(time * 0.23)) -
        (1 - shown) * length * 0.3,
      Math.min(place.y + length * 0.36, height * 0.93) +
        length * 0.02 * Math.sin(time * 0.7),
      unit * 0.36,
      -0.06 + 0.1 * Math.sin(time * 0.43)
    );
  }

  function drawPod(ctx: Ctx, frame: SceneFrame): void {
    const { width, height, time, alpha, crowd } = frame;
    const shown = arrive(crowd, 2 / 3);
    if (shown <= 0) return;
    const length = LENGTH * unit * 0.36;
    const span = width + length * 3;
    POD.forEach((member, index) => {
      const whale = pod[index];
      if (!whale) return;
      const way = fract(
        time * 0.016 + 0.45 - (member.behind * length * 2.4) / span
      );
      whale.pose(time * BEAT * 1.25 + member.phase);
      setAlpha(ctx, 0.62 * shown * alpha);
      whale.draw(
        ctx,
        way * span - length * 1.5,
        (member.y + 0.008 * Math.sin(time * 0.5 + member.phase)) * height,
        unit * 0.36 * member.size,
        -0.05
      );
    });
  }

  /** A manta from the side and a little from above. It flies to the left. */
  function drawManta(ctx: Ctx, flap: number, strength: number): void {
    const up = Math.sin(flap) * 17;
    const late = Math.sin(flap - 0.7) * 20;
    ctx.fillStyle = '#3d4fa6';
    ctx.strokeStyle = palette.accentAlt;
    ctx.lineWidth = 2;
    setAlpha(ctx, strength);
    ctx.beginPath();
    ctx.moveTo(-46, -7);
    ctx.quadraticCurveTo(-38, -13, -28, -15);
    // The far wing, then the near one.
    ctx.bezierCurveTo(-14, -34 - up * 0.5, 10, -48 - up, 38, -54 - late);
    ctx.bezierCurveTo(26, -34 - up * 0.6, 26, -18, 44, -2);
    ctx.bezierCurveTo(30, 16, 30, 34 - up * 0.6, 50, 66 - late);
    ctx.bezierCurveTo(14, 58 - up, -14, 38 - up * 0.5, -28, 13);
    ctx.quadraticCurveTo(-38, 13, -48, 8);
    ctx.quadraticCurveTo(-36, 5, -37, 0);
    ctx.quadraticCurveTo(-37, -4, -46, -7);
    ctx.fill();
    setAlpha(ctx, 0.5 * strength);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(42, -2);
    ctx.bezierCurveTo(66, -4 + up * 0.2, 84, 6 - up * 0.3, 112, 2 + up * 0.4);
    ctx.stroke();
    ctx.fillStyle = '#d8f6ff';
    for (let i = 0; i < 11; i++) {
      const along = fract(i * 0.618) * 46 - 18;
      const side = i % 2 ? 1 : -1;
      const out = fract(i * 0.37) * 24;
      ctx.fillRect(along, side * out - (up * out) / 40, 2, 2);
    }
  }

  function drawMantas(ctx: Ctx, frame: SceneFrame): void {
    const { width, height, minSide, time, alpha, crowd } = frame;
    const shown = arrive(crowd, 1);
    if (shown <= 0) return;
    const size = (Math.min(minSide, height * 0.7) * 0.15) / 100;
    const span = width + minSide * 0.9;
    for (const ray of RAYS) {
      const way = fract(time * 0.03 + 0.35 - (ray.behind * minSide) / span);
      ctx.save();
      ctx.translate(
        width + minSide * 0.3 - way * span,
        (0.905 - 0.04 * way + ray.y) * height
      );
      ctx.rotate(0.12);
      ctx.scale(size * ray.size, size * ray.size);
      drawManta(ctx, time * 1.5 + ray.phase, solid(alpha) * shown);
      ctx.restore();
    }
  }

  return {
    resize(width, height) {
      planktonCount = countForArea(width, height, 3_400, 60, MAX_PLANKTON);
      const length = Math.min(Math.min(width, height) * 0.8, height * 0.8);
      unit = Math.max(length, 1) / LENGTH;
      mother.resize(unit);
      calf.resize(unit * 0.36);
      pod.forEach((whale, index) =>
        whale.resize(unit * 0.36 * (POD[index]?.size ?? 1))
      );
    },
    update({ dt, time }) {
      // The clock went on without this scene: a new visit, a new entrance.
      if (time - lastTime > dt + 0.5) age = 0;
      lastTime = time;
      age += dt;
    },
    draw(ctx, frame) {
      const place = motherAt(frame, frame.time);
      drawSea(ctx, frame);
      drawWave(ctx, frame, 0);
      drawPod(ctx, frame);
      drawPlankton(ctx, frame);
      drawWave(ctx, frame, 1);
      drawMantas(ctx, frame);
      drawTrail(ctx, frame);
      drawMother(ctx, frame, place);
      drawSpout(ctx, frame, place);
      drawCalf(ctx, frame, place);
      drawWave(ctx, frame, 2);
    },
  };
};
