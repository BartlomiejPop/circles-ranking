import {
  createGlow,
  createTwinkle,
  drawCentred,
  setAlpha,
  type Sprite,
} from '../canvas';
import { clamp, countForArea, fill, fract, lerp, random, TAU } from '../math';
import { paintSoon } from '../paintQueue';
import { withAlpha } from '../palette';
import type { SceneFactory, SceneFrame } from '../types';
import { fillTuft } from './finaleShared';
import { addBlob, arrive, bake, solid, type Point } from './lateShared';
import { noise, paintCanvas } from './midShared';

type Ctx = CanvasRenderingContext2D;

/*
 * All turtles are drawn in one space: they look to the right, the middle of
 * the shell is near 0, 0, and the big one is about 980 units long.
 */

// -------------------------------------------------------------- Pieces

interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

interface Piece extends Box {
  sprite: Sprite;
}

interface Finish {
  rim?: string;
  rimAlpha?: number;
  /** Width of the light on the upper edge, in units. */
  rimWidth?: number;
  /** A tint for things that are far away or in the shadow. */
  haze?: string;
  hazeAlpha?: number;
}

function createPiece(
  box: Box,
  unit: number,
  finish: Finish,
  paint: (ctx: Ctx) => void
): Piece {
  const width = box.right - box.left;
  const height = box.bottom - box.top;
  const sprite = bake(width * unit, height * unit, ctx => {
    ctx.scale(unit, unit);
    ctx.translate(-box.left, -box.top);
    ctx.lineCap = 'round';
    paint(ctx);
  });
  const ctx = sprite.getContext('2d');
  // After the picture itself, which can be painted later.
  paintSoon(sprite, () => {
    if (!ctx) return;
    const { rim, haze } = finish;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (rim) {
      const drop = ((finish.rimWidth ?? 3) / height) * sprite.height;
      const edge = paintCanvas(sprite.width, sprite.height, edgeCtx => {
        edgeCtx.drawImage(sprite, 0, 0);
        edgeCtx.globalCompositeOperation = 'source-in';
        edgeCtx.fillStyle = rim;
        edgeCtx.fillRect(0, 0, sprite.width, sprite.height);
        edgeCtx.globalCompositeOperation = 'destination-out';
        edgeCtx.drawImage(sprite, drop * 0.3, drop);
      });
      ctx.globalAlpha = finish.rimAlpha ?? 0.6;
      ctx.drawImage(edge, 0, 0);
      edge.width = 0;
    }
    if (haze) {
      ctx.globalCompositeOperation = 'source-atop';
      ctx.globalAlpha = finish.hazeAlpha ?? 0.4;
      ctx.fillStyle = haze;
      ctx.fillRect(0, 0, sprite.width, sprite.height);
    }
    ctx.restore();
  });
  return { ...box, sprite };
}

function drawPiece(ctx: Ctx, piece: Piece): void {
  ctx.drawImage(
    piece.sprite,
    piece.left,
    piece.top,
    piece.right - piece.left,
    piece.bottom - piece.top
  );
}

// ---------------------------------------------------------------- Skin

const SKIN = {
  dark: '#173f49',
  mid: '#2f7470',
  light: '#86cfae',
  crease: '#0e2a36',
} as const;

/** Plates like on a sea turtle: dark cells with light skin between them. */
function paintScales(ctx: Ctx, box: Box, size: number, strength: number): void {
  const wide = size * Math.sqrt(3);
  const corner = (x: number, y: number): Point => {
    // Neighbours share a corner, so the shift comes from its place only.
    const seed = Math.round(x * 2) * 0.37 + Math.round(y * 2) * 1.91;
    return [
      x + (noise(seed) - 0.5) * size * 0.6,
      y + (noise(seed + 5) - 0.5) * size * 0.6,
    ];
  };
  let row = 0;
  for (let y = box.top; y < box.bottom + size; y += size * 1.5, row++) {
    for (
      let x = box.left + (row % 2) * wide * 0.5;
      x < box.right + wide;
      x += wide
    ) {
      const tone = noise(x * 0.13 + y * 0.71);
      ctx.fillStyle = tone > 0.5 ? '#0f3440' : '#1d5358';
      ctx.globalAlpha = strength * (0.55 + 0.45 * tone);
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const angle = (i / 6) * TAU + TAU / 12;
        const [px, py] = corner(
          x + Math.cos(angle) * size,
          y + Math.sin(angle) * size
        );
        const inX = lerp(px, x, 0.13);
        const inY = lerp(py, y, 0.13);
        if (i === 0) ctx.moveTo(inX, inY);
        else ctx.lineTo(inX, inY);
      }
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

/** Fills an outline with skin and plates. */
function paintSkin(
  ctx: Ctx,
  outline: () => void,
  box: Box,
  size: number,
  strength: number
): void {
  ctx.save();
  ctx.beginPath();
  outline();
  const light = ctx.createLinearGradient(0, box.top, 0, box.bottom);
  light.addColorStop(0, SKIN.light);
  light.addColorStop(0.45, SKIN.mid);
  light.addColorStop(1, SKIN.dark);
  ctx.fillStyle = light;
  ctx.fill();
  ctx.clip();
  paintScales(ctx, box, size, strength);
  const shade = ctx.createLinearGradient(0, box.top, 0, box.bottom);
  shade.addColorStop(0.4, withAlpha('#0a1430', 0));
  shade.addColorStop(1, withAlpha('#0a1430', 0.6));
  ctx.fillStyle = shade;
  ctx.fillRect(box.left, box.top, box.right - box.left, box.bottom - box.top);
  ctx.restore();
}

// ---------------------------------------------------------------- Head

const HEAD_BOX: Box = { left: 205, top: -135, right: 585, bottom: 125 };
const NECK: Point = [255, 25];
const EYE: Point = [507, -62];

function paintHead(ctx: Ctx): void {
  const strand = (x: number, y: number, length: number, i: number): void => {
    ctx.fillStyle =
      i % 3 === 0 ? '#9be08c' : i % 3 === 1 ? '#3f9468' : '#2a6d58';
    fillTuft(ctx, x, y - 6, x - 1, y + length * 0.6, x - 9, y + length, 9);
  };
  // Moss grows on the chin like a beard.
  for (let i = 0; i < 13; i++) {
    const t = i / 12;
    strand(
      lerp(520, 446, t),
      lerp(0, 16, t),
      20 + 34 * Math.sin(Math.PI * (0.25 + t * 0.6)) * noise(i + 3),
      i
    );
  }
  paintSkin(
    ctx,
    () => {
      ctx.moveTo(215, -40);
      ctx.bezierCurveTo(280, -46, 345, -44, 384, -72);
      ctx.bezierCurveTo(400, -108, 440, -128, 480, -123);
      ctx.bezierCurveTo(514, -118, 532, -102, 542, -82);
      ctx.bezierCurveTo(554, -70, 570, -56, 572, -38);
      // The hook of the beak.
      ctx.bezierCurveTo(573, -28, 570, -20, 564, -14);
      ctx.bezierCurveTo(560, -20, 554, -23, 548, -22);
      ctx.bezierCurveTo(552, -4, 540, 10, 518, 15);
      ctx.bezierCurveTo(486, 24, 456, 22, 436, 34);
      ctx.bezierCurveTo(420, 52, 396, 50, 378, 58);
      ctx.bezierCurveTo(356, 80, 330, 76, 312, 84);
      ctx.bezierCurveTo(286, 100, 250, 100, 215, 98);
      ctx.closePath();
    },
    HEAD_BOX,
    17,
    0.5
  );
  // Deep folds: this neck is older than the stars around it.
  for (let i = 0; i < 9; i++) {
    const t = i / 8;
    const x = lerp(268, 424, t);
    const top = lerp(-36, -66, t * t);
    const foot = lerp(90, 26, t);
    const bend = 16 - 34 * t;
    for (const [shift, color, width, alpha] of [
      [0, SKIN.crease, 2.5 + 3 * noise(i + 60), 0.6],
      [4, SKIN.light, 1.6, 0.3],
    ] as const) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.moveTo(x + shift, top + 8 + 44 * noise(i));
      ctx.bezierCurveTo(
        x + shift + bend,
        lerp(top, foot, 0.4),
        x + shift + bend + 6,
        lerp(top, foot, 0.7),
        x + shift - 8,
        foot - 4 - 34 * noise(i + 30)
      );
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
  // The horn of the beak.
  ctx.fillStyle = withAlpha('#d9c08a', 0.5);
  ctx.beginPath();
  ctx.moveTo(536, -78);
  ctx.bezierCurveTo(554, -69, 570, -56, 572, -38);
  ctx.bezierCurveTo(573, -28, 570, -20, 564, -14);
  ctx.bezierCurveTo(556, -24, 540, -26, 524, -24);
  ctx.bezierCurveTo(532, -42, 536, -58, 536, -78);
  ctx.fill();
  ctx.strokeStyle = SKIN.crease;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(558, -21);
  ctx.bezierCurveTo(534, -26, 504, -2, 466, -24);
  ctx.stroke();
  ctx.fillStyle = SKIN.crease;
  ctx.beginPath();
  ctx.ellipse(555, -52, 4.5, 2.5, 0.8, 0, TAU);
  ctx.fill();

  // Heavy lids over a dark, mild eye that looks ahead.
  const [x, y] = EYE;
  ctx.fillStyle = withAlpha(SKIN.crease, 0.75);
  ctx.beginPath();
  ctx.ellipse(x, y, 22, 18, 0.1, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#c98a3c';
  ctx.beginPath();
  ctx.ellipse(x + 2, y + 2, 14, 12, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#0a0d18';
  ctx.beginPath();
  ctx.ellipse(x + 4, y + 2, 10.5, 11, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(x + 8, y - 2, 3, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#4f9c88';
  ctx.beginPath();
  ctx.moveTo(x - 23, y + 7);
  ctx.bezierCurveTo(x - 20, y - 24, x + 14, y - 27, x + 23, y - 2);
  ctx.bezierCurveTo(x + 12, y - 12, x - 8, y - 9, x - 23, y + 7);
  ctx.fill();
  ctx.strokeStyle = SKIN.light;
  ctx.lineWidth = 2.2;
  ctx.globalAlpha = 0.65;
  ctx.beginPath();
  ctx.moveTo(x - 20, y + 9);
  ctx.bezierCurveTo(x - 12, y + 21, x + 8, y + 22, x + 19, y + 11);
  ctx.moveTo(x - 27, y + 10);
  ctx.bezierCurveTo(x - 18, y + 29, x + 2, y + 32, x + 14, y + 25);
  ctx.moveTo(x - 33, y + 8);
  ctx.bezierCurveTo(x - 30, y + 18, x - 24, y + 26, x - 16, y + 30);
  ctx.stroke();
  ctx.globalAlpha = 1;
  // Soft moss on the nape. Long tufts would look like the spikes of a lizard.
  for (let i = 0; i < 60; i++) {
    const t = i / 59;
    const px = lerp(250, 452, t);
    const py =
      t < 0.55 ? lerp(-42, -56, t / 0.55) : lerp(-56, -106, (t - 0.55) / 0.45);
    ctx.fillStyle = i % 3 === 0 ? '#8fd488' : i % 2 ? '#4a9c62' : '#2f7a58';
    fillTuft(
      ctx,
      px + 5,
      py + 5,
      px - 4,
      py + 1,
      px - 15,
      py + 5 + 8 * noise(i),
      9
    );
  }
}

// ------------------------------------------------------------ Flippers

const FLIPPER_BOX: Box = { left: -50, top: -75, right: 325, bottom: 110 };
const PADDLE_BOX: Box = { left: -40, top: -50, right: 175, bottom: 65 };

/** It points to the right. The upper edge cuts through the current. */
function paintFlipper(ctx: Ctx): void {
  paintSkin(
    ctx,
    () => {
      ctx.moveTo(-40, -30);
      ctx.bezierCurveTo(0, -56, 60, -72, 118, -62);
      ctx.bezierCurveTo(200, -48, 280, 10, 316, 92);
      ctx.bezierCurveTo(262, 78, 210, 72, 160, 56);
      ctx.bezierCurveTo(112, 42, 70, 50, 20, 52);
      ctx.bezierCurveTo(-20, 54, -48, 20, -40, -30);
    },
    FLIPPER_BOX,
    18,
    0.95
  );
  ctx.strokeStyle = SKIN.light;
  ctx.globalAlpha = 0.75;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(30, 48);
  ctx.bezierCurveTo(90, 42, 130, 44, 162, 54);
  ctx.bezierCurveTo(210, 70, 262, 76, 310, 88);
  ctx.stroke();
  ctx.globalAlpha = 1;
}

function paintPaddle(ctx: Ctx): void {
  paintSkin(
    ctx,
    () => {
      ctx.moveTo(-34, -24);
      ctx.bezierCurveTo(10, -44, 70, -42, 112, -26);
      ctx.bezierCurveTo(150, -10, 170, 20, 162, 50);
      ctx.bezierCurveTo(130, 58, 90, 50, 60, 40);
      ctx.bezierCurveTo(20, 36, -30, 40, -34, -24);
    },
    PADDLE_BOX,
    15,
    0.95
  );
}

// --------------------------------------------------------------- Shell

const SHELL_BOX: Box = { left: -425, top: -400, right: 320, bottom: 95 };

/** -1 at the back edge of the shell, 1 at the front edge. */
const across = (x: number): number => clamp((x + 20) / 315, -1, 1);
const dome = (x: number): number => 6 - 158 * (1 - across(x) ** 2) ** 0.68;
const rimLine = (x: number): number => 12 + 34 * (1 - across(x) ** 2);

function paintShell(ctx: Ctx): void {
  // Tail and belly, behind the shell.
  paintSkin(
    ctx,
    () => {
      ctx.moveTo(-290, 0);
      ctx.bezierCurveTo(-340, 14, -385, 30, -418, 62);
      ctx.bezierCurveTo(-370, 62, -330, 62, -280, 60);
      ctx.bezierCurveTo(-140, 92, 120, 92, 270, 62);
      ctx.lineTo(290, 0);
      ctx.closePath();
    },
    { left: -425, top: -30, right: 300, bottom: 92 },
    18,
    0.6
  );

  const outline = (): void => {
    ctx.moveTo(-335, 6);
    for (let x = -335; x <= 295; x += 10) ctx.lineTo(x, dome(x));
    for (let x = 295; x >= -335; x -= 10) ctx.lineTo(x, rimLine(x));
    ctx.closePath();
  };
  ctx.save();
  ctx.beginPath();
  outline();
  const bark = ctx.createLinearGradient(0, -140, 0, 46);
  bark.addColorStop(0, '#8d5f62');
  bark.addColorStop(0.6, '#5d3c56');
  bark.addColorStop(1, '#2d1d3c');
  ctx.fillStyle = bark;
  ctx.fill();
  ctx.clip();
  // Big plates with one line for each age of the world.
  const seams = [-345, -238, -118, 6, 128, 230, 305];
  for (let i = 0; i < seams.length - 1; i++) {
    const from = seams[i] as number;
    const to = seams[i + 1] as number;
    const lean = (i - 2.5) * -9;
    const plate = (inset: number): void => {
      const middle = (from + to) / 2;
      const left = lerp(from, middle, inset);
      const right = lerp(to, middle, inset);
      const top = lerp(-150, -46, inset);
      const foot = lerp(26, -46, inset);
      ctx.beginPath();
      ctx.moveTo(left + lean, top);
      ctx.lineTo(right + lean, top);
      ctx.lineTo(right + 1, lerp(top, foot, 0.55));
      ctx.lineTo(right - lean * 0.4, foot);
      ctx.lineTo(left - lean * 0.4, foot);
      ctx.lineTo(left + 1, lerp(top, foot, 0.55));
      ctx.closePath();
    };
    for (let ring = 0; ring < 6; ring++) {
      plate(0.05 + ring * 0.14);
      ctx.fillStyle = ring % 2 ? '#c98f72' : '#2c1a3c';
      ctx.globalAlpha = 0.17;
      ctx.fill();
      ctx.strokeStyle = ring === 0 ? '#e8b98a' : '#d59a78';
      ctx.globalAlpha = ring === 0 ? 0.65 : 0.26;
      ctx.lineWidth = ring === 0 ? 3 : 1.6;
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
  ctx.restore();

  // The plates of the rim. Their points make the edge of the shell.
  const count = 17;
  for (let i = 0; i < count; i++) {
    const from = lerp(-340, 298, i / count);
    const to = lerp(-340, 298, (i + 1) / count);
    const middle = (from + to) / 2;
    const flare = (middle + 20) / 40;
    const plate = ctx.createLinearGradient(
      0,
      rimLine(middle) - 24,
      0,
      rimLine(middle) + 18
    );
    plate.addColorStop(0, '#d9a27c');
    plate.addColorStop(0.5, '#8d5866');
    plate.addColorStop(1, '#3b2348');
    ctx.fillStyle = plate;
    ctx.beginPath();
    ctx.moveTo(from + 1.5, rimLine(from) - 22);
    ctx.lineTo(to - 1.5, rimLine(to) - 22);
    ctx.lineTo(to + flare - 1, rimLine(to) + 6);
    ctx.quadraticCurveTo(
      middle + flare * 2,
      rimLine(middle) + 20,
      from + flare + 1,
      rimLine(from) + 6
    );
    ctx.closePath();
    ctx.fill();
  }
}

/** Moss that hangs from the ground over the plates. */
function paintMoss(ctx: Ctx): void {
  ctx.fillStyle = '#1f5a50';
  ctx.beginPath();
  ctx.moveTo(-322, dome(-322));
  for (let x = -322; x <= 284; x += 6) ctx.lineTo(x, dome(x) - 6);
  for (let x = 284; x >= -322; x -= 6) {
    const sag = 14 + 13 * Math.sin(x * 0.043) + 9 * Math.sin(x * 0.11 + 2);
    ctx.lineTo(x, dome(x) + Math.max(sag, 3));
  }
  ctx.fill();
  const colors = ['#2b7560', '#3f9468', '#1c5550', '#74c07c'];
  for (let i = 0; i < 190; i++) {
    const x = lerp(-318, 280, noise(i + 40));
    const depth = noise(i + 340);
    const y = dome(x) + 2 + depth * 20;
    const length = 10 + 30 * noise(i + 700) ** 3 + 6 * depth;
    ctx.fillStyle = colors[i % 4] as string;
    fillTuft(ctx, x, y, x + 1, y + length * 0.6, x - 2, y + length, 7);
  }
  // Moss in the gaps of the rim.
  for (let i = 0; i < 46; i++) {
    const x = lerp(-330, 288, noise(i + 90));
    const y = rimLine(x) - 22;
    ctx.fillStyle = colors[i % 4] as string;
    fillTuft(ctx, x, y, x, y + 8, x - 2, y + 10 + 14 * noise(i + 8), 8);
  }
}

// --------------------------------------------------- The world on top

const taper = (x: number): number => (1 - across(x) ** 2) ** 0.5;
const backHill = (x: number): number =>
  dome(x) - (62 + 26 * Math.sin(x * 0.017 + 0.6)) * taper(x);
const midHill = (x: number): number =>
  dome(x) - (34 + 20 * Math.sin(x * 0.024 + 2.4)) * taper(x);
const nearHill = (x: number): number =>
  dome(x) - (9 + 7 * Math.sin(x * 0.034 + 4)) * taper(x);

function paintPeak(
  ctx: Ctx,
  x: number,
  foot: number,
  half: number,
  top: number,
  seed: number
): void {
  const steps = 9;
  const side = (sign: number): Point[] =>
    fill(steps, i => {
      const t = i / (steps - 1);
      const crag = (noise(seed + i + sign * 20) - 0.5) * half * 0.16;
      return [
        x + sign * half * t ** 1.25 + (i ? crag : 0),
        lerp(top, foot, t),
      ] as const;
    });
  const left = side(-1);
  const right = side(1);
  const rock = ctx.createLinearGradient(0, top, 0, foot);
  rock.addColorStop(0, '#b79be0');
  rock.addColorStop(0.4, '#6d57a6');
  rock.addColorStop(1, '#2f4f78');
  ctx.fillStyle = rock;
  ctx.beginPath();
  for (const [px, py] of [...left].reverse()) ctx.lineTo(px, py);
  for (const [px, py] of right) ctx.lineTo(px, py);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = withAlpha('#1d1846', 0.5);
  ctx.beginPath();
  ctx.moveTo(x, top);
  for (const [px, py] of right) ctx.lineTo(px, py);
  for (let i = steps - 1; i > 0; i--) {
    const t = i / (steps - 1);
    ctx.lineTo(
      x + half * (0.16 * t + (i % 2 ? 0.12 : -0.08)),
      lerp(top, foot, t)
    );
  }
  ctx.fill();
  // Old snow, with a torn lower edge.
  ctx.fillStyle = withAlpha('#ffe6f6', 0.75);
  ctx.beginPath();
  ctx.moveTo(x, top);
  const snow = 0.3 * (foot - top);
  const reach = half * 0.2;
  ctx.lineTo(x + reach * 0.4, top + snow * 0.5);
  ctx.lineTo(x + reach * 0.1, top + snow * 0.6);
  ctx.lineTo(x - reach * 0.1, top + snow * 1.1);
  ctx.lineTo(x - reach * 0.45, top + snow * 0.7);
  ctx.lineTo(x - reach * 0.9, top + snow);
  ctx.closePath();
  ctx.fill();
}

function paintHill(
  ctx: Ctx,
  line: (x: number) => number,
  top: string,
  foot: string,
  highest: number
): void {
  const ground = ctx.createLinearGradient(0, highest, 0, highest + 130);
  ground.addColorStop(0, top);
  ground.addColorStop(1, foot);
  ctx.fillStyle = ground;
  ctx.beginPath();
  ctx.moveTo(-326, dome(-326) + 4);
  for (let x = -326; x <= 286; x += 6) ctx.lineTo(x, line(x));
  for (let x = 286; x >= -326; x -= 6) ctx.lineTo(x, dome(x) + 6);
  ctx.fill();
}

function paintPine(
  ctx: Ctx,
  x: number,
  y: number,
  size: number,
  dark: string,
  light: string
): void {
  for (let i = 0; i < 4; i++) {
    const foot = y - size * (0.1 + i * 0.21);
    const half = size * (0.29 - i * 0.055);
    const top = foot - size * 0.38;
    for (const [color, right] of [
      [dark, half],
      [light, -half * 0.12],
    ] as const) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(x, top);
      ctx.quadraticCurveTo(x - half * 0.35, foot - size * 0.1, x - half, foot);
      ctx.quadraticCurveTo(x, foot + size * 0.05, x + right, foot);
      ctx.quadraticCurveTo(x + right * 0.35, foot - size * 0.1, x, top);
      ctx.fill();
    }
  }
}

const LEAVES = [
  ['#1d5a50', '#3b9470', '#8fdc94'],
  ['#1b4c58', '#34808a', '#86d8c4'],
] as const;
const BLOSSOM = ['#7c3a78', '#d873b0', '#ffc6e6'] as const;

function paintTree(
  ctx: Ctx,
  x: number,
  y: number,
  size: number,
  colors: readonly [string, string, string],
  seed: number
): void {
  ctx.strokeStyle = '#38243c';
  ctx.lineWidth = size * 0.1;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(x + size * 0.05, y - size * 0.3, x, y - size * 0.55);
  ctx.moveTo(x, y - size * 0.3);
  ctx.lineTo(x + size * 0.22, y - size * 0.55);
  ctx.stroke();
  // Many small balls of leaves, so that also a huge crown is not a mushroom.
  const balls = size > 90 ? 46 : 11;
  colors.forEach((color, layer) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < balls; i++) {
      const angle = noise(seed + i) * TAU;
      const away = size * (0.36 - layer * 0.05) * noise(seed + i + 30) ** 0.6;
      const px = x + Math.cos(angle) * away * 1.3 - layer * size * 0.04;
      const py =
        y - size * 0.68 + Math.sin(angle) * away * 0.72 - layer * size * 0.06;
      const radius = (size * (0.17 - layer * 0.045)) / (balls > 20 ? 1.6 : 1);
      ctx.moveTo(px + radius, py);
      ctx.arc(px, py, radius, 0, TAU);
    }
    ctx.fill();
  });
}

function paintHouse(ctx: Ctx, x: number, y: number, size: number): void {
  const half = size / 2;
  ctx.fillStyle = '#d9b9a6';
  ctx.fillRect(x - half, y - size * 0.62, size, size * 0.66);
  ctx.fillStyle = withAlpha('#3b2348', 0.55);
  ctx.fillRect(x + half * 0.2, y - size * 0.62, half * 0.8, size * 0.66);
  ctx.fillStyle = '#7a2f5c';
  ctx.beginPath();
  ctx.moveTo(x - half * 1.35, y - size * 0.55);
  ctx.quadraticCurveTo(
    x - half * 0.5,
    y - size * 0.8,
    x - half * 0.3,
    y - size * 1.12
  );
  ctx.lineTo(x + half * 0.4, y - size * 1.12);
  ctx.quadraticCurveTo(
    x + half * 0.6,
    y - size * 0.8,
    x + half * 1.35,
    y - size * 0.55
  );
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#c65f8c';
  ctx.beginPath();
  ctx.moveTo(x - half * 1.35, y - size * 0.55);
  ctx.quadraticCurveTo(
    x - half * 0.5,
    y - size * 0.8,
    x - half * 0.3,
    y - size * 1.12
  );
  ctx.lineTo(x, y - size * 1.12);
  ctx.lineTo(x - half * 0.2, y - size * 0.55);
  ctx.closePath();
  ctx.fill();
}

const TEMPLE = { x: 118, size: 34, floors: 4 } as const;
const templeFoot = (): number => backHill(TEMPLE.x) + 8;
const floorTop = (floor: number): number =>
  templeFoot() - TEMPLE.size * 0.86 * (floor + 1);

function paintTemple(ctx: Ctx): void {
  const { x, size, floors } = TEMPLE;
  ctx.fillStyle = '#6f5a80';
  ctx.fillRect(x - size * 1.1, templeFoot() - 5, size * 2.2, 12);
  for (let floor = 0; floor < floors; floor++) {
    const half = size * (0.74 - floor * 0.13);
    const top = floorTop(floor);
    ctx.fillStyle = '#b0496a';
    ctx.fillRect(x - half, top, half * 2, size * 0.86);
    ctx.fillStyle = withAlpha('#2a1440', 0.5);
    ctx.fillRect(x + half * 0.35, top, half * 0.65, size * 0.86);
    const eave = half + size * 0.42;
    ctx.fillStyle = '#2c4a6e';
    ctx.beginPath();
    ctx.moveTo(x - eave, top + size * 0.02);
    ctx.quadraticCurveTo(
      x - half * 0.7,
      top,
      x - half * 0.55,
      top - size * 0.3
    );
    ctx.lineTo(x + half * 0.55, top - size * 0.3);
    ctx.quadraticCurveTo(x + half * 0.7, top, x + eave, top + size * 0.02);
    ctx.quadraticCurveTo(x, top + size * 0.26, x - eave, top + size * 0.02);
    ctx.fill();
    ctx.strokeStyle = '#8fd8d0';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x - eave, top + size * 0.02);
    ctx.quadraticCurveTo(
      x - half * 0.7,
      top,
      x - half * 0.55,
      top - size * 0.3
    );
    ctx.stroke();
  }
  ctx.strokeStyle = '#ffd98a';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(x, floorTop(floors - 1) - size * 0.28);
  ctx.lineTo(x, floorTop(floors - 1) - size * 0.95);
  ctx.stroke();
}

interface House {
  x: number;
  y: number;
  size: number;
  /** The first ones have light all the time. */
  late: boolean;
}

const HOUSES: readonly House[] = (
  [
    [28, 'mid', 24, false],
    [60, 'near', 28, false],
    [-6, 'near', 25, true],
    [94, 'near', 24, true],
    [172, 'mid', 22, true],
    [204, 'near', 24, false],
    [-88, 'mid', 21, true],
    [-228, 'near', 22, true],
  ] as const
).map(([x, line, size, late]) => ({
  x,
  y: (line === 'mid' ? midHill(x) : nearHill(x)) + 9,
  size,
  late,
}));

/** Where the river leaves the ground. */
const FALL = { x: -152, top: -128, bottom: 320, half: 46 } as const;

function paintRiver(ctx: Ctx): void {
  const water = ctx.createLinearGradient(0, -260, 0, -110);
  water.addColorStop(0, '#d8fbff');
  water.addColorStop(1, '#a6e6ee');
  ctx.fillStyle = water;
  ctx.beginPath();
  ctx.moveTo(-72, midHill(-72) - 8);
  ctx.bezierCurveTo(-96, -196, -70, -178, -112, -170);
  ctx.bezierCurveTo(-150, -164, -166, -150, FALL.x - 17, FALL.top + 6);
  ctx.lineTo(FALL.x + 17, FALL.top + 6);
  ctx.bezierCurveTo(-130, -152, -90, -156, -74, -168);
  ctx.bezierCurveTo(-52, -182, -74, -196, -64, midHill(-72) - 8);
  ctx.closePath();
  ctx.fill();
}

function paintForest(
  ctx: Ctx,
  line: (x: number) => number,
  count: number,
  size: number,
  drop: number,
  seed: number,
  free: (x: number) => boolean
): void {
  const trees = fill(count, i => {
    const x = lerp(-300, 262, (i + noise(seed + i)) / count);
    return { x, y: line(x) + 3 + drop * noise(seed + i + 50), i };
  }).sort((a, b) => a.y - line(a.x) - (b.y - line(b.x)));
  for (const { x, y, i } of trees) {
    if (!free(x)) continue;
    const kind = noise(seed + i * 3 + 11);
    const tall =
      size * (0.7 + 0.6 * noise(seed + i + 90)) * (0.55 + 0.45 * taper(x));
    if (kind < 0.5) {
      paintPine(
        ctx,
        x,
        y,
        tall * 1.3,
        '#143f46',
        kind < 0.25 ? '#2f7f68' : '#2a6c74'
      );
    } else if (kind < 0.76) {
      paintTree(ctx, x, y, tall, BLOSSOM, seed + i * 7);
    } else {
      paintTree(ctx, x, y, tall, LEAVES[i % 2 ? 1 : 0], seed + i * 7);
    }
  }
}

function paintWorld(ctx: Ctx): void {
  const beside = (x: number, spots: readonly number[], room: number): boolean =>
    spots.every(spot => Math.abs(x - spot) > room);
  paintPeak(ctx, -168, -120, 92, -268, 7);
  paintPeak(ctx, 34, -130, 108, -290, 23);
  paintPeak(ctx, -66, -130, 128, -386, 2);
  // A thin fall from the snow feeds the river.
  ctx.strokeStyle = withAlpha('#d8fbff', 0.85);
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(-76, -290);
  ctx.quadraticCurveTo(-84, -262, -74, -196);
  ctx.stroke();

  paintHill(ctx, backHill, '#3f7f86', '#1d4a5c', -250);
  paintForest(
    ctx,
    backHill,
    40,
    34,
    16,
    300,
    x => beside(x, [TEMPLE.x], 34) && beside(x, [-74], 9)
  );
  paintTemple(ctx);
  paintHill(ctx, midHill, '#469276', '#1d5a55', -210);
  paintForest(
    ctx,
    midHill,
    34,
    38,
    16,
    500,
    x => beside(x, [28, 172, -88], 20) && beside(x, [-76], 14)
  );
  paintMoss(ctx);
  paintHill(ctx, nearHill, '#62ab78', '#256a58', -165);
  paintRiver(ctx);
  for (const { x, y, size } of HOUSES) paintHouse(ctx, x, y, size);
  paintForest(
    ctx,
    nearHill,
    30,
    32,
    14,
    720,
    x =>
      beside(x, [60, -6, 94, 204, -228], 22) && Math.abs(x - FALL.x - 14) > 38
  );
  // A bridge for the people of the village.
  ctx.strokeStyle = '#f0b7a0';
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(-176, -142);
  ctx.quadraticCurveTo(-144, -172, -110, -148);
  ctx.moveTo(-176, -151);
  ctx.quadraticCurveTo(-144, -181, -110, -157);
  ctx.stroke();
}

/** The island of the turtle in the distance: one huge old tree. */
function paintIsland(ctx: Ctx): void {
  paintHill(ctx, midHill, '#469276', '#1d5a55', -210);
  paintForest(ctx, midHill, 16, 46, 10, 900, x => Math.abs(x + 20) > 60);
  ctx.fillStyle = '#4a3048';
  ctx.beginPath();
  ctx.moveTo(-64, -150);
  ctx.bezierCurveTo(-30, -180, -40, -230, -50, -290);
  ctx.lineTo(16, -290);
  ctx.bezierCurveTo(0, -230, 0, -180, 34, -150);
  ctx.fill();
  paintTree(ctx, -84, -172, 140, BLOSSOM, 61);
  paintTree(ctx, 54, -176, 130, BLOSSOM, 83);
  paintTree(ctx, -18, -180, 180, BLOSSOM, 41);
  paintMoss(ctx);
  paintHill(ctx, nearHill, '#62ab78', '#256a58', -165);
}

// -------------------------------------------------------- The whole kit

interface Kit {
  shell: Piece;
  head: Piece;
  flipper: Piece;
  farFlipper: Piece;
  paddle: Piece;
  farPaddle: Piece;
}

function createKit(
  unit: number,
  world: (ctx: Ctx) => void,
  haze?: string
): Kit {
  const finish: Finish = { rim: '#ffd0ee', rimAlpha: 0.7 };
  if (haze) Object.assign(finish, { haze, hazeAlpha: 0.42 });
  const shadow: Finish = { haze: '#141440', hazeAlpha: 0.6 };
  return {
    shell: createPiece(SHELL_BOX, unit, { ...finish, rimWidth: 2 }, ctx => {
      paintShell(ctx);
      world(ctx);
    }),
    head: createPiece(HEAD_BOX, unit, finish, paintHead),
    flipper: createPiece(FLIPPER_BOX, unit, finish, paintFlipper),
    farFlipper: createPiece(FLIPPER_BOX, unit * 0.7, shadow, paintFlipper),
    paddle: createPiece(PADDLE_BOX, unit, finish, paintPaddle),
    farPaddle: createPiece(PADDLE_BOX, unit * 0.7, shadow, paintPaddle),
  };
}

function drawLimb(
  ctx: Ctx,
  piece: Piece,
  x: number,
  y: number,
  angle: number,
  turn: number
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(1, turn);
  drawPiece(ctx, piece);
  ctx.restore();
}

/** @param beat the phase of the swim stroke, in radians. */
function drawTurtle(ctx: Ctx, kit: Kit, beat: number, blink: boolean): void {
  const stroke = Math.sin(beat);
  // The blade turns in the water between the pull and the way back.
  const turn = 0.86 + 0.14 * Math.cos(beat);
  drawLimb(
    ctx,
    kit.farFlipper,
    215,
    48,
    1.55 - 0.3 * Math.sin(beat - 0.5),
    turn
  );
  drawLimb(ctx, kit.farPaddle, -205, 52, 2.2 + 0.2 * Math.sin(beat + 2), 1);
  ctx.save();
  ctx.translate(NECK[0], NECK[1]);
  ctx.rotate(0.035 * Math.sin(beat * 0.5) - 0.03);
  ctx.translate(-NECK[0], -NECK[1]);
  drawPiece(ctx, kit.head);
  if (blink) {
    ctx.fillStyle = SKIN.mid;
    ctx.beginPath();
    ctx.ellipse(EYE[0] + 2, EYE[1] + 1, 18, 15, 0, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
  drawLimb(ctx, kit.paddle, -262, 46, 2.62 + 0.2 * Math.sin(beat + 1), 1);
  drawPiece(ctx, kit.shell);
  drawLimb(ctx, kit.flipper, 178, 62, 2.12 - 0.34 * stroke, turn);
}

// --------------------------------------------------------------- Babies

const BABY_BOX: Box = { left: -75, top: -52, right: 95, bottom: 34 };
const FIN_BOX: Box = { left: -10, top: -16, right: 66, bottom: 28 };

function paintBaby(ctx: Ctx): void {
  const skin = ctx.createLinearGradient(0, -30, 0, 24);
  skin.addColorStop(0, '#a8ecc0');
  skin.addColorStop(1, '#3a8c84');
  ctx.fillStyle = skin;
  ctx.beginPath();
  addBlob(ctx, [
    [30, -8],
    [48, -28],
    [70, -30],
    [86, -17],
    [90, -6, 1],
    [78, 2],
    [58, 5],
    [36, 14],
  ]);
  addBlob(ctx, [
    [-44, 0],
    [-72, 12, 1],
    [-44, 14],
  ]);
  addBlob(ctx, [
    [-52, 6],
    [0, 10],
    [48, 6],
    [30, 21],
    [-30, 20],
  ]);
  ctx.fill();
  const shell = ctx.createLinearGradient(0, -46, 0, 14);
  shell.addColorStop(0, '#f0a8c8');
  shell.addColorStop(0.5, '#a85a92');
  shell.addColorStop(1, '#4d2c66');
  ctx.fillStyle = shell;
  ctx.beginPath();
  ctx.moveTo(-60, 10);
  ctx.bezierCurveTo(-52, -30, -20, -46, 4, -44);
  ctx.bezierCurveTo(30, -42, 46, -20, 50, 4);
  ctx.bezierCurveTo(20, 18, -30, 20, -60, 10);
  ctx.fill();
  ctx.strokeStyle = '#ffd6ea';
  ctx.globalAlpha = 0.6;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-50, -2);
  ctx.quadraticCurveTo(0, 8, 46, -6);
  for (const [top, foot] of [
    [-22, -32],
    [0, 0],
    [20, 30],
  ] as const) {
    ctx.moveTo(top, -36 + Math.abs(top) * 0.2);
    ctx.lineTo(top * 0.8 - 8, -22);
    ctx.lineTo(foot, 1);
  }
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#0a1420';
  ctx.beginPath();
  ctx.ellipse(74, -17, 4.5, 5.5, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(75.5, -19, 1.7, 0, TAU);
  ctx.fill();
}

function paintFin(ctx: Ctx): void {
  const skin = ctx.createLinearGradient(0, -14, 0, 26);
  skin.addColorStop(0, '#9be4b8');
  skin.addColorStop(1, '#2f7c78');
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.moveTo(-6, -6);
  ctx.bezierCurveTo(14, -18, 48, -10, 62, 24);
  ctx.bezierCurveTo(40, 18, 14, 18, -2, 10);
  ctx.closePath();
  ctx.fill();
}

const BABIES = [
  { x: 0.2, y: 0.93, size: 0.92, phase: 0 },
  { x: 0.46, y: 0.965, size: 0.76, phase: 2.1 },
  { x: 0.68, y: 0.925, size: 0.84, phase: 4 },
  { x: 0.87, y: 0.958, size: 0.7, phase: 5.2 },
] as const;

// ------------------------------------------------------- Sky and small

/** Gas with torn edges and dark lanes. */
function createMist(color: string, edge: string, seed: number): Sprite {
  const size = 384;
  return paintCanvas(size, size, ctx => {
    ctx.globalCompositeOperation = 'lighter';
    const puffs = [createGlow(color, 64), createGlow(edge, 64)] as const;
    for (let i = 0; i < 120; i++) {
      const t = noise(seed + i);
      const x = lerp(-1, 1, t);
      // Two waves that cross: long banks of mist with gaps.
      const wave = Math.sin(x * 3.4 + seed) * 0.3 + Math.sin(x * 7 + i) * 0.16;
      const puff = lerp(36, 130, noise(seed + i + 120)) * (1.1 - x * x * 0.7);
      ctx.globalAlpha = 0.17 * (1 - x * x * 0.6);
      drawCentred(
        ctx,
        puffs[i % 4 === 0 ? 1 : 0],
        size / 2 + x * size * 0.34,
        size / 2 + wave * size * 0.5,
        puff,
        puff * 0.8
      );
    }
    const hole = createGlow('#000000', 64);
    ctx.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 16; i++) {
      const wide = lerp(40, 110, noise(seed + i + 300));
      ctx.globalAlpha = 0.5;
      drawCentred(
        ctx,
        hole,
        size * lerp(0.15, 0.85, noise(seed + i + 330)),
        size * lerp(0.25, 0.75, noise(seed + i + 360)),
        wide,
        wide * 0.45
      );
    }
  });
}

function createCloud(): Sprite {
  return paintCanvas(256, 64, ctx => {
    const puff = createGlow('#e9d8ff', 64);
    for (let i = 0; i < 22; i++) {
      const t = i / 21;
      ctx.globalAlpha = 0.3;
      const size = 20 + 34 * Math.sin(Math.PI * t) * noise(i + 4);
      drawCentred(
        ctx,
        puff,
        lerp(26, 230, t),
        36 - size * 0.12,
        size * 1.9,
        size
      );
    }
  });
}

function createPetal(blossom: boolean): Sprite {
  return paintCanvas(48, 48, ctx => {
    ctx.translate(24, 24);
    const count = blossom ? 5 : 1;
    // Thin petals: a full flower would be round, like a target.
    const half = blossom ? 8 : 13;
    for (let i = 0; i < count; i++) {
      ctx.save();
      ctx.rotate((i / count) * TAU);
      const tint = ctx.createLinearGradient(0, 0, 0, -21);
      tint.addColorStop(0, '#f07ab8');
      tint.addColorStop(1, '#ffe0f2');
      ctx.fillStyle = tint;
      if (!blossom) ctx.translate(0, 11);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(-half, -8, -half * 0.8, -21, -3, -21);
      ctx.lineTo(0, -17);
      ctx.lineTo(3, -21);
      ctx.bezierCurveTo(half * 0.8, -21, half, -8, 0, 0);
      ctx.fill();
      ctx.restore();
    }
  });
}

/** Two equal halves, one over the other, so that it can scroll for ever. */
const WATER_LOOP = 160;
function createWater(): Sprite {
  return paintCanvas(64, WATER_LOOP * 2, ctx => {
    ctx.fillStyle = withAlpha('#6fc4dc', 0.6);
    ctx.fillRect(0, 0, 64, WATER_LOOP * 2);
    ctx.lineCap = 'round';
    for (let i = 0; i < 70; i++) {
      const x = noise(i) * 64;
      const y = noise(i + 100) * WATER_LOOP;
      const length = 20 + 60 * noise(i + 200);
      ctx.strokeStyle = i % 4 ? '#e8fdff' : '#3f8cb8';
      ctx.globalAlpha = 0.2 + 0.45 * noise(i + 300);
      ctx.lineWidth = 1 + 2.4 * noise(i + 400);
      ctx.beginPath();
      for (const shift of [-WATER_LOOP, 0, WATER_LOOP]) {
        ctx.moveTo(x, y + shift);
        ctx.lineTo(x, y + shift + length);
      }
      ctx.stroke();
    }
  });
}

const FALL_WIDTH = 92;
const FALL_HEIGHT = 224;

function createFallMask(): Sprite {
  const halfAt = (t: number): number => 17 + 27 * t ** 0.8;
  return paintCanvas(FALL_WIDTH, FALL_HEIGHT, ctx => {
    const fade = ctx.createLinearGradient(0, 0, 0, FALL_HEIGHT);
    fade.addColorStop(0, withAlpha('#ffffff', 1));
    fade.addColorStop(0.45, withAlpha('#ffffff', 0.85));
    fade.addColorStop(0.75, withAlpha('#ffffff', 0.35));
    fade.addColorStop(1, withAlpha('#ffffff', 0));
    ctx.fillStyle = fade;
    const middle = FALL_WIDTH / 2;
    for (let layer = 0; layer < 4; layer++) {
      const inset = 1 - layer * 0.09;
      ctx.globalAlpha = 0.45;
      ctx.beginPath();
      for (let y = 0; y <= FALL_HEIGHT; y += 8) {
        ctx.lineTo(middle - halfAt(y / FALL_HEIGHT) * inset, y);
      }
      for (let y = FALL_HEIGHT; y >= 0; y -= 8) {
        ctx.lineTo(middle + halfAt(y / FALL_HEIGHT) * inset, y);
      }
      ctx.fill();
    }
  });
}

function createTrail(): Sprite {
  return paintCanvas(256, 32, ctx => {
    for (let x = 0; x < 256; x++) {
      const t = x / 255;
      const half = 1 + 11 * Math.sin(Math.PI * Math.min(t * 0.62, 1)) * t;
      ctx.fillStyle = t < 0.5 ? '#ffb3e6' : '#a8ffd0';
      ctx.globalAlpha = 0.34 * t * t;
      ctx.fillRect(x, 16 - half, 1, half * 2);
      ctx.fillRect(x, 16 - half * 0.45, 1, half * 0.9);
    }
  });
}

const MIST = [
  { paint: 0, x: 0.15, y: 0.14, wide: 1.9, tall: 0.62, alpha: 0.75 },
  { paint: 2, x: 0.9, y: 0.3, wide: 1.6, tall: 0.5, alpha: 0.55 },
  { paint: 1, x: 0.7, y: 0.62, wide: 2, tall: 0.6, alpha: 0.75 },
  { paint: 0, x: 0.15, y: 0.72, wide: 1.9, tall: 0.6, alpha: 0.85 },
  { paint: 2, x: 0.75, y: 0.96, wide: 1.9, tall: 0.45, alpha: 0.6 },
] as const;

const STAR_LAYERS = 3;
const MAX_PETALS = 30;
const BIRDS = 11;
const ENTRANCE_SECONDS = 4;

/** Stage 14: a turtle so old that a whole world grows on its back. */
export const createWorldTurtle: SceneFactory = palette => {
  const mists = [
    createMist('#5a2bb0', '#a04ad0', 1),
    createMist('#7a2a8c', '#e070b8', 2),
    createMist('#12806a', '#5ad8a8', 3),
  ];
  const cloud = createCloud();
  const petals = [createPetal(false), createPetal(true)] as const;
  const water = createWater();
  const fallMask = createFallMask();
  const fall = paintCanvas(FALL_WIDTH, FALL_HEIGHT, () => {});
  const fallCtx = fall.getContext('2d');
  const trail = createTrail();
  const warm = createGlow('#ffc36a', 64);
  const shade = createGlow('#05030f', 128);
  const jade = createTwinkle(palette.accent);
  const white = createTwinkle('#d8ccff');

  const stars = fill(190, i => ({
    x: Math.random(),
    y: Math.random(),
    layer: i % STAR_LAYERS,
  }));
  const flakes = fill(MAX_PETALS, i => ({
    x: Math.random(),
    y: Math.random(),
    size: random(0.6, 1.25),
    pace: random(0.6, 1.4),
    phase: random(0, TAU),
    blossom: i % 6 === 0,
  }));

  let unit = 1;
  let bakedUnit = 0;
  let bakedMin = 0;
  let petalCount = MAX_PETALS;
  let kit: Kit | null = null;
  let farKit: Kit | null = null;
  let baby: Piece | null = null;
  let fin: Piece | null = null;
  let babyUnit = 1;
  let age = 0;
  let lastTime = -1;

  function drawSky(ctx: Ctx, frame: SceneFrame): void {
    const { width, height, time, alpha, energy } = frame;
    ctx.globalCompositeOperation = 'lighter';
    MIST.forEach((mist, i) => {
      const sprite = mists[mist.paint];
      if (!sprite) return;
      const breath = 1 + 0.06 * Math.sin(time * 0.23 + i * 1.7);
      setAlpha(ctx, mist.alpha * (1 + 0.25 * energy) * alpha);
      drawCentred(
        ctx,
        sprite,
        (mist.x + 0.05 * Math.sin(time * 0.09 + i * 2)) * width,
        (mist.y + 0.012 * Math.cos(time * 0.13 + i)) * height,
        mist.wide * Math.max(width, height * 0.6) * breath,
        mist.tall * height * breath
      );
    });
    // The stars pass from right to left: this is how the turtle moves on.
    for (let layer = 0; layer < STAR_LAYERS; layer++) {
      const size = 0.9 + layer * 0.55;
      ctx.fillStyle = layer === 1 ? '#ffd6f2' : '#e6e4ff';
      setAlpha(ctx, (0.68 + 0.2 * Math.sin(time * 0.9 + layer * 2)) * alpha);
      for (const star of stars) {
        if (star.layer !== layer) continue;
        const x = fract(star.x - time * 0.0035 * (layer + 1)) * width;
        ctx.fillRect(x, star.y * height, size, size);
      }
    }
    for (let i = 0; i < 9; i++) {
      const star = stars[i];
      if (!star) break;
      const shine = Math.max(Math.sin(time * 0.7 + i * 2.3), 0) ** 3;
      const x = fract(star.x - time * 0.0035 * (star.layer + 1)) * width;
      setAlpha(ctx, 0.75 * shine * alpha);
      drawCentred(ctx, white, x, star.y * height * 0.7, 13);
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  function drawFall(ctx: Ctx, time: number): void {
    if (!fallCtx) return;
    const shift = fract(time * 0.42) * WATER_LOOP;
    fallCtx.globalCompositeOperation = 'copy';
    fallCtx.drawImage(
      water,
      0,
      WATER_LOOP - shift,
      64,
      WATER_LOOP,
      0,
      0,
      FALL_WIDTH,
      FALL_HEIGHT
    );
    fallCtx.globalCompositeOperation = 'destination-in';
    fallCtx.drawImage(fallMask, 0, 0);
    ctx.drawImage(
      fall,
      FALL.x - FALL.half,
      FALL.top,
      FALL.half * 2,
      FALL.bottom - FALL.top
    );
  }

  /** The water turns into stars below the shell. */
  function drawSparks(ctx: Ctx, time: number, alpha: number): void {
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 12; i++) {
      const way = fract(time * 0.11 + noise(i));
      const spread = (noise(i + 20) - 0.5) * (60 + 110 * way);
      setAlpha(ctx, 0.85 * Math.sin(Math.PI * way) * alpha);
      drawCentred(
        ctx,
        jade,
        FALL.x + spread - 26 * way,
        lerp(110, 370, way),
        lerp(34, 14, noise(i + 40))
      );
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  function drawLights(ctx: Ctx, frame: SceneFrame, alpha: number): void {
    const { time, crowd } = frame;
    const evening = arrive(crowd, 0.33);
    const flicker = (i: number): number =>
      0.88 + 0.12 * Math.sin(time * 2.1 + i * 1.9);
    ctx.fillStyle = '#ffdc8c';
    for (const late of [false, true]) {
      const lit = late ? evening : 1;
      if (lit <= 0) continue;
      setAlpha(ctx, lit * alpha);
      ctx.beginPath();
      for (const house of HOUSES) {
        if (house.late !== late) continue;
        const pane = house.size * 0.2;
        ctx.rect(
          house.x - pane * 1.7,
          house.y - house.size * 0.42,
          pane,
          pane * 1.3
        );
        ctx.rect(
          house.x + pane * 0.9,
          house.y - house.size * 0.42,
          pane,
          pane * 1.3
        );
      }
      for (let floor = 0; floor < TEMPLE.floors; floor++) {
        if (floor > 0 !== late) continue;
        const y = floorTop(floor) + TEMPLE.size * 0.36;
        for (const side of [-1, 0, 1]) {
          ctx.rect(TEMPLE.x + side * (11 - floor * 2) - 2.5, y, 5, 11);
        }
      }
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'lighter';
    HOUSES.forEach((house, i) => {
      const lit = house.late ? evening : 0.8 + 0.2 * evening;
      if (lit <= 0) return;
      setAlpha(ctx, 0.5 * lit * flicker(i) * alpha);
      drawCentred(
        ctx,
        warm,
        house.x,
        house.y - house.size * 0.3,
        house.size * 3
      );
    });
    setAlpha(ctx, (0.2 + 0.32 * evening) * flicker(9) * alpha);
    drawCentred(ctx, warm, TEMPLE.x, floorTop(1), 130, 190);
    ctx.globalCompositeOperation = 'source-over';
  }

  /** Slow small clouds show how high the mountain is. */
  function drawClouds(ctx: Ctx, time: number, alpha: number): void {
    for (let i = 0; i < 4; i++) {
      const way = fract(time * (0.011 + i * 0.002) + i * 0.27);
      setAlpha(ctx, 0.5 * Math.sin(Math.PI * way) * alpha);
      drawCentred(
        ctx,
        cloud,
        lerp(250, -330, way),
        -205 - (i % 3) * 44,
        170 - i * 18,
        40 - i * 4
      );
    }
  }

  function drawBirds(ctx: Ctx, frame: SceneFrame, alpha: number): void {
    const { time, crowd } = frame;
    const shown = arrive(crowd, 0.33);
    if (shown <= 0) return;
    ctx.strokeStyle = '#fff0fa';
    ctx.lineCap = 'round';
    ctx.lineWidth = 3;
    setAlpha(ctx, 0.9 * shown * alpha);
    ctx.beginPath();
    for (let i = 0; i < BIRDS; i++) {
      const flock = i < 7 ? 0 : 1;
      const at = time * (flock ? -0.2 : 0.26) + i * 0.24 + flock * 2.6;
      const near = Math.sin(at);
      const x = (flock ? 60 : -40) + Math.cos(at) * (190 + (i % 3) * 22);
      const y = -300 - flock * 44 + near * 34 + noise(i) * 34;
      const size = 11 + 3 * near + 4 * noise(i + 9);
      const flap = Math.sin(time * 5.5 + i * 1.3) * size * 0.55;
      ctx.moveTo(x - size, y - flap);
      ctx.quadraticCurveTo(x - size * 0.45, y - size * 0.35 - flap * 0.3, x, y);
      ctx.quadraticCurveTo(
        x + size * 0.45,
        y - size * 0.35 - flap * 0.3,
        x + size,
        y - flap
      );
    }
    ctx.stroke();
  }

  function drawFarTurtle(ctx: Ctx, frame: SceneFrame): void {
    const { width, height, time, alpha, crowd } = frame;
    const shown = arrive(crowd, 0.67);
    if (shown <= 0) return;
    const size = unit * 0.36;
    farKit ??= createKit(size, paintIsland, '#4a3a8c');
    ctx.save();
    ctx.translate(
      width * (0.34 + 0.13 * Math.sin(time * 0.045 + 0.4)),
      height * 0.185 + Math.sin(time * 0.4) * 4
    );
    // It swims the other way, so it never looks like a copy.
    ctx.scale(-size, size);
    ctx.rotate(-0.05);
    setAlpha(ctx, solid(alpha) * shown);
    drawTurtle(ctx, farKit, time * 0.7 + 2, false);
    ctx.restore();
  }

  function drawMainTurtle(ctx: Ctx, frame: SceneFrame): void {
    const { width, height, time, alpha, reducedMotion } = frame;
    if (!kit) return;
    const way = reducedMotion ? 1 : clamp(age / ENTRANCE_SECONDS, 0, 1);
    const late = (1 - way) ** 3;
    const strength = solid(alpha);
    ctx.save();
    ctx.translate(
      width * 0.5 - 78 * unit - late * (width * 0.5 + 520 * unit),
      height * 0.785 + (Math.sin(time * 0.35) * 9 + late * 90) * unit
    );
    ctx.scale(unit, unit);
    ctx.rotate(0.014 * Math.sin(time * 0.35 - 1) - 0.12 * late);
    setAlpha(ctx, strength);
    drawTurtle(ctx, kit, time * 0.55, fract(time / 7) > 0.965);
    setAlpha(ctx, strength);
    drawFall(ctx, time);
    drawSparks(ctx, time, alpha);
    drawLights(ctx, frame, alpha);
    drawClouds(ctx, time, alpha);
    drawBirds(ctx, frame, alpha);
    ctx.restore();
  }

  function drawBabies(ctx: Ctx, frame: SceneFrame): void {
    const { width, height, time, alpha, crowd } = frame;
    const shown = arrive(crowd, 1);
    if (shown <= 0) return;
    baby ??= createPiece(
      BABY_BOX,
      babyUnit,
      { rim: '#ffffff', rimAlpha: 0.5, rimWidth: 2 },
      paintBaby
    );
    fin ??= createPiece(FIN_BOX, babyUnit, {}, paintFin);
    for (const { x, y, size, phase } of BABIES) {
      const scale = babyUnit * size;
      const wave = time * 0.8 + phase;
      ctx.save();
      ctx.translate(
        (x + 0.03 * Math.sin(time * 0.31 + phase)) * width,
        y * height + Math.sin(wave) * 7 * scale
      );
      ctx.rotate(0.12 * Math.cos(wave));
      ctx.scale(scale, scale);
      ctx.globalCompositeOperation = 'lighter';
      setAlpha(ctx, 0.75 * shown * alpha);
      ctx.drawImage(trail, -250, -16, 220, 34);
      for (let i = 0; i < 3; i++) {
        const back = fract(time * 0.4 + i / 3 + phase);
        setAlpha(ctx, 0.8 * (1 - back) * shown * alpha);
        drawCentred(
          ctx,
          jade,
          -60 - 170 * back,
          Math.sin(i * 4 + phase) * 12,
          26
        );
      }
      ctx.globalCompositeOperation = 'source-over';
      setAlpha(ctx, solid(alpha) * shown);
      const flap = Math.sin(time * 3 + phase);
      drawLimb(ctx, fin, 30, 6, 1.2 + 0.5 * flap, 0.8);
      drawPiece(ctx, baby);
      drawLimb(ctx, fin, 22, 8, 1.9 - 0.6 * flap, 1);
      ctx.save();
      ctx.scale(0.55, 0.55);
      drawLimb(ctx, fin, -68, 22, 2.5 + 0.3 * flap, 1);
      ctx.restore();
      ctx.restore();
    }
  }

  function drawPetals(ctx: Ctx, frame: SceneFrame): void {
    const { width, height, time, alpha } = frame;
    const base = clamp(babyUnit * 32, 11, 26);
    for (let i = 0; i < petalCount; i++) {
      const flake = flakes[i];
      if (!flake) break;
      const { pace, phase, size } = flake;
      const x = fract(flake.x - time * 0.016 * pace) * (width + 60) - 30;
      const y =
        fract(flake.y + time * 0.009 * pace) * (height + 40) -
        20 +
        Math.sin(time * 0.6 + phase) * 12;
      const wide = base * size;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(phase + time * 0.35 * pace);
      setAlpha(ctx, (flake.blossom ? 0.9 : 0.8) * alpha);
      // It turns in the air, but it is never a thin line.
      const flip = 0.62 + 0.38 * Math.sin(time * 0.9 * pace + phase);
      drawCentred(ctx, petals[flake.blossom ? 1 : 0], 0, 0, wide, wide * flip);
      ctx.restore();
    }
  }

  return {
    resize(width, height) {
      petalCount = countForArea(width, height, 16_000, 14, MAX_PETALS);
      unit = Math.min(width / 1000, (height * 0.46) / 620);
      const minSide = Math.min(width, height);
      babyUnit = clamp(minSide / 900, 0.36, 0.95);
      // The bar of a phone browser changes the height only: keep the pictures.
      if (
        Math.abs(unit / (bakedUnit || 1) - 1) < 0.02 &&
        minSide === bakedMin
      ) {
        return;
      }
      bakedUnit = unit;
      bakedMin = minSide;
      kit = createKit(unit, paintWorld);
      farKit = null;
      baby = null;
      fin = null;
    },
    update({ dt, time }) {
      // The clock went on without this scene: a new visit, a new entrance.
      if (time - lastTime > dt + 0.5) age = 0;
      lastTime = time;
      age += dt;
    },
    draw(ctx, frame) {
      const { width, height, alpha } = frame;
      drawSky(ctx, frame);
      setAlpha(ctx, 0.45 * alpha);
      drawCentred(
        ctx,
        shade,
        width / 2,
        height * 0.47,
        width * 1.3,
        height * 0.5
      );
      drawFarTurtle(ctx, frame);
      drawMainTurtle(ctx, frame);
      drawBabies(ctx, frame);
      drawPetals(ctx, frame);
    },
  };
};
