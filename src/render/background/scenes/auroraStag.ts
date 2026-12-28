import {
  createCurtain,
  createGlow,
  createTwinkle,
  drawCentred,
  setAlpha,
  type Sprite,
} from '../canvas';
import { fill, fract, lerp, random, smoothstep, TAU } from '../math';
import { withAlpha } from '../palette';
import type { SceneFactory } from '../types';
import {
  addBlob,
  addFurryBlob,
  addLegs,
  addLimb,
  arrive,
  bake,
  inSpace,
  Puppet,
  solid,
  type Build,
  type Coat,
  type Part,
  type Point,
} from './lateShared';

const SHORE = 0.655;
const BANK = 0.8;
const STRIPS = 18;
const WATER_SLICES = 18;
/** The sky is soft, so a small canvas is enough. The lake shows it again. */
const SKY_WIDTH = 240;
const SKY_HEIGHT = 180;

const COAT: Coat = {
  rim: '#8ff5d0',
  light: [-0.6, -1.9],
  shade: '#02100f',
  shadeStrength: 0.7,
  furStrength: 0.26,
};
const FUR = '#51433b';
const FUR_FAR = '#231f20';
const RUFF = '#7d6d5f';
const FACE = '#5e4e44';

const DEER: Build = {
  shoulder: [32, -72],
  hip: [-42, -76],
  front: [22, 11, 7, 5.5],
  hind: [38, 21, 8, 5.5],
  foot: 7,
  hoof: true,
  stride: 21,
  lift: 12,
};
const TORSO: readonly Point[] = [
  [-64, -78],
  [-58, -95],
  [-38, -101],
  [-8, -95],
  [20, -99],
  [40, -101],
  [54, -84],
  [48, -62],
  [28, -51],
  [0, -53],
  [-26, -62],
  [-48, -60],
  [-61, -66],
];
const HEAD: readonly Point[] = [
  [-11, -8],
  [-2, -14],
  [9, -13],
  [22, -6],
  [35, 1],
  [39, 5],
  [37, 10],
  [28, 12],
  [14, 11],
  [2, 11],
  [-9, 8],
];

interface Walker {
  /** Step cycles. */
  phase: number;
  pace: number;
  /** 0 the head is low, 1 it is high. */
  lifted: number;
  antlers: boolean;
  young: boolean;
  time: number;
}

function headOf({ lifted, phase, pace, young }: Walker): {
  at: Point;
  angle: number;
  scale: number;
} {
  const nod = Math.sin(phase * TAU * 2) * 1.6 * pace;
  return {
    at: [lerp(88, 74, lifted), lerp(-122, -146, lifted) + nod],
    angle: lerp(0.32, -0.16, lifted) + nod * 0.01,
    scale: young ? 1.3 : 1,
  };
}

/** One beam that goes back and up, with points on its front side. */
function addAntler(ctx: CanvasRenderingContext2D): void {
  addLimb(
    ctx,
    [
      [0, -11],
      [-9, -26],
      [-20, -44],
      [-22, -64],
      [-12, -82],
    ],
    [5.5, 4.6, 4.2, 3.4, 1]
  );
  const tines: readonly (readonly Point[])[] = [
    [
      [-3, -17],
      [10, -24],
      [18, -36],
    ],
    [
      [-12, -31],
      [2, -39],
      [9, -53],
    ],
    [
      [-21, -50],
      [-7, -58],
      [0, -72],
    ],
    [
      [-22, -60],
      [-31, -70],
      [-32, -84],
    ],
  ];
  for (const tine of tines) addLimb(ctx, tine, [3.8, 3, 0.8]);
}

function deerParts(
  deer: Walker,
  antlerColors: readonly [string, string]
): Part[] {
  const { phase, pace, antlers, young, time } = deer;
  const head = headOf(deer);
  const inHead = (ctx: CanvasRenderingContext2D, shape: () => void) =>
    inSpace(ctx, head.at, head.angle, head.scale, shape);
  const [hx, hy] = head.at;
  const flick = Math.max(Math.sin(time * 1.9) - 0.6, 0) * 0.8;
  const ear = (ctx: CanvasRenderingContext2D, turn: number) =>
    inHead(ctx, () => {
      ctx.translate(-7, -9);
      ctx.rotate(turn);
      addBlob(ctx, [
        [2, 3],
        [-7, 4],
        [-23, -1, 1],
        [-11, -7],
        [0, -4],
      ]);
    });
  const parts: Part[] = [];
  if (antlers) {
    parts.push({
      color: antlerColors[1],
      shape: ctx =>
        inHead(ctx, () => {
          ctx.translate(6, -1);
          ctx.rotate(0.2);
          ctx.scale(0.94, 0.94);
          addAntler(ctx);
        }),
    });
  }
  parts.push(
    { color: FUR_FAR, shape: ctx => ear(ctx, 0.75) },
    {
      color: FUR_FAR,
      shape: ctx => {
        ctx.save();
        ctx.translate(6, -2);
        addLegs(ctx, DEER, phase + 0.5, pace);
        ctx.restore();
      },
    },
    {
      color: RUFF,
      shape: ctx => {
        const wag = Math.sin(time * 2.4) * 2;
        addBlob(ctx, [
          [-56, -93],
          [-67, -90],
          [-74 - wag, -76, 1],
          [-66, -72],
          [-58, -78],
        ]);
      },
    },
    { color: FUR, shape: ctx => addFurryBlob(ctx, TORSO, 1.3, -1.1, 0.4) },
    {
      color: antlers ? RUFF : FUR,
      shape: ctx => {
        // A stag has a thick ruff under its neck.
        const thick = antlers ? 1 : 0.72;
        addFurryBlob(
          ctx,
          [
            [18, -97],
            [38, -112],
            [hx - 15, hy - 4],
            [hx - 2, hy - 8],
            [hx + 6, hy + 8],
            [hx - 6 + 6 * thick, hy + 28],
            [46 + 14 * thick, -84],
            [42 + 6 * thick, -66],
            [28, -72],
          ],
          antlers ? 3 : 1.2,
          -0.5,
          1.1
        );
      },
    },
    { color: FUR, shape: ctx => addLegs(ctx, DEER, phase, pace) },
    { color: FACE, shape: ctx => inHead(ctx, () => addBlob(ctx, HEAD)) },
    { color: young ? RUFF : FACE, shape: ctx => ear(ctx, 0.25 + flick) }
  );
  if (antlers) {
    parts.push({
      color: antlerColors[0],
      shape: ctx => inHead(ctx, () => addAntler(ctx)),
    });
  }
  return parts;
}

function paintFace(ctx: CanvasRenderingContext2D, deer: Walker): void {
  const head = headOf(deer);
  inSpace(ctx, head.at, head.angle, head.scale, () => {
    ctx.fillStyle = '#050d0d';
    ctx.beginPath();
    addBlob(ctx, [
      [33, 0],
      [39, 3],
      [38, 8],
      [33, 6],
    ]);
    addBlob(ctx, [
      [5, -6],
      [9, -8],
      [13, -5],
      [9, -3.5],
    ]);
    ctx.fill();
  });
}

function addPine(
  ctx: CanvasRenderingContext2D,
  x: number,
  base: number,
  tall: number
): void {
  const layers = 7;
  const right: Point[] = [];
  const left: Point[] = [];
  for (let i = 1; i <= layers; i++) {
    const y = base - tall * (1 - i / (layers + 0.6));
    const half = tall * 0.2 * (i / layers) * random(0.85, 1.12);
    right.push([x + half, y, 1], [x + half * 0.42, y - tall * 0.022]);
    left.push([x - half, y, 1], [x - half * 0.42, y - tall * 0.022]);
  }
  addBlob(ctx, [
    [x, base - tall, 1],
    ...right,
    [x + tall * 0.015, base, 1],
    [x - tall * 0.015, base, 1],
    ...left.reverse(),
  ]);
}

/** Trees that repeat after `width`, so that the layer can roll for ever. */
function paintPines(
  ctx: CanvasRenderingContext2D,
  width: number,
  base: number,
  step: number,
  from: number,
  to: number,
  color: string
): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  const count = Math.max(Math.round(width / step), 1);
  for (let i = 0; i < count; i++) {
    const x = ((i + random(0.1, 0.9)) / count) * width;
    const wood = 0.5 + 0.5 * Math.sin((x / width) * TAU * 2 + from);
    const tall = lerp(from, to, wood) * random(0.75, 1.2);
    for (const shift of [-width, 0, width]) {
      if (Math.abs(x + shift - width / 2) < width / 2 + tall) {
        addPine(ctx, x + shift, base, tall);
      }
    }
  }
  ctx.fill();
}

/** Draws a rolling layer: the two copies always cover the canvas. */
function roll(
  ctx: CanvasRenderingContext2D,
  layer: Sprite,
  shift: number,
  y: number,
  width: number,
  height: number
): void {
  const x = -fract(shift / width) * width;
  ctx.drawImage(layer, x, y, width, height);
  ctx.drawImage(layer, x + width, y, width, height);
}

interface Ribbon {
  sprite: Sprite;
  y: number;
  height: number;
  pace: number;
  waves: number;
  phase: number;
  /** The crowd that brings this ribbon. 0 is always here. */
  full: number;
}

const DEER_BOX = { left: -88, top: -250, right: 135, bottom: 5 };
const DOE_BOX = { left: -88, top: -185, right: 135, bottom: 5 };

/** Stage 7: polar light over a lake, and a stag that walks along the shore. */
export const createAuroraStag: SceneFactory = ({ accent, accentAlt }) => {
  const green = createCurtain(accent, accentAlt);
  const violet = createCurtain(accentAlt, accent);
  const blue = createCurtain('#4fd8ff', accentAlt);
  const star = createTwinkle('#d9fff0');
  const spark = createTwinkle(accent);
  const glow = createGlow(accent, 128);
  const mist = createGlow('#7fd8c8', 128);
  const ribbons: Ribbon[] = [
    {
      sprite: violet,
      y: 0.5,
      height: 0.5,
      pace: 0.21,
      waves: 4,
      phase: 1,
      full: 0,
    },
    {
      sprite: green,
      y: 0.72,
      height: 0.58,
      pace: -0.25,
      waves: 5,
      phase: 3,
      full: 0,
    },
    {
      sprite: blue,
      y: 0.42,
      height: 0.42,
      pace: 0.3,
      waves: 6,
      phase: 5,
      full: 2 / 3,
    },
    {
      sprite: green,
      y: 0.9,
      height: 0.5,
      pace: 0.18,
      waves: 3.4,
      phase: 0,
      full: 1,
    },
  ];
  const stars = fill(42, i => ({
    x: Math.random(),
    y: random(0, 0.58),
    size: random(4, 11),
    phase: random(0, TAU),
    full: i < 18 ? 0 : ((i % 3) + 1) / 3,
  }));
  const sparks = fill(16, i => ({
    x: random(-32, 26),
    y: random(-80, -20),
    drift: random(-22, 4),
    rise: random(25, 65),
    pace: random(0.16, 0.3),
    phase: Math.random(),
    size: random(7, 15),
    full: i < 4 ? 0 : i < 9 ? 2 / 3 : 1,
  }));
  const stag = new Puppet(DEER_BOX, COAT);
  const herd = [
    {
      full: 1 / 3,
      x: -0.2,
      y: 0.835,
      size: 0.62,
      antlers: false,
      young: false,
    },
    {
      full: 2 / 3,
      x: -0.39,
      y: 0.838,
      size: 0.42,
      antlers: false,
      young: true,
    },
    { full: 1, x: 0.36, y: 0.822, size: 0.56, antlers: true, young: false },
    { full: 1, x: 0.18, y: 0.82, size: 0.5, antlers: false, young: false },
  ].map(member => ({
    ...member,
    puppet: new Puppet(member.antlers ? DEER_BOX : DOE_BOX, COAT),
  }));

  const sky = document.createElement('canvas');
  sky.width = SKY_WIDTH;
  sky.height = SKY_HEIGHT;
  const skyCtx = sky.getContext('2d');
  let ridge: Sprite | null = null;
  let pines: Sprite | null = null;
  let bank: Sprite | null = null;
  let grass: Sprite | null = null;
  /** How far the stag went, in its own units. */
  let walked = 0;
  let pace = 1;

  function paintSky(time: number, energy: number, crowd: number): void {
    if (!skyCtx) return;
    skyCtx.globalCompositeOperation = 'source-over';
    skyCtx.clearRect(0, 0, SKY_WIDTH, SKY_HEIGHT);
    skyCtx.globalCompositeOperation = 'lighter';
    const step = SKY_WIDTH / STRIPS;
    const strength = 0.8 + 0.4 * crowd + 0.2 * energy;
    for (const {
      sprite,
      y,
      height,
      pace: flowPace,
      waves,
      phase,
      full,
    } of ribbons) {
      const here = full === 0 ? 1 : arrive(crowd, full);
      if (here <= 0) continue;
      for (let i = -1; i <= STRIPS; i++) {
        const flow = (i / STRIPS) * waves + time * flowPace + phase;
        const foot = y + 0.08 * Math.sin(flow) + 0.035 * Math.sin(flow * 2.3);
        const reach = height * (0.8 + 0.2 * Math.sin(flow * 1.7 + time * 0.4));
        // Bright folds that walk along the ribbon.
        const fold = 0.5 + 0.5 * Math.sin(flow * 3.1 - time * 0.7);
        setAlpha(skyCtx, (0.05 + 0.24 * fold) * strength * here);
        skyCtx.drawImage(
          sprite,
          i * step - step,
          (foot - reach) * SKY_HEIGHT,
          step * 3,
          reach * SKY_HEIGHT
        );
      }
    }
    skyCtx.globalCompositeOperation = 'source-over';
    setAlpha(skyCtx, 1);
  }

  return {
    resize(width, height) {
      if (width <= 0 || height <= 0) return;
      const minSide = Math.min(width, height);
      const unit = minSide * 0.00172;
      stag.resize(unit);
      for (const { puppet, size } of herd) puppet.resize(unit * size);

      const tall = height * 0.26;
      ridge = bake(width, tall, ctx => {
        const gradient = ctx.createLinearGradient(0, 0, 0, tall);
        gradient.addColorStop(0, '#0f3f4a');
        gradient.addColorStop(1, '#0a2f36');
        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.moveTo(0, tall);
        for (let i = 0; i <= 90; i++) {
          const turn = (i / 90) * TAU;
          const top =
            0.5 +
            0.17 * Math.sin(turn * 2 + 1) +
            0.12 * Math.abs(Math.sin(turn * 3.5 + 0.4)) +
            0.05 * Math.sin(turn * 9) +
            0.02 * Math.sin(turn * 23);
          ctx.lineTo((i / 90) * width, tall * (1 - top * 0.85));
        }
        ctx.lineTo(width, tall);
        ctx.fill();
      });
      pines = bake(width, tall, ctx => {
        const small = Math.min(tall, minSide * 0.4);
        paintPines(
          ctx,
          width,
          tall,
          minSide * 0.028,
          small * 0.2,
          small * 0.42,
          '#08282d'
        );
        paintPines(
          ctx,
          width,
          tall,
          minSide * 0.05,
          small * 0.22,
          small * 0.8,
          '#041a1d'
        );
        ctx.fillStyle = '#041a1d';
        ctx.fillRect(0, tall - 3, width, 3);
      });
      const deep = height * (1 - BANK);
      bank = bake(width, deep, ctx => {
        const gradient = ctx.createLinearGradient(0, 0, 0, deep);
        gradient.addColorStop(0, '#0f3b38');
        gradient.addColorStop(0.3, '#08211f');
        gradient.addColorStop(1, '#020b0b');
        ctx.fillStyle = gradient;
        const edge = (i: number) => {
          const turn = (i / 60) * TAU;
          const wave = 0.6 * Math.sin(turn * 2) + 0.4 * Math.sin(turn * 5);
          ctx.lineTo((i / 60) * width, deep * 0.06 * (1 + wave) + 1);
        };
        ctx.beginPath();
        ctx.moveTo(0, deep);
        for (let i = 0; i <= 60; i++) edge(i);
        ctx.lineTo(width, deep);
        ctx.fill();
        ctx.beginPath();
        for (let i = 0; i <= 60; i++) edge(i);
        ctx.strokeStyle = withAlpha(accent, 0.16);
        ctx.lineWidth = 1.2;
        ctx.stroke();
      });
      const blade = minSide * 0.17;
      grass = bake(width, blade, ctx => {
        const gradient = ctx.createLinearGradient(0, blade, 0, 0);
        gradient.addColorStop(0, '#020b0b');
        gradient.addColorStop(1, '#1f6b5c');
        ctx.fillStyle = gradient;
        ctx.beginPath();
        const count = Math.round(width / (minSide * 0.0075));
        for (let i = 0; i < count; i++) {
          const x = (i / count) * width;
          const clump = 0.5 + 0.5 * Math.sin((i / count) * TAU * 6);
          const high = blade * random(0.3, 0.5 + 0.45 * clump);
          const lean = random(-0.2, 0.2) * high;
          const wide = minSide * 0.0055;
          ctx.moveTo(x - wide, blade);
          ctx.quadraticCurveTo(x, blade - high * 0.6, x + lean, blade - high);
          ctx.quadraticCurveTo(x + wide, blade - high * 0.5, x + wide, blade);
        }
        ctx.fill();
      });
    },
    update({ time, dt }) {
      // It walks, stops to look up at the light, and goes on.
      pace = smoothstep(0.62 + 1.1 * Math.sin(time * 0.34 + 0.6));
      walked += dt * pace * 38;
    },
    draw(ctx, { width, height, minSide, time, energy, crowd, alpha }) {
      const body = solid(alpha);
      const shore = SHORE * height;
      const unit = minSide * 0.00172;
      const gone = walked * unit;

      ctx.globalCompositeOperation = 'lighter';
      for (const { x, y, size, phase, full } of stars) {
        const here = full === 0 ? 1 : arrive(crowd, full);
        if (here <= 0) continue;
        setAlpha(
          ctx,
          (0.45 + 0.3 * Math.sin(time * 1.3 + phase)) * here * alpha
        );
        drawCentred(ctx, star, x * width, y * height, size);
      }
      paintSky(time, energy, crowd);
      setAlpha(ctx, 0.85 * alpha);
      ctx.drawImage(sky, 0, 0, width, shore);

      ctx.globalCompositeOperation = 'source-over';
      const tall = height * 0.26;
      if (ridge && pines) {
        setAlpha(ctx, body);
        roll(ctx, ridge, gone * 0.06, shore - tall, width, tall);
        roll(ctx, pines, gone * 0.2, shore - tall, width, tall);
        // The lake must show the trees too.
        if (skyCtx) {
          const part = (tall / shore) * SKY_HEIGHT;
          roll(
            skyCtx,
            pines,
            (gone * 0.2 * SKY_WIDTH) / width,
            SKY_HEIGHT - part,
            SKY_WIDTH,
            part
          );
        }
      }

      const deep = height * (BANK + 0.03) - shore;
      ctx.fillStyle = '#06262c';
      setAlpha(ctx, body);
      ctx.fillRect(0, shore, width, deep);
      // Whole pixels, so that no line shows between two slices.
      const water = Math.round(shore);
      const slice = Math.ceil(deep / WATER_SLICES);
      const source = (SKY_HEIGHT * 0.8) / WATER_SLICES;
      for (let i = 0; i < WATER_SLICES; i++) {
        const near = i / WATER_SLICES;
        const ripple =
          (Math.sin(time * 2.1 - i * 1.3) +
            0.6 * Math.sin(time * 1.3 + i * 2.7)) *
          minSide *
          (0.002 + 0.009 * near);
        const reach = minSide * 0.03;
        setAlpha(ctx, (0.85 - 0.4 * near) * alpha);
        // A slice of the sky, the other way up.
        ctx.save();
        ctx.translate(0, water + (i + 1) * slice);
        ctx.scale(1, -1);
        ctx.drawImage(
          sky,
          0,
          SKY_HEIGHT - (i + 1) * source,
          SKY_WIDTH,
          source,
          ripple - reach,
          0,
          width + reach * 2,
          slice
        );
        ctx.restore();
      }
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 9; i++) {
        const x = fract(i * 0.37 + time * 0.012 * (1 + (i % 3))) * 1.2 - 0.1;
        const y = shore + deep * (0.08 + 0.09 * i);
        setAlpha(ctx, (0.13 + 0.1 * Math.sin(time * 1.7 + i * 2)) * alpha);
        drawCentred(
          ctx,
          glow,
          x * width,
          y,
          minSide * (0.2 + 0.05 * i),
          minSide * 0.007
        );
      }
      for (let i = 0; i < 3; i++) {
        const x =
          fract(i * 0.4 + time * 0.008 - (gone * 0.2) / width) * 1.6 - 0.3;
        setAlpha(ctx, 0.13 * alpha);
        drawCentred(
          ctx,
          mist,
          x * width,
          shore + deep * 0.03,
          minSide * 1.1,
          minSide * 0.09
        );
      }
      ctx.globalCompositeOperation = 'source-over';

      if (bank) {
        setAlpha(ctx, body);
        roll(ctx, bank, gone, height * BANK, width, height * (1 - BANK) + 1);
      }

      const lifted = 1 - pace;
      const place = (0.44 + 0.03 * Math.sin(time * 0.2)) * width;
      const flash = 0.5 + 0.5 * Math.sin(time * 1.1);
      const antlerColors = ['#74b39d', '#3a685e'] as const;
      const gait = walked / 68;
      for (const { puppet, full, x, y, size, antlers, young } of herd) {
        const here = arrive(crowd, full);
        if (here <= 0) continue;
        const own = Math.sin(time * 0.5 + x * 20);
        const deer: Walker = {
          phase: gait / size + x * 7,
          pace,
          lifted: Math.max(lifted * 0.9, 0.35 + 0.3 * own),
          antlers,
          young,
          time: time + x * 30,
        };
        puppet.paint(deerParts(deer, antlerColors), face =>
          paintFace(face, deer)
        );
        const spread = Math.min(width, minSide * 1.5);
        puppet.draw(ctx, place + x * spread, y * height, here * body);
      }

      const hero: Walker = {
        phase: gait,
        pace,
        lifted: 0.35 + 0.65 * lifted,
        antlers: true,
        young: false,
        time,
      };
      const ground = height * 0.905;
      stag.paint(deerParts(hero, antlerColors), face => paintFace(face, hero));
      stag.draw(ctx, place, ground, body);

      const head = headOf(hero);
      const crownX = place + (head.at[0] - 10) * unit;
      const crownY = ground + (head.at[1] - 48) * unit;
      ctx.globalCompositeOperation = 'lighter';
      setAlpha(
        ctx,
        (0.11 + 0.05 * flash + 0.08 * crowd + 0.06 * lifted) * alpha
      );
      drawCentred(ctx, glow, crownX, crownY, unit * 150);
      for (const {
        x,
        y,
        drift,
        rise,
        pace: speed,
        phase,
        size,
        full,
      } of sparks) {
        const here = full === 0 ? 1 : arrive(crowd, full);
        if (here <= 0) continue;
        const life = fract(time * speed + phase);
        setAlpha(ctx, Math.sin(Math.PI * life) * 0.8 * here * alpha);
        drawCentred(
          ctx,
          spark,
          place + (head.at[0] + x + drift * life) * unit,
          ground + (head.at[1] + y - rise * life) * unit,
          size * unit * 1.5
        );
      }
      ctx.globalCompositeOperation = 'source-over';
      if (grass) {
        const blade = minSide * 0.17;
        setAlpha(ctx, body);
        ctx.save();
        ctx.transform(1, 0, 0.09 * Math.sin(time * 1.1), 1, 0, height * 0.955);
        roll(ctx, grass, gone * 1.15, -blade, width, blade);
        ctx.restore();
        ctx.fillStyle = '#020b0b';
        ctx.fillRect(0, height * 0.955 - 1, width, height * 0.045 + 2);
      }
    },
  };
};
