import {
  cacheGradient,
  createGlow,
  createTwinkle,
  drawCentred,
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
import { withAlpha } from '../palette';
import type { SceneFactory, SceneFrame } from '../types';
import { fillTuft, paintPicture } from './finaleShared';

type Ctx = CanvasRenderingContext2D;

// The unicorn. One unit is about 1% of the length of its body.
const BOX = { width: 262, height: 192, originX: 146, originY: 106 } as const;
const SPRITE_SCALE = 2.2;
const POSES = 20;
const STRIDE_SECONDS = 0.66;
/** From the middle of the body to the ground. */
const GROUND = 62;
const HORN_TIP = { x: 107, y: -86 } as const;

const COAT = {
  light: '#f4eeff',
  mid: '#cdbcfb',
  shade: '#7f68cf',
  far: '#6552b4',
  hoof: '#3a2a78',
} as const;
const MANE = ['#5b8df0', '#8a6cf5', '#6fd6f2', '#d37be8', '#a9f0ff'] as const;
const RAINBOW = [
  '#ff7a9c',
  '#ffb27a',
  '#ffe98a',
  '#8df5b0',
  '#7dd3ff',
  '#b79bff',
] as const;

interface Joint {
  x: number;
  y: number;
}

function fillLimb(ctx: Ctx, joints: Joint[], widths: readonly number[]): void {
  for (let i = 0; i < joints.length - 1; i++) {
    const a = joints[i] as Joint;
    const b = joints[i + 1] as Joint;
    const from = (widths[i] ?? 1) / 2;
    const to = (widths[i + 1] ?? 1) / 2;
    const angle = Math.atan2(b.y - a.y, b.x - a.x);
    // One outline with round ends, so that the joints stay soft.
    ctx.beginPath();
    ctx.arc(a.x, a.y, from, angle + Math.PI / 2, angle - Math.PI / 2);
    ctx.arc(b.x, b.y, to, angle - Math.PI / 2, angle + Math.PI / 2);
    ctx.closePath();
    ctx.fill();
  }
}

/** Angles are from straight down; a plus is forward. */
function chain(
  x: number,
  y: number,
  parts: readonly (readonly [length: number, angle: number])[]
): Joint[] {
  const joints = [{ x, y }];
  for (const [length, angle] of parts) {
    x += Math.sin(angle) * length;
    y += Math.cos(angle) * length;
    joints.push({ x, y });
  }
  return joints;
}

function drawHoof(ctx: Ctx, joints: Joint[], color: string): void {
  const top = joints[joints.length - 2] as Joint;
  const end = joints[joints.length - 1] as Joint;
  // Long hair over the hoof.
  for (const spread of [-5, 0, 5]) {
    fillTuft(
      ctx,
      top.x,
      top.y,
      lerp(top.x, end.x, 0.5) - 3,
      lerp(top.y, end.y, 0.5) + spread * 0.5,
      end.x - 8,
      end.y + spread,
      6
    );
  }
  ctx.save();
  ctx.translate(end.x, end.y);
  ctx.rotate(Math.atan2(end.y - top.y, end.x - top.x) - Math.PI / 2);
  ctx.beginPath();
  ctx.moveTo(-3, -3);
  ctx.lineTo(3.4, -3);
  ctx.lineTo(5.6, 4);
  ctx.lineTo(-4.4, 4);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

function drawFrontLeg(ctx: Ctx, x: number, phase: number): void {
  const p = fract(phase);
  const swing = 0.12 + 0.95 * Math.cos(p * TAU);
  // The leg folds only while it comes forward.
  const fold = p > 0.5 ? Math.sin((p - 0.5) * TAU) : 0;
  const cannon = swing - 0.08 - 1.55 * fold;
  const joints = chain(x, 6, [
    [30, swing],
    [22, cannon],
    [10, cannon - 0.25 - 0.5 * fold + 0.5 * Math.max(swing, 0)],
  ]);
  fillLimb(ctx, joints, [21, 9.5, 5.6, 6]);
  drawHoof(ctx, joints, COAT.hoof);
}

function drawHindLeg(ctx: Ctx, x: number, phase: number): void {
  const p = fract(phase);
  const swing = 0.3 + 0.78 * Math.cos(p * TAU);
  const fold = p > 0.5 ? Math.sin((p - 0.5) * TAU) : 0;
  const gaskin = swing - 0.62 - 0.75 * fold;
  const cannon = gaskin + 0.42 + 0.35 * fold;
  const joints = chain(x, -3, [
    [22, swing],
    [23, gaskin],
    [20, cannon],
    [9, cannon - 0.2 - 0.5 * fold + 0.45 * Math.max(swing, 0)],
  ]);
  fillLimb(ctx, joints, [31, 21, 9.5, 5.8, 6]);
  drawHoof(ctx, joints, COAT.hoof);
}

/** Locks of hair that wave once or twice in a stride, so the loop has no jump. */
function drawHair(ctx: Ctx, turn: number): void {
  for (let i = 0; i < 9; i++) {
    const t = i / 8;
    const wave = Math.sin(turn * TAU - i * 0.55);
    const late = Math.sin(turn * TAU - i * 0.55 - 1.3);
    ctx.fillStyle = MANE[i % MANE.length] as string;
    const length = 62 + 10 * Math.sin(i * 2.4);
    fillTuft(
      ctx,
      -44,
      -14 + t * 5,
      -44 - length * 0.5,
      -34 + t * 26 + wave * 7,
      -46 - length * 1.35,
      -24 + t * 46 + late * 13,
      13
    );
  }
}

function drawMane(ctx: Ctx, turn: number): void {
  for (let i = 0; i < 12; i++) {
    const t = i / 11;
    // From the withers up to the top of the head.
    const x = lerp(24, 67, t) - 4 * Math.sin(t * Math.PI);
    const y = lerp(-20, -58, t) - 5 * Math.sin(t * Math.PI);
    const wave = Math.sin(turn * TAU - i * 0.7);
    const late = Math.sin(turn * TAU - i * 0.7 - 1.2);
    const length = 38 + 9 * Math.sin(i * 1.9);
    ctx.fillStyle = MANE[(i * 2) % MANE.length] as string;
    fillTuft(
      ctx,
      x + 2,
      y + 3,
      x - length * 0.5,
      y - 9 + wave * 5,
      x - length * 1.15,
      y + 7 + late * 9,
      12
    );
  }
}

function pathTrunk(ctx: Ctx): void {
  ctx.beginPath();
  ctx.moveTo(26, -21);
  ctx.bezierCurveTo(12, -16, -8, -15, -22, -20);
  ctx.bezierCurveTo(-36, -24, -48, -17, -49, -5);
  ctx.bezierCurveTo(-50, 8, -40, 15, -28, 13);
  ctx.bezierCurveTo(-14, 11, 4, 20, 22, 20);
  ctx.bezierCurveTo(38, 20, 49, 12, 49, 0);
  ctx.bezierCurveTo(49, -12, 40, -20, 26, -21);
  ctx.closePath();
}

function pathNeckAndHead(ctx: Ctx): void {
  ctx.beginPath();
  ctx.moveTo(16, -18);
  // Crest of the neck.
  ctx.bezierCurveTo(32, -26, 40, -58, 64, -62);
  // Forehead, nose, muzzle.
  ctx.bezierCurveTo(72, -63, 77, -58, 81, -52);
  ctx.bezierCurveTo(87, -44, 94, -38, 99, -32);
  ctx.bezierCurveTo(103, -27, 101, -21, 95, -21);
  ctx.bezierCurveTo(90, -20, 87, -23, 83, -26);
  // Jaw and the round cheek.
  ctx.bezierCurveTo(78, -28, 74, -28, 70, -31);
  ctx.bezierCurveTo(63, -30, 60, -22, 56, -12);
  ctx.bezierCurveTo(54, -2, 52, 6, 44, 12);
  ctx.bezierCurveTo(30, 14, 16, 0, 16, -18);
  ctx.closePath();
}

function drawUnicorn(ctx: Ctx, turn: number): void {
  ctx.fillStyle = COAT.far;
  drawFrontLeg(ctx, 36, turn + 0.4);
  ctx.fillStyle = COAT.far;
  drawHindLeg(ctx, -32, turn + 0.88);

  // The body rocks: the front goes up when the hind legs push.
  ctx.save();
  ctx.rotate(0.055 * Math.sin(turn * TAU + 0.6));
  drawHair(ctx, turn);

  const coat = ctx.createLinearGradient(0, -60, 0, 66);
  coat.addColorStop(0, COAT.light);
  coat.addColorStop(0.55, COAT.mid);
  coat.addColorStop(1, COAT.shade);
  ctx.fillStyle = coat;
  drawHindLeg(ctx, -34, turn);
  ctx.fillStyle = coat;
  drawFrontLeg(ctx, 33, turn + 0.52);

  ctx.save();
  ctx.translate(24, -10);
  ctx.rotate(0.07 * Math.sin(turn * TAU + 2.4));
  ctx.translate(-24, 10);

  ctx.fillStyle = COAT.mid;
  fillTuft(ctx, 65, -58, 62, -70, 66, -78, 8);

  const horn = ctx.createLinearGradient(78, -56, HORN_TIP.x, HORN_TIP.y);
  horn.addColorStop(0, '#d9a8ff');
  horn.addColorStop(1, '#f2ffff');
  ctx.fillStyle = horn;
  ctx.beginPath();
  ctx.moveTo(74, -60);
  ctx.lineTo(HORN_TIP.x, HORN_TIP.y);
  ctx.lineTo(80, -53);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#8f6ad8';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 1; i < 5; i++) {
    const t = i / 5.5;
    const half = 3.4 * (1 - t);
    const x = lerp(77, HORN_TIP.x, t);
    const y = lerp(-56, HORN_TIP.y, t);
    ctx.moveTo(x - half, y - half * 0.4);
    ctx.lineTo(x + half * 0.9, y + half * 1.1);
  }
  ctx.stroke();

  ctx.fillStyle = coat;
  pathNeckAndHead(ctx);
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = coat;
  pathTrunk(ctx);
  ctx.fill();
  // Soft fur on the chest.
  ctx.fillStyle = coat;
  for (let i = 0; i < 5; i++) {
    fillTuft(
      ctx,
      44 - i * 2,
      i * 4 - 6,
      48,
      i * 4 + 3,
      45 - i * 5,
      12 + i * 3,
      8
    );
  }

  ctx.save();
  ctx.translate(24, -10);
  ctx.rotate(0.07 * Math.sin(turn * TAU + 2.4));
  ctx.translate(-24, 10);
  drawMane(ctx, turn);
  ctx.fillStyle = COAT.light;
  fillTuft(ctx, 69, -58, 68, -70, 73, -78, 8);
  // The forelock blows back over the ear.
  ctx.fillStyle = MANE[4];
  fillTuft(ctx, 73, -60, 62, -72, 46, -68, 9);
  // A closed eye with lashes: calm, and it does not look at the player.
  ctx.strokeStyle = '#3a2470';
  ctx.lineWidth = 1.7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(74, -48);
  ctx.quadraticCurveTo(77, -44.5, 81, -46);
  ctx.moveTo(75, -46.6);
  ctx.lineTo(73.4, -44.6);
  ctx.stroke();
  ctx.fillStyle = COAT.shade;
  ctx.beginPath();
  ctx.arc(96.5, -28, 1.3, 0, TAU);
  ctx.fill();
  ctx.restore();

  // Rim light along the back.
  ctx.strokeStyle = '#ffffff';
  ctx.globalAlpha = 0.6;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(14, -17.5);
  ctx.bezierCurveTo(4, -15.5, -10, -15.5, -22, -19.4);
  ctx.bezierCurveTo(-34, -23, -45, -17.5, -48, -8);
  ctx.stroke();
  ctx.restore();
}

// Clouds.
const TILE_WIDTH = 900;
const TILE_HEIGHT = 380;

function createCloudBank(
  lit: string,
  body: string,
  deep: string,
  heaps: number
): Sprite {
  return paintPicture(TILE_WIDTH, TILE_HEIGHT, 1, 0, 0, ctx => {
    // Light from above: a bright cap that melts into the body of the cloud.
    const puff = paintPicture(200, 200, 1, 100, 100, inner => {
      const shape = inner.createRadialGradient(0, 0, 0, 0, 0, 100);
      shape.addColorStop(0, withAlpha(body, 1));
      shape.addColorStop(0.72, withAlpha(body, 0.96));
      shape.addColorStop(0.88, withAlpha(body, 0.45));
      shape.addColorStop(1, withAlpha(body, 0));
      inner.fillStyle = shape;
      inner.fillRect(-100, -100, 200, 200);
      inner.globalCompositeOperation = 'source-atop';
      const cap = inner.createRadialGradient(-14, -92, 0, -14, -92, 112);
      cap.addColorStop(0, withAlpha(lit, 1));
      cap.addColorStop(0.4, withAlpha(lit, 0.5));
      cap.addColorStop(1, withAlpha(lit, 0));
      inner.fillStyle = cap;
      inner.fillRect(-100, -100, 200, 200);
    });
    const place = (x: number, y: number, size: number): void => {
      // Three copies, so that the left and the right edge join.
      for (const shift of [-TILE_WIDTH, 0, TILE_WIDTH]) {
        drawCentred(ctx, puff, x + shift, y, size * 1.12, size);
      }
    };
    const floor = 190;
    for (let heap = 0; heap < heaps; heap++) {
      const middle = ((heap + random(-0.2, 0.2)) / heaps) * TILE_WIDTH;
      const reach = (TILE_WIDTH / heaps) * random(0.55, 0.85);
      const tall = random(60, 125);
      const count = 22;
      for (let i = 0; i < count; i++) {
        // From the top of the heap to its foot, so near puffs hide far ones.
        const t = i / (count - 1);
        const across = random(-1, 1) * Math.sqrt(t);
        const y = floor - tall * (1 - t) * (1 - across * across * 0.4) + t * 30;
        place(middle + across * reach, y, lerp(58, 128, t) * random(0.75, 1.2));
      }
    }
    const depth = ctx.createLinearGradient(0, 120, 0, TILE_HEIGHT);
    depth.addColorStop(0, withAlpha(deep, 0));
    depth.addColorStop(0.42, withAlpha(deep, 0.82));
    depth.addColorStop(0.6, withAlpha(deep, 1));
    depth.addColorStop(1, withAlpha(deep, 1));
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = depth;
    ctx.fillRect(0, 0, TILE_WIDTH, TILE_HEIGHT);
    ctx.globalCompositeOperation = 'destination-over';
    ctx.fillStyle = withAlpha(deep, 1);
    ctx.fillRect(0, 226, TILE_WIDTH, TILE_HEIGHT - 226);
  });
}

/** From far to near. `y` is the top as a part of the height. */
const LAYERS = [
  { bank: 0, y: 0.545, size: 0.85, speed: 0.012, bob: 0.004 },
  { bank: 1, y: 0.605, size: 1.05, speed: 0.03, bob: 0.006 },
  { bank: 1, y: 0.665, size: 1.3, speed: 0.06, bob: 0.008 },
  { bank: 2, y: 0.775, size: 1.5, speed: 0.13, bob: 0.01 },
] as const;

/** The other unicorns: `after` is the crowd at which each one starts to show. */
const HERD = [
  { after: 0.12, x: 0.8, y: 0.655, size: 0.3, phase: 0.3, layer: 0 },
  { after: 0.42, x: 0.16, y: 0.715, size: 0.4, phase: 0.62, layer: 1 },
  { after: 0.46, x: 0.55, y: 0.64, size: 0.24, phase: 0.1, layer: 0 },
  { after: 0.74, x: 0.88, y: 0.735, size: 0.46, phase: 0.85, layer: 1 },
  { after: 0.78, x: 0.3, y: 0.645, size: 0.27, phase: 0.45, layer: 0 },
] as const;

const MAX_SPARKS = 46;
const MAX_STARS = 110;
const FLASH_SECONDS = 1.5;
/** The shortest pause between two flashes: always less than 2 in a second. */
const FLASH_PAUSE = 0.9;
const TRAIL_STEPS = 14;

interface Flash {
  x: number;
  y: number;
  size: number;
  age: number;
}

/** Stage 9: a gallop over a sea of storm clouds. */
export const createStormUnicorn: SceneFactory = palette => {
  const glow = createGlow(palette.accent);
  const flashGlow = createGlow('#9fc4ff', 256);
  const hornGlow = createGlow(palette.accentAlt);
  const twinkle = createTwinkle(palette.accentAlt);
  const banks = [
    createCloudBank('#9c88ee', '#4c379f', '#33207c', 7),
    createCloudBank('#8a74e0', '#3b278c', '#221363', 6),
    createCloudBank('#6852c0', '#281768', '#0c0530', 5),
  ];
  // Each pose is painted when it is first needed, to spread the work.
  const poses = new Map<number, Sprite>();
  const stars = fill(MAX_STARS, () => ({
    x: Math.random(),
    y: Math.random() ** 1.3 * 0.66,
    size: random(0.8, 2.1),
  }));
  const brightStars = fill(9, () => ({
    x: Math.random(),
    y: random(0.02, 0.42),
    size: random(0.03, 0.06),
    phase: random(0, TAU),
  }));
  const sparks = fill(MAX_SPARKS, () => ({
    at: Math.random(),
    y: random(-1, 1),
    size: random(0.016, 0.042),
    pace: random(0.35, 0.75),
    phase: random(0, TAU),
  }));
  const flashes = fill<Flash>(3, () => ({
    x: 0.5,
    y: 0.7,
    size: 1,
    age: FLASH_SECONDS,
  }));
  let nextFlash = 0;
  let nextFlashIn = 0.6;
  let starCount = MAX_STARS;

  const trailGradients = [palette.accentAlt, palette.accent, '#ff9be0'].map(
    color =>
      cacheGradient((ctx, length) => {
        const gradient = ctx.createLinearGradient(-length, 0, 0, 0);
        gradient.addColorStop(0, withAlpha(color, 0));
        gradient.addColorStop(0.6, withAlpha(color, 0.45));
        gradient.addColorStop(1, withAlpha(color, 1));
        return gradient;
      })
  );
  const rainbowGradients = RAINBOW.map(color =>
    cacheGradient((ctx, length) => {
      const gradient = ctx.createLinearGradient(-length, 0, 0, 0);
      gradient.addColorStop(0, withAlpha(color, 0));
      gradient.addColorStop(0.5, withAlpha(color, 0.8));
      gradient.addColorStop(0.85, withAlpha(color, 0.5));
      gradient.addColorStop(1, withAlpha(color, 0));
      return gradient;
    })
  );

  function poseAt(turn: number): Sprite {
    const index = Math.floor(fract(turn) * POSES) % POSES;
    let pose = poses.get(index);
    if (!pose) {
      pose = paintPicture(
        BOX.width,
        BOX.height,
        SPRITE_SCALE,
        BOX.originX,
        BOX.originY,
        ctx => drawUnicorn(ctx, index / POSES)
      );
      poses.set(index, pose);
    }
    return pose;
  }

  function placeUnicorn(
    ctx: Ctx,
    x: number,
    y: number,
    unit: number,
    turn: number
  ): void {
    ctx.drawImage(
      poseAt(turn),
      x - BOX.originX * unit,
      y - BOX.originY * unit,
      BOX.width * unit,
      BOX.height * unit
    );
  }

  function drawSky(ctx: Ctx, frame: SceneFrame): void {
    const { width, height, minSide, time, alpha } = frame;
    ctx.fillStyle = '#e4dcff';
    for (let group = 0; group < 3; group++) {
      ctx.beginPath();
      for (let i = group; i < starCount; i += 3) {
        const star = stars[i];
        if (!star) break;
        const x = fract(star.x - time * 0.0025) * width;
        ctx.rect(x, star.y * height, star.size, star.size);
      }
      setAlpha(ctx, (0.45 + 0.25 * Math.sin(time * 1.1 + group * 2.1)) * alpha);
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'lighter';
    for (const { x, y, size, phase } of brightStars) {
      const shine = 0.5 + 0.5 * Math.sin(time * 0.9 + phase);
      setAlpha(ctx, (0.12 + 0.5 * shine) * alpha);
      drawCentred(ctx, twinkle, x * width, y * height, size * minSide);
    }
    setAlpha(ctx, 0.42 * alpha);
    drawCentred(
      ctx,
      glow,
      width * 0.5,
      height * 0.66,
      width * 1.8,
      height * 0.5
    );
    ctx.globalCompositeOperation = 'source-over';
  }

  function drawLayer(ctx: Ctx, frame: SceneFrame, index: number): void {
    const layer = LAYERS[index];
    const bank = layer && banks[layer.bank];
    if (!layer || !bank) return;
    const { width, height, minSide, time, alpha } = frame;
    const tall = Math.max(minSide * 0.5, height * 0.24) * layer.size;
    // Whole pixels, so that no seam shows between two tiles.
    const wide = Math.round(tall * (TILE_WIDTH / TILE_HEIGHT));
    // Two copies at two speeds: the tops change shape, as if the clouds roll.
    for (let copy = 0; copy < 2; copy++) {
      const pace = layer.speed * minSide * (copy === 0 ? 1 : 1.45);
      const bob = Math.sin(time * 0.7 + index * 1.3 + copy * 2.2);
      const y = (layer.y + bob * layer.bob + copy * 0.022) * height;
      const start = fract((time * pace) / wide + index * 0.37 + copy * 0.5);
      let x = -Math.round(start * wide);
      setAlpha(ctx, (copy === 0 ? 0.95 : 0.85) * alpha);
      for (; x < width; x += wide) ctx.drawImage(bank, x, y, wide, tall);
    }
    // Below the tile, down to the edge of the canvas.
    const foot = (layer.y - 0.015) * height + tall;
    if (foot < height && index === LAYERS.length - 1) {
      ctx.fillStyle = '#0c0530';
      setAlpha(ctx, alpha);
      ctx.fillRect(0, foot - 2, width, height - foot + 2);
    }
  }

  function drawStormRoof(ctx: Ctx, frame: SceneFrame): void {
    const bank = banks[1];
    if (!bank) return;
    const { width, height, minSide, time, alpha } = frame;
    const tall = Math.max(minSide * 0.36, height * 0.16);
    const wide = Math.round(tall * (TILE_WIDTH / TILE_HEIGHT) * 1.3);
    ctx.save();
    ctx.scale(1, -1);
    setAlpha(ctx, 0.62 * alpha);
    let x = -Math.round(fract(time * 0.011) * wide);
    for (; x < width; x += wide) {
      ctx.drawImage(bank, x, -tall * 0.62, wide, tall);
    }
    ctx.restore();
  }

  function drawFlashes(ctx: Ctx, frame: SceneFrame, inRoof: boolean): void {
    const { width, height, minSide, alpha } = frame;
    ctx.globalCompositeOperation = 'lighter';
    for (const { x, y, size, age } of flashes) {
      if (age >= FLASH_SECONDS || y < 0.3 !== inRoof) continue;
      const t = age / FLASH_SECONDS;
      // A slow swell and a slower fade.
      const light = smoothstep(t / 0.28) * (1 - smoothstep((t - 0.28) / 0.72));
      setAlpha(ctx, 0.42 * light * alpha);
      const wide = size * minSide;
      drawCentred(
        ctx,
        flashGlow,
        x * width,
        y * height,
        wide * 1.5,
        wide * 0.6
      );
      setAlpha(ctx, 0.26 * light * alpha);
      drawCentred(
        ctx,
        flashGlow,
        (x + 0.05) * width,
        (y + 0.01) * height,
        wide * 0.6,
        wide * 0.22
      );
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  function drawHerd(ctx: Ctx, frame: SceneFrame, layer: number): void {
    const { width, height, time, alpha, crowd } = frame;
    for (const mate of HERD) {
      if (mate.layer !== layer) continue;
      const shown = smoothstep((crowd - mate.after) / 0.2);
      if (shown <= 0) continue;
      const turn = time / (STRIDE_SECONDS * 1.08) + mate.phase;
      const unit = unitFor(frame) * mate.size;
      const drift = Math.sin(time * 0.21 + mate.phase * 9) * 0.05;
      const leap = Math.sin(turn * TAU + 1) * 4 * unit;
      setAlpha(ctx, (0.5 + 0.35 * mate.size) * shown * alpha);
      placeUnicorn(
        ctx,
        (mate.x + drift) * width,
        mate.y * height - leap - GROUND * 0.4 * unit,
        unit,
        turn
      );
    }
  }

  function unitFor({ minSide, width, height }: SceneFrame): number {
    return Math.min(minSide * 0.0027, width * 0.0024, height * 0.0019);
  }

  /** How far the light behind the unicorn is from a straight line. */
  function sway(back: number, time: number, unit: number): number {
    return (
      (Math.sin(back * 6.5 - time * 4.2) * 13 +
        Math.sin(back * 3.1 - time * 2.3) * 9) *
      back *
      unit *
      1.5
    );
  }

  function drawTrail(ctx: Ctx, frame: SceneFrame, unit: number): void {
    const { time, alpha, crowd, energy } = frame;
    const length = Math.max(frame.width * 0.75, unit * 200);
    ctx.globalCompositeOperation = 'lighter';
    trailGradients.forEach((gradient, band) => {
      const offset = (band - 1) * 11 * unit;
      ctx.beginPath();
      for (let side = 0; side < 2; side++) {
        for (let i = 0; i <= TRAIL_STEPS; i++) {
          const back = (side === 0 ? i : TRAIL_STEPS - i) / TRAIL_STEPS;
          const half = (side === 0 ? -1 : 1) * (3 + 13 * back) * unit;
          const x = -back * length;
          const y =
            offset * (0.6 + back) + half + sway(back, time + band * 0.35, unit);
          if (side === 0 && i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
      }
      ctx.closePath();
      ctx.fillStyle = gradient(ctx, length, 1);
      setAlpha(ctx, (0.17 + 0.08 * energy) * alpha);
      ctx.fill();
    });

    const rainbow = smoothstep((crowd - 0.4) / 0.6);
    if (rainbow > 0) {
      const width = 5.5 * unit;
      const reach = length * 1.3;
      ctx.lineWidth = width;
      rainbowGradients.forEach((gradient, band) => {
        ctx.beginPath();
        for (let i = 0; i <= TRAIL_STEPS; i++) {
          const back = i / TRAIL_STEPS;
          // It climbs away from the unicorn like the path that it ran.
          const y =
            (band - 6) * width -
            back * back * 34 * unit +
            sway(back, time * 0.6, unit) * 0.8;
          if (i === 0) ctx.moveTo(-back * reach, y);
          else ctx.lineTo(-back * reach, y);
        }
        ctx.strokeStyle = gradient(ctx, reach, 1);
        setAlpha(ctx, 0.26 * rainbow * alpha);
        ctx.stroke();
      });
    }

    // Sparks fly back along the trail.
    const count = Math.round(16 + 30 * clamp01(crowd));
    for (let i = 0; i < count; i++) {
      const spark = sparks[i];
      if (!spark) break;
      const back = fract(spark.at + time * spark.pace);
      const spread = (8 + 46 * back) * unit * spark.y;
      const fade = Math.sin(Math.PI * Math.min(back * 1.15, 1));
      const shine = 0.65 + 0.35 * Math.sin(time * 7 + spark.phase);
      const late = i < 16 ? 1 : clamp01(16 + 30 * crowd - i);
      setAlpha(ctx, fade * shine * late * alpha);
      drawCentred(
        ctx,
        twinkle,
        -back * length * 0.95,
        spread + sway(back, time, unit) * 0.7,
        spark.size * 400 * unit * (1 - back * 0.4)
      );
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  function drawHero(ctx: Ctx, frame: SceneFrame): void {
    const { width, height, time, alpha, energy } = frame;
    const unit = unitFor(frame);
    const turn = time / STRIDE_SECONDS;
    const x = (0.56 + 0.05 * Math.sin(time * 0.33)) * width;
    const leap = 6 + 6 * Math.sin(turn * TAU + 1);
    const y = height * 0.862 - (GROUND + leap) * unit;

    ctx.save();
    ctx.translate(x - 48 * unit, y - 2 * unit);
    drawTrail(ctx, frame, unit);
    ctx.restore();

    ctx.globalCompositeOperation = 'lighter';
    setAlpha(ctx, 0.3 * alpha);
    drawCentred(ctx, glow, x, y, 300 * unit, 210 * unit);
    ctx.globalCompositeOperation = 'source-over';

    setAlpha(ctx, 0.96 * alpha);
    placeUnicorn(ctx, x, y, unit, turn);

    const hornX = x + (HORN_TIP.x - 5) * unit;
    const hornY = y + (HORN_TIP.y + 5) * unit;
    const breath = 0.8 + 0.2 * Math.sin(time * 2.1) + 0.2 * energy;
    ctx.globalCompositeOperation = 'lighter';
    setAlpha(ctx, 0.55 * breath * alpha);
    drawCentred(ctx, hornGlow, hornX, hornY, 86 * unit);
    setAlpha(ctx, 0.8 * breath * alpha);
    drawCentred(ctx, twinkle, hornX, hornY, 44 * unit);

    // Mist that the hooves throw up.
    for (let i = 0; i < 7; i++) {
      const age = fract(time / 0.9 + i / 7);
      setAlpha(ctx, 0.3 * Math.sin(Math.PI * age) * alpha);
      drawCentred(
        ctx,
        glow,
        x + (30 - (i % 3) * 30 - age * 120) * unit,
        height * 0.862 - age * 16 * unit,
        (34 + 60 * age) * unit,
        (18 + 28 * age) * unit
      );
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  return {
    resize(width, height) {
      starCount = countForArea(width, height, 4_500, 50, MAX_STARS);
    },
    update({ dt, speed, crowd }) {
      // A fast game must not bring the flashes closer together.
      const step = dt / Math.max(speed, 1);
      for (const flash of flashes) {
        flash.age = Math.min(flash.age + step, FLASH_SECONDS);
      }
      nextFlashIn -= step;
      if (nextFlashIn > 0) return;
      nextFlashIn = FLASH_PAUSE + random(0.4, 2.6 - crowd);
      const flash = flashes[nextFlash];
      nextFlash = (nextFlash + 1) % flashes.length;
      if (!flash) return;
      const inRoof = Math.random() < 0.35;
      flash.x = random(0.05, 0.95);
      flash.y = inRoof ? random(0.02, 0.07) : random(0.7, 0.86);
      flash.size = random(0.6, 0.95);
      flash.age = 0;
    },
    draw(ctx, frame) {
      drawSky(ctx, frame);
      drawStormRoof(ctx, frame);
      drawFlashes(ctx, frame, true);
      drawLayer(ctx, frame, 0);
      drawHerd(ctx, frame, 0);
      drawLayer(ctx, frame, 1);
      drawHerd(ctx, frame, 1);
      drawLayer(ctx, frame, 2);
      drawFlashes(ctx, frame, false);
      drawHero(ctx, frame);
      drawLayer(ctx, frame, 3);
    },
  };
};
