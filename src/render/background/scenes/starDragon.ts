import {
  createGlow,
  createLine,
  createTwinkle,
  drawCentred,
  drawLineBetween,
  setAlpha,
  type Sprite,
} from '../canvas';
import {
  clamp,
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

// ---------------------------------------------------------------- The sky

function createGalaxy(): Sprite {
  const radius = 340;
  return paintPicture(radius * 2, radius * 2, 1, radius, radius, ctx => {
    ctx.globalCompositeOperation = 'lighter';
    const haze = ['#ff9ad0', '#6a7bff', '#3fc3e8', '#a85cff'].map(color =>
      createGlow(color, 64)
    );
    const arms = 3;
    const place = (t: number, spread: number) => {
      const arm = (Math.floor(Math.random() * arms) / arms) * TAU;
      const angle = arm + t * 4.6 + random(-1, 1) * random(0, spread);
      const reach = (0.06 + 0.9 * t) * radius;
      return { x: Math.cos(angle) * reach, y: Math.sin(angle) * reach };
    };
    for (let i = 0; i < 260; i++) {
      const t = Math.random() ** 0.8;
      const { x, y } = place(t, 0.55);
      ctx.globalAlpha = 0.13 * (1 - t * 0.75);
      const tint = haze[Math.min(Math.floor(t * 3 + random(0, 1.4)), 3)];
      if (tint) drawCentred(ctx, tint, x, y, random(50, 130));
    }
    for (let i = 0; i < 2400; i++) {
      const t = Math.random() ** 0.75;
      const { x, y } = place(t, 0.8);
      const size = random(0.5, 1.7);
      ctx.globalAlpha = random(0.2, 0.9) * (1 - t * t * 0.8);
      ctx.fillStyle = t < 0.3 ? '#ffe9c4' : i % 3 === 0 ? '#ffc4ea' : '#c9dcff';
      ctx.fillRect(x, y, size, size);
    }
    ctx.globalAlpha = 0.55;
    drawCentred(ctx, createGlow('#ffd9a0', 128), 0, 0, 230);
  });
}

/** A cloud of gas with dark holes, so that it is not just a blurred spot. */
function createNebula(color: string, edge: string): Sprite {
  const size = 320;
  return paintPicture(size, size, 1, size / 2, size / 2, ctx => {
    const main = createGlow(color, 96);
    const rim = createGlow(edge, 96);
    ctx.globalCompositeOperation = 'lighter';
    for (let strand = 0; strand < 9; strand++) {
      let x = random(-80, 80);
      let y = random(-80, 80);
      let angle = random(0, TAU);
      for (let i = 0; i < 16; i++) {
        angle += random(-0.6, 0.6);
        x += Math.cos(angle) * 13;
        y += Math.sin(angle) * 13;
        // Turn back before the edge of the picture.
        if (Math.hypot(x, y) > 90) angle = Math.atan2(-y, -x);
        ctx.globalAlpha = 0.085;
        drawCentred(ctx, i % 3 === 0 ? rim : main, x, y, random(50, 125));
      }
    }
    ctx.globalCompositeOperation = 'destination-out';
    const hole = createGlow('#000000', 64);
    for (let i = 0; i < 14; i++) {
      ctx.globalAlpha = random(0.2, 0.5);
      const wide = random(30, 90);
      drawCentred(
        ctx,
        hole,
        random(-90, 90),
        random(-90, 90),
        wide,
        wide * 0.6
      );
    }
  });
}

function createCometTail(): Sprite {
  return paintPicture(256, 48, 1, 0, 24, ctx => {
    const light = ctx.createLinearGradient(0, 0, 256, 0);
    light.addColorStop(0, withAlpha('#6f8cff', 0));
    light.addColorStop(0.7, withAlpha('#8fd8ff', 0.4));
    light.addColorStop(1, withAlpha('#f4ffff', 1));
    ctx.fillStyle = light;
    for (let i = 0; i < 6; i++) {
      ctx.globalAlpha = 0.28;
      const half = 1.5 + i * 3.2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(200, -half, 252, -half * 0.35);
      ctx.quadraticCurveTo(258, 0, 252, half * 0.35);
      ctx.quadraticCurveTo(200, half, 0, 0);
      ctx.fill();
    }
  });
}

// -------------------------------------------------------------- The dragon

interface Hide {
  back: string;
  mid: string;
  scale: string;
  belly: string;
  bellyLine: string;
  /** Fur: root, middle, tip. */
  fur: readonly [string, string, string];
  horn: string;
}

const JADE: Hide = {
  back: '#123a86',
  mid: '#1f86b4',
  scale: '#63d8e6',
  belly: '#f1cd84',
  bellyLine: '#a8693a',
  fur: ['#b62f86', '#ff7a8a', '#ffd982'],
  horn: '#ffe6a8',
};
const ROSE: Hide = {
  back: '#5a1a78',
  mid: '#b0489a',
  scale: '#ffa6d6',
  belly: '#ffe2c0',
  bellyLine: '#a35a86',
  fur: ['#2a6fd0', '#62d6f0', '#e6ffff'],
  horn: '#e8f4ff',
};

// In every picture of the dragon, its body is 100 units thick.
const SKIN_SCALE = 0.8;
const SLICE = 40;
const SLICES_IN_SKIN = 10;
/** Each slice shows a little of the next, so that a bend has no gap. */
const LAP = 9;
const SKIN = { top: -104, bottom: 66 } as const;
const HEAD = { width: 350, height: 330, originX: 185, originY: 165 } as const;
const LEG = { width: 170, height: 185, originX: 95, originY: 50 } as const;
const TAIL = { width: 250, height: 170, originX: 235, originY: 85 } as const;

function furColor(hide: Hide, i: number): string {
  return hide.fur[i % 3] as string;
}

function paintSkin(hide: Hide): Sprite {
  const length = SLICE * SLICES_IN_SKIN;
  return paintPicture(
    length + LAP * 2,
    SKIN.bottom - SKIN.top,
    SKIN_SCALE,
    LAP,
    -SKIN.top,
    ctx => {
      const fur = (count: number, y: number, tall: number, tone: number) => {
        for (let i = 0; i < count; i++) {
          const x = ((i + random(-0.25, 0.25)) / count) * length;
          const height = tall * random(0.75, 1.15);
          ctx.fillStyle = furColor(hide, tone);
          // The left and the right edge must join.
          for (const shift of [-length, 0, length]) {
            const root = x + shift;
            fillTuft(
              ctx,
              root,
              y + 8,
              root - height * 0.15,
              y - height * 0.7,
              root - height * 0.95,
              y - height,
              height * 0.5
            );
          }
        }
      };
      fur(18, -40, 52, 0);
      fur(20, -40, 38, 1);

      const shade = ctx.createLinearGradient(0, -50, 0, 50);
      shade.addColorStop(0, hide.scale);
      shade.addColorStop(0.1, hide.mid);
      shade.addColorStop(0.42, hide.mid);
      shade.addColorStop(0.78, hide.back);
      shade.addColorStop(1, hide.back);
      ctx.fillStyle = shade;
      ctx.fillRect(-LAP, -50, length + LAP * 2, 100);

      ctx.strokeStyle = hide.scale;
      ctx.lineWidth = 2.6;
      for (let row = 0; row < 4; row++) {
        ctx.globalAlpha = 0.55 - row * 0.09;
        ctx.beginPath();
        for (let x = -20; x <= length + 20; x += 20) {
          const left = x + (row % 2) * 10;
          const y = -32 + row * 15;
          ctx.moveTo(left + 4, y - 9);
          ctx.quadraticCurveTo(left - 13, y, left + 4, y + 9);
        }
        ctx.stroke();
      }

      ctx.globalAlpha = 1;
      const belly = ctx.createLinearGradient(0, 22, 0, 50);
      belly.addColorStop(0, hide.belly);
      belly.addColorStop(1, hide.bellyLine);
      ctx.fillStyle = belly;
      ctx.fillRect(-LAP, 25, length + LAP * 2, 25);
      ctx.strokeStyle = hide.bellyLine;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      for (let x = -20; x <= length + 20; x += 20) {
        ctx.moveTo(x, 25);
        ctx.quadraticCurveTo(x - 9, 38, x - 2, 50);
      }
      ctx.stroke();
      // Short fur hides the line between the back and its long fur.
      fur(26, -44, 20, 2);
    }
  );
}

function paintTail(hide: Hide): Sprite {
  return paintPicture(
    TAIL.width,
    TAIL.height,
    SKIN_SCALE,
    TAIL.originX,
    TAIL.originY,
    ctx => {
      for (let i = 0; i < 17; i++) {
        const side = ((i * 7) % 17) / 8 - 1;
        const length = 215 * (1 - Math.abs(side) * 0.45);
        ctx.fillStyle = furColor(hide, i);
        fillTuft(
          ctx,
          6,
          side * 9,
          -length * 0.45,
          side * 52,
          -length,
          side * 62 - 16,
          17
        );
      }
    }
  );
}

function paintLeg(hide: Hide): Sprite {
  return paintPicture(
    LEG.width,
    LEG.height,
    SKIN_SCALE,
    LEG.originX,
    LEG.originY,
    ctx => {
      ctx.lineCap = 'round';
      // Claws first, so that the toes cover their roots.
      ctx.fillStyle = hide.horn;
      const toes = [
        [66, 92, 74, 112],
        [54, 104, 54, 126],
        [36, 106, 28, 126],
        [16, 94, 2, 108],
      ] as const;
      for (const [x, y, tipX, tipY] of toes) {
        fillTuft(ctx, x, y, x + 3, y + 10, tipX, tipY, 11);
      }
      // The hip fades out, so that it melts into the scales of the body.
      const shade = ctx.createLinearGradient(0, -30, 0, 110);
      shade.addColorStop(0, withAlpha(hide.mid, 0));
      shade.addColorStop(0.32, withAlpha(hide.mid, 1));
      shade.addColorStop(1, hide.back);
      ctx.strokeStyle = shade;
      ctx.lineWidth = 15;
      ctx.beginPath();
      for (const [x, y] of toes) {
        ctx.moveTo(40, 82);
        ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.fillStyle = shade;
      ctx.beginPath();
      ctx.moveTo(-36, -14);
      ctx.bezierCurveTo(-32, -44, 28, -44, 34, -14);
      ctx.moveTo(-36, -14);
      ctx.bezierCurveTo(-46, 24, -44, 46, -28, 58);
      ctx.bezierCurveTo(-6, 66, 14, 72, 32, 94);
      ctx.lineTo(54, 78);
      ctx.bezierCurveTo(38, 52, 18, 40, 8, 34);
      ctx.bezierCurveTo(22, 20, 34, 4, 34, -14);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = hide.scale;
      ctx.globalAlpha = 0.5;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(12, 34);
      ctx.bezierCurveTo(24, 42, 40, 56, 52, 74);
      ctx.stroke();
      ctx.globalAlpha = 1;
      for (let i = 0; i < 7; i++) {
        ctx.fillStyle = furColor(hide, i);
        fillTuft(
          ctx,
          -30 + i * 3,
          34 + i * 5,
          -56,
          40 + i * 8,
          -88 + i * 5,
          30 + i * 13,
          15
        );
      }
    }
  );
}

function paintHead(hide: Hide): Sprite {
  return paintPicture(
    HEAD.width,
    HEAD.height,
    SKIN_SCALE,
    HEAD.originX,
    HEAD.originY,
    ctx => {
      ctx.lineCap = 'round';
      const horn = (x: number, y: number, far: boolean): void => {
        ctx.fillStyle = far ? hide.bellyLine : hide.horn;
        fillTuft(ctx, x, y, x - 22, y - 58, x - 98, y - 84, 17);
        fillTuft(ctx, x - 24, y - 44, x - 28, y - 72, x - 14, y - 96, 11);
        fillTuft(ctx, x - 52, y - 64, x - 74, y - 72, x - 104, y - 58, 9);
      };
      horn(36, -34, true);

      // The mane streams back from the cheek and the neck.
      for (let i = 0; i < 26; i++) {
        const t = ((i * 9) % 26) / 25;
        const angle = lerp(-2.45, -3.95, t);
        const length = 128 + 30 * Math.sin(i * 2.3);
        ctx.fillStyle = furColor(hide, Math.round(t * 25));
        const rootX = 10 + 16 * Math.sin(t * Math.PI);
        const rootY = lerp(-44, 42, t);
        fillTuft(
          ctx,
          rootX,
          rootY,
          rootX + Math.cos(angle) * length * 0.55,
          rootY - Math.sin(-angle) * length * 0.6,
          rootX + Math.cos(angle) * length - 14,
          rootY + Math.sin(angle) * length * 0.7 + 14,
          25
        );
      }

      // Lower jaw with a beard.
      for (let i = 0; i < 8; i++) {
        ctx.fillStyle = furColor(hide, i + 1);
        fillTuft(
          ctx,
          84 - i * 8,
          36,
          74 - i * 10,
          62,
          44 - i * 10,
          84 - (i % 3) * 9,
          14
        );
      }
      ctx.fillStyle = '#5a1230';
      ctx.beginPath();
      ctx.moveTo(30, 0);
      ctx.lineTo(126, -2);
      ctx.lineTo(108, 30);
      ctx.lineTo(34, 30);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ff7f93';
      ctx.beginPath();
      ctx.moveTo(40, 26);
      ctx.bezierCurveTo(66, 8, 92, 14, 118, 12);
      ctx.bezierCurveTo(104, 26, 78, 32, 40, 30);
      ctx.fill();
      ctx.fillStyle = '#fff6e0';
      fillTuft(ctx, 100, 30, 104, 20, 102, 8, 9);
      fillTuft(ctx, 84, 32, 87, 25, 86, 17, 7);
      ctx.fillStyle = hide.mid;
      ctx.beginPath();
      ctx.moveTo(18, 6);
      ctx.bezierCurveTo(36, 24, 70, 30, 104, 24);
      ctx.bezierCurveTo(118, 22, 116, 36, 104, 40);
      ctx.bezierCurveTo(74, 50, 34, 48, 8, 34);
      ctx.closePath();
      ctx.fill();

      // Upper teeth, then the upper head over their roots.
      ctx.fillStyle = '#fff6e0';
      fillTuft(ctx, 118, 0, 119, 12, 114, 25, 11);
      fillTuft(ctx, 100, 0, 101, 9, 98, 17, 8);
      fillTuft(ctx, 84, 0, 85, 8, 82, 14, 8);
      fillTuft(ctx, 68, 2, 69, 9, 66, 15, 8);

      const face = ctx.createLinearGradient(0, -52, 0, 28);
      face.addColorStop(0, hide.scale);
      face.addColorStop(0.35, hide.mid);
      face.addColorStop(1, hide.back);
      ctx.fillStyle = face;
      ctx.beginPath();
      ctx.moveTo(-26, -40);
      ctx.bezierCurveTo(0, -54, 28, -54, 48, -46);
      // The dip of the nose, then the high nostril.
      ctx.bezierCurveTo(62, -38, 74, -30, 90, -32);
      ctx.bezierCurveTo(100, -44, 124, -42, 132, -26);
      ctx.bezierCurveTo(140, -14, 136, 2, 124, 5);
      ctx.bezierCurveTo(106, 0, 96, 8, 82, 5);
      ctx.bezierCurveTo(66, 2, 52, 10, 40, 16);
      ctx.bezierCurveTo(24, 34, -8, 40, -26, 38);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = hide.scale;
      ctx.globalAlpha = 0.65;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(64, -20);
      ctx.quadraticCurveTo(82, -10, 104, -14);
      ctx.moveTo(70, -8);
      ctx.quadraticCurveTo(88, -2, 106, -5);
      ctx.moveTo(4, -28);
      ctx.quadraticCurveTo(-8, -18, 4, -8);
      ctx.moveTo(18, -14);
      ctx.quadraticCurveTo(6, -4, 18, 6);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillStyle = hide.back;
      ctx.beginPath();
      ctx.moveTo(114, -24);
      ctx.quadraticCurveTo(124, -32, 129, -20);
      ctx.quadraticCurveTo(121, -20, 114, -24);
      ctx.fill();

      // The eye looks ahead, not at the player.
      ctx.fillStyle = '#2a0a30';
      ctx.beginPath();
      ctx.moveTo(34, -24);
      ctx.quadraticCurveTo(48, -40, 66, -22);
      ctx.quadraticCurveTo(50, -12, 34, -24);
      ctx.fill();
      ctx.fillStyle = '#ffe27a';
      ctx.beginPath();
      ctx.moveTo(41, -24);
      ctx.quadraticCurveTo(51, -34, 63, -22);
      ctx.quadraticCurveTo(52, -16, 41, -24);
      ctx.fill();
      ctx.fillStyle = '#2a0a30';
      ctx.fillRect(54, -29, 3.6, 10);

      ctx.fillStyle = hide.fur[2];
      fillTuft(ctx, 64, -32, 46, -48, 10, -58, 13);
      fillTuft(ctx, 58, -34, 38, -46, 6, -44, 10);
      horn(20, -42, false);
      // Ear.
      ctx.fillStyle = hide.mid;
      fillTuft(ctx, 2, -34, -24, -52, -58, -48, 22);
      ctx.fillStyle = hide.fur[1];
      fillTuft(ctx, -4, -36, -24, -48, -48, -46, 9);
      // Fur on the cheek, over the edge of the face.
      for (let i = 0; i < 9; i++) {
        const t = i / 8;
        ctx.fillStyle = furColor(hide, i + 1);
        const y = lerp(-22, 40, t);
        fillTuft(ctx, -2 + 14 * t, y, -30, y - 4 + 10 * t, -66, y + 20 * t, 17);
      }
    }
  );
}

interface Kit {
  hide: Hide;
  skin: Sprite;
  head: Sprite;
  leg: Sprite;
  tail: Sprite;
}

function createKit(hide: Hide): Kit {
  return {
    hide,
    skin: paintSkin(hide),
    head: paintHead(hide),
    leg: paintLeg(hide),
    tail: paintTail(hide),
  };
}

interface Spot {
  x: number;
  y: number;
  /** The size here, which stands for the distance. */
  scale: number;
  /** 1 or -1: which side of the path is up. In between while it rolls over. */
  roll: number;
}

interface Link extends Spot {
  angle: number;
}

/** A way through the sky. A larger `at` is further along. */
type Track = (at: number, spot: Spot) => void;

const LINKS = 62;
const SMALL_LINKS = 34;
/** Thickness of the body as a part of the short side. */
const GIRTH = 0.072;
const LEGS = [
  { link: 0.17, phase: 0, far: true },
  { link: 0.19, phase: 2.6, far: false },
  { link: 0.55, phase: 1.3, far: true },
  { link: 0.57, phase: 3.9, far: false },
] as const;

/** How thick the body is, from the neck (0) to the tail (1). */
function girthAt(t: number): number {
  const neck = lerp(0.74, 1, smoothstep(t / 0.16));
  return neck * lerp(1, 0.24, smoothstep((t - 0.42) / 0.58));
}

const ENTRANCE_DELAY = 0.6;
const ENTRANCE_SECONDS = 3.6;
const ENTRANCE_SIZE = 1.55;
/** Radians in a second on the way around. */
const ORBIT_PACE = 0.23;
/** The orbit starts just outside of the right edge. */
const ORBIT_START = 0.1;

const MAX_STARS = 200;
const NEAR = 0.07;
const FIELD = 1.9;
const LENS = 0.3;
const STREAM_COLORS = ['#ffffff', '#9fd4ff', '#ffb8e6', '#ffe08a'] as const;
const MAX_DUST = 22;

const NEBULAE = [
  { paint: 0, x: 0.06, y: 0.12, size: 1.25, after: -1, alpha: 0.5 },
  { paint: 1, x: 0.96, y: 0.34, size: 1.1, after: -1, alpha: 0.42 },
  { paint: 2, x: 0.1, y: 0.82, size: 1.2, after: -1, alpha: 0.45 },
  { paint: 0, x: 0.92, y: 0.92, size: 1.3, after: -1, alpha: 0.46 },
  { paint: 3, x: 0.5, y: 0.02, size: 1.1, after: 0.1, alpha: 0.5 },
  { paint: 1, x: 0.45, y: 1, size: 1.2, after: 0.45, alpha: 0.5 },
] as const;

const COMETS = [
  { after: 0.1, every: 7, offset: 0.1, y: 0.08, drop: 0.2, size: 0.34 },
  { after: 0.42, every: 9, offset: 0.55, y: 0.6, drop: 0.24, size: 0.42 },
  { after: 0.75, every: 5.5, offset: 0.8, y: 0.02, drop: 0.3, size: 0.28 },
  { after: 0.78, every: 8, offset: 0.35, y: 0.74, drop: 0.16, size: 0.36 },
] as const;

/** Stage 10, the end of the way: a dragon that lives between the galaxies. */
export const createStarDragon: SceneFactory = palette => {
  const galaxy = createGalaxy();
  const nebulae = [
    createNebula('#8a2be0', '#ff5fb8'),
    createNebula('#1a6fd0', '#4ff0e0'),
    createNebula('#c02a78', '#ffa04d'),
    createNebula('#1f9a8a', '#a8ff9a'),
  ];
  const cometTail = createCometTail();
  const shade = createGlow('#04010f', 256);
  const aura = createGlow('#4a7dff');
  const gold = createTwinkle(palette.accentAlt);
  const white = createTwinkle('#bfe0ff');
  const streamLines = STREAM_COLORS.map(createLine);
  const dragon = createKit(JADE);
  let smallDragon: Kit | null = null;

  const links = fill<Link>(LINKS, () => ({
    x: 0,
    y: 0,
    scale: 1,
    roll: 1,
    angle: 0,
  }));
  const probe: Spot = { x: 0, y: 0, scale: 1, roll: 1 };
  const stars = fill(MAX_STARS, () => ({ x: 0, y: 0, z: 1, tint: 0 }));
  for (const star of stars) placeStar(star, random(NEAR, 1));
  const farStars = fill(90, () => ({
    x: Math.random(),
    y: Math.random(),
    size: random(0.7, 1.9),
  }));
  const dust = fill(MAX_DUST, () => ({
    at: Math.random(),
    side: random(-1, 1),
    size: random(0.5, 1.2),
    phase: random(0, TAU),
  }));
  const farGalaxies = fill(4, index => ({
    angle: index * 1.7 + 0.5,
    phase: index / 4,
    tilt: random(0.3, 0.6),
    turn: random(0, TAU),
  }));

  let starCount = MAX_STARS;
  /** Scene seconds since the player came here. */
  let age = 0;
  let lastTime = -1;

  function placeStar(
    star: { x: number; y: number; z: number; tint: number },
    z: number
  ): void {
    // Not near the axis: those stars would fly into the player's face.
    const angle = random(0, TAU);
    const reach = random(0.28, FIELD);
    star.x = Math.cos(angle) * reach;
    star.y = Math.sin(angle) * reach;
    star.z = z;
    star.tint = Math.floor(random(0, STREAM_COLORS.length));
  }

  // ------------------------------------------------------------- Drawing

  function drawSky(ctx: Ctx, frame: SceneFrame): void {
    const { width, height, minSide, time, alpha, crowd, energy } = frame;
    ctx.fillStyle = '#dfe6ff';
    for (let group = 0; group < 2; group++) {
      setAlpha(ctx, (0.4 + 0.2 * Math.sin(time + group * 2.5)) * alpha);
      for (let i = group; i < farStars.length; i += 2) {
        const star = farStars[i];
        if (star) {
          ctx.fillRect(star.x * width, star.y * height, star.size, star.size);
        }
      }
    }

    ctx.globalCompositeOperation = 'lighter';
    NEBULAE.forEach((cloud, index) => {
      const sprite = nebulae[cloud.paint];
      const shown =
        cloud.after < 0 ? 1 : smoothstep((crowd - cloud.after) / 0.25);
      if (!sprite || shown <= 0) return;
      const breath = 1 + 0.07 * Math.sin(time * 0.31 + index * 1.9);
      const size = cloud.size * breath * Math.max(minSide, height * 0.55);
      ctx.save();
      ctx.translate(
        (cloud.x + 0.03 * Math.sin(time * 0.13 + index)) * width,
        (cloud.y + 0.02 * Math.cos(time * 0.17 + index)) * height
      );
      ctx.rotate(time * 0.012 * (index % 2 === 0 ? 1 : -1) + index);
      const glow = cloud.alpha * (1 + 0.25 * crowd + 0.2 * energy);
      setAlpha(ctx, glow * shown * alpha);
      drawCentred(ctx, sprite, 0, 0, size);
      ctx.restore();
    });

    // Tilted, so it is a galaxy from the side and never a round target.
    const span = Math.max(minSide * 1.75, Math.max(width, height) * 1.02);
    ctx.save();
    ctx.translate(width * 0.54, height * 0.23);
    ctx.rotate(-0.42);
    ctx.scale(1, 0.4);
    ctx.rotate(time * 0.045);
    setAlpha(ctx, 0.92 * alpha);
    drawCentred(ctx, galaxy, 0, 0, span);
    ctx.restore();
  }

  /** Whole galaxies that pass by: this is how far the player is. */
  function drawFarGalaxies(ctx: Ctx, frame: SceneFrame): void {
    const { width, height, minSide, time, alpha } = frame;
    for (const { angle, phase, tilt, turn } of farGalaxies) {
      const way = fract(phase + time * 0.035);
      const near = way * way;
      const reach = 0.16 + 0.75 * near;
      ctx.save();
      ctx.translate(
        (0.5 + Math.cos(angle) * reach) * width,
        (0.45 + Math.sin(angle) * reach) * height
      );
      ctx.rotate(turn);
      ctx.scale(1, tilt);
      ctx.rotate(time * 0.2);
      setAlpha(ctx, 0.75 * Math.sin(Math.PI * way) * alpha);
      drawCentred(ctx, galaxy, 0, 0, minSide * (0.05 + 0.3 * near));
      ctx.restore();
    }
  }

  function drawStreams(ctx: Ctx, frame: SceneFrame): void {
    const { width, height, speed, alpha, reducedMotion } = frame;
    const rush = reducedMotion ? 0 : 1 - smoothstep(age / 4);
    const streak = reducedMotion
      ? 0.008
      : 0.012 + 0.05 * Math.min(speed, 2) + 0.12 * rush;
    const scaleX = width * LENS;
    const scaleY = height * LENS;
    ctx.save();
    ctx.translate(width * 0.5, height * 0.45);
    streamLines.forEach((line, tint) => {
      for (let band = 0; band < 2; band++) {
        const lineWidth = band === 0 ? 1.1 : 2.1;
        setAlpha(ctx, (band === 0 ? 0.3 : 0.55) * (1 + 0.4 * rush) * alpha);
        for (let i = 0; i < starCount; i++) {
          const star = stars[i];
          if (!star) break;
          if (star.tint !== tint || star.z < 0.42 !== (band === 1)) continue;
          const tail = star.z + streak;
          const toX = (star.x / star.z) * scaleX;
          const toY = (star.y / star.z) * scaleY;
          // Most of the near stars are already out of the picture.
          if (Math.abs(toX) > width || Math.abs(toY) > height) continue;
          drawLineBetween(
            ctx,
            line,
            (star.x / tail) * scaleX,
            (star.y / tail) * scaleY,
            toX,
            toY,
            lineWidth
          );
        }
      }
    });
    ctx.restore();
  }

  function drawComets(ctx: Ctx, frame: SceneFrame): void {
    const { width, height, minSide, time, alpha, crowd } = frame;
    for (const comet of COMETS) {
      const shown = smoothstep((crowd - comet.after) / 0.2);
      if (shown <= 0) continue;
      // It flies for a part of its time and is away for the rest.
      const way = fract(time / comet.every + comet.offset) * 2.2;
      if (way >= 1) continue;
      const length = comet.size * minSide;
      const x = lerp(-0.1, 1.1, way) * (width + length);
      const y = (comet.y + comet.drop * way) * height;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.atan2(comet.drop * height, 1.2 * (width + length)));
      setAlpha(ctx, 0.75 * Math.sin(Math.PI * way) * shown * alpha);
      ctx.drawImage(cometTail, -length, -length * 0.07, length, length * 0.14);
      drawCentred(ctx, white, 0, 0, length * 0.24);
      ctx.restore();
    }
  }

  /** Puts the links on the track, each at the same distance from the last. */
  function layLinks(
    track: Track,
    head: number,
    step: number,
    girth: number,
    count: number
  ): void {
    let at = head;
    track(at, probe);
    let { x, y } = probe;
    let left = 0;
    let placed = 0;
    for (let i = 0; i < 1400 && placed < count; i++) {
      const link = links[placed] as Link;
      if (left <= 0) {
        link.x = probe.x;
        link.y = probe.y;
        link.scale = probe.scale;
        link.roll = probe.roll;
        left += (SLICE / 100) * girth * probe.scale;
        placed++;
      }
      at -= step;
      track(at, probe);
      left -= Math.hypot(probe.x - x, probe.y - y);
      x = probe.x;
      y = probe.y;
    }
    for (let i = placed; i < count; i++) {
      Object.assign(links[i] as Link, links[Math.max(placed - 1, 0)]);
    }
    for (let i = 0; i < count; i++) {
      const link = links[i] as Link;
      const ahead = links[Math.max(i - 1, 0)] as Link;
      const behind = links[Math.min(i + 1, count - 1)] as Link;
      link.angle = Math.atan2(ahead.y - behind.y, ahead.x - behind.x);
    }
  }

  function enterLink(ctx: Ctx, link: Link, unit: number): void {
    ctx.save();
    ctx.translate(link.x, link.y);
    ctx.rotate(link.angle);
    ctx.scale(unit, unit * link.roll);
  }

  function drawLegs(
    ctx: Ctx,
    kit: Kit,
    count: number,
    shown: number,
    girth: number,
    time: number,
    far: boolean
  ): void {
    for (const leg of LEGS) {
      if (leg.far !== far) continue;
      const index = Math.round(leg.link * count);
      const link = links[index];
      if (!link || index >= shown) continue;
      enterLink(ctx, link, (girth * link.scale) / 100);
      ctx.translate(0, 30);
      // The legs paddle, as if the dragon swims through space.
      ctx.rotate(0.42 + 0.38 * Math.sin(time * 2.6 + leg.phase));
      ctx.drawImage(kit.leg, -LEG.originX, -LEG.originY, LEG.width, LEG.height);
      ctx.restore();
    }
  }

  function drawWhiskers(ctx: Ctx, kit: Kit, time: number): void {
    ctx.strokeStyle = kit.hide.fur[2];
    ctx.lineCap = 'round';
    const wave = Math.sin(time * 2.7) * 12;
    const late = Math.sin(time * 2.7 - 1.5) * 24;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(120, -14);
    ctx.bezierCurveTo(136, -48, 96, -74 + wave, 46, -62 + wave);
    ctx.bezierCurveTo(4, -52 + wave, -44, -96 + late, -112, -84 + late);
    // The lower one hangs down, so that the two never make a ring.
    ctx.moveTo(116, 2);
    ctx.bezierCurveTo(134, 40, 104, 62 - wave, 92, 88 - wave);
    ctx.bezierCurveTo(80, 116 - wave, 30, 104 - late, -6, 142 - late);
    ctx.stroke();
  }

  /** `shown` is below `count` while the end of the body is off the canvas. */
  function drawDragon(
    ctx: Ctx,
    kit: Kit,
    count: number,
    shown: number,
    girth: number,
    time: number,
    dim: number,
    alpha: number
  ): void {
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 5; i < shown; i += 11) {
      const link = links[i] as Link;
      setAlpha(ctx, 0.2 * alpha);
      drawCentred(ctx, aura, link.x, link.y, girth * link.scale * 5);
    }
    ctx.globalCompositeOperation = 'source-over';
    setAlpha(ctx, alpha);
    drawLegs(ctx, kit, count, shown, girth, time, true);

    if (shown === count) {
      const last = links[count - 1] as Link;
      enterLink(ctx, last, (girth * last.scale) / 100);
      ctx.rotate(0.16 * Math.sin(time * 3.1));
      ctx.drawImage(
        kit.tail,
        -TAIL.originX,
        -TAIL.originY,
        TAIL.width,
        TAIL.height
      );
      ctx.restore();
    }

    const tall = SKIN.bottom - SKIN.top;
    for (let i = shown - 1; i >= 0; i--) {
      const link = links[i] as Link;
      const unit = (girth * link.scale) / 100;
      const place = SLICES_IN_SKIN - 1 - (i % SLICES_IN_SKIN);
      enterLink(ctx, link, unit);
      const thick = girthAt(i / (count - 1));
      ctx.drawImage(
        kit.skin,
        place * SLICE * SKIN_SCALE,
        0,
        (SLICE + LAP * 2) * SKIN_SCALE,
        tall * SKIN_SCALE,
        -SLICE / 2 - LAP,
        SKIN.top * thick,
        SLICE + LAP * 2,
        tall * thick
      );
      ctx.restore();
    }

    // The distance takes the light from the body, but not from the fur edge.
    if (dim > 0) {
      ctx.strokeStyle = '#0a0426';
      ctx.lineCap = 'round';
      const parts = 6;
      for (let part = 0; part < parts; part++) {
        const from = Math.floor((part / parts) * (shown - 1));
        const to = Math.floor(((part + 1) / parts) * (shown - 1));
        const first = links[from] as Link;
        ctx.beginPath();
        ctx.moveTo(first.x, first.y);
        for (let i = from + 1; i <= to; i++) {
          const link = links[i] as Link;
          ctx.lineTo(link.x, link.y);
        }
        ctx.lineCap = 'butt';
        ctx.lineWidth =
          girth * first.scale * girthAt((from + to) / 2 / (count - 1));
        setAlpha(ctx, dim * (1.35 - first.scale) * alpha);
        ctx.stroke();
      }
      setAlpha(ctx, alpha);
    }

    drawLegs(ctx, kit, count, shown, girth, time, false);

    const neck = links[0] as Link;
    const unit = (girth * neck.scale) / 100;
    enterLink(ctx, neck, unit);
    ctx.rotate(0.07 * Math.sin(time * 1.9));
    ctx.drawImage(
      kit.head,
      -HEAD.originX + 14,
      -HEAD.originY,
      HEAD.width,
      HEAD.height
    );
    ctx.translate(14, 0);
    drawWhiskers(ctx, kit, time);
    ctx.restore();
  }

  function drawDust(
    ctx: Ctx,
    shown: number,
    girth: number,
    time: number,
    alpha: number
  ): void {
    ctx.globalCompositeOperation = 'lighter';
    for (const grain of dust) {
      const at = fract(grain.at + time * 0.09);
      const link = links[Math.floor(at * (shown - 1))];
      if (!link) continue;
      const size = girth * link.scale;
      const shine = 0.5 + 0.5 * Math.sin(time * 5 + grain.phase);
      setAlpha(ctx, shine * Math.sin(Math.PI * at) * alpha);
      const away = grain.side * size * (0.8 + at);
      drawCentred(
        ctx,
        gold,
        link.x - Math.sin(link.angle) * away,
        link.y + Math.cos(link.angle) * away,
        size * grain.size
      );
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  function entranceTrack(frame: SceneFrame, girth: number): Track {
    const { width, height, time } = frame;
    const wave = girth * ENTRANCE_SIZE;
    return (at, spot) => {
      const across = at / width;
      spot.x = at;
      spot.y =
        lerp(0.8, 0.2, smoothstep(across)) * height +
        Math.sin(at / (wave * 1.15) - time * 1.5) * wave * 0.85;
      // It comes near and flies away again.
      spot.scale = ENTRANCE_SIZE * lerp(1.12, 0.8, clamp01(across));
      spot.roll = 1;
    };
  }

  function orbitTrack(frame: SceneFrame, girth: number, lean: number): Track {
    const { width, height, time } = frame;
    const reachX = width / 2 + girth * 2.6;
    const reachY = height * 0.315;
    const waves = reachX / (girth * 1.25);
    return (at, spot) => {
      const across = Math.cos(at);
      const near = Math.sin(at);
      spot.scale = lerp(0.62, 1.05, near * 0.5 + 0.5);
      spot.x = width / 2 + across * reachX;
      spot.y =
        height * 0.5 +
        near * reachY +
        across * lean * height +
        Math.sin(across * waves + time * 1.3) * girth * 0.95 * spot.scale;
      // It rolls over at the sides, outside of the canvas.
      spot.roll = clamp(-near * 7, -1, 1);
    };
  }

  function drawMainDragon(ctx: Ctx, frame: SceneFrame): void {
    const { width, height, minSide, time, alpha, reducedMotion } = frame;
    const girth = girthFor(minSide, height);
    const body = LINKS * (SLICE / 100) * girth * ENTRANCE_SIZE;
    const entering = age - ENTRANCE_DELAY;
    if (!reducedMotion && entering < ENTRANCE_SECONDS) {
      if (entering < 0) return;
      const edge = girth * ENTRANCE_SIZE * 2;
      const way = entering / ENTRANCE_SECONDS;
      const head = lerp(-edge, width + body + edge, way);
      layLinks(entranceTrack(frame, girth), head, girth * 0.07, girth, LINKS);
      drawDragon(ctx, dragon, LINKS, LINKS, girth, time * 1.6, 0.12, alpha);
      drawDust(ctx, LINKS, girth, time * 2, alpha);
      return;
    }
    // Reduced motion has no entrance, so the dragon starts in view.
    const since = entering - ENTRANCE_SECONDS + (reducedMotion ? 12 : 0);
    const at = ORBIT_START + since * ORBIT_PACE;
    const step = (girth * 0.05) / (width / 2);
    layLinks(orbitTrack(frame, girth, -0.035), at, step, girth, LINKS);
    // The body comes in from the side, behind the head.
    const shown = at < Math.PI ? shownLinks(frame, girth) : LINKS;
    drawDragon(ctx, dragon, LINKS, shown, girth, time, 0.55, alpha);
    drawDust(ctx, shown, girth, time, 0.7 * alpha);
  }

  function shownLinks(frame: SceneFrame, girth: number): number {
    const reach = frame.width + girth * 1.5;
    // Links in the upper half are still on the way to the start.
    for (let i = 1; i < LINKS; i++) {
      const link = links[i] as Link;
      if (link.roll > 0 || (link.roll > -0.9 && link.x > reach)) return i;
    }
    return LINKS;
  }

  function drawSmallDragon(ctx: Ctx, frame: SceneFrame): void {
    const { width, height, minSide, time, alpha, crowd } = frame;
    const shown = smoothstep((crowd - 0.42) / 0.25);
    if (shown <= 0 || (age < ENTRANCE_SECONDS && !frame.reducedMotion)) return;
    smallDragon ??= createKit(ROSE);
    const girth = girthFor(minSide, height) * 0.56;
    // Always on the other side of the sky.
    const at =
      ORBIT_START +
      Math.PI +
      (age - ENTRANCE_DELAY - ENTRANCE_SECONDS) * ORBIT_PACE +
      0.3 * Math.sin(time * 0.19);
    const step = (girth * 0.05) / (width / 2);
    layLinks(orbitTrack(frame, girth, 0.05), at, step, girth, SMALL_LINKS);
    const late = smoothstep((age - ENTRANCE_SECONDS) / 1.5);
    const strength = shown * (frame.reducedMotion ? 1 : late) * alpha;
    drawDragon(
      ctx,
      smallDragon,
      SMALL_LINKS,
      SMALL_LINKS,
      girth,
      time + 5,
      0.5,
      strength
    );
  }

  function girthFor(minSide: number, height: number): number {
    return Math.min(minSide, height * 0.8) * GIRTH;
  }

  return {
    resize(width, height) {
      starCount = countForArea(width, height, 3_600, 80, MAX_STARS);
    },
    update({ dt, time, energy }) {
      // The clock went on without this scene: a new visit, a new entrance.
      if (time - lastTime > dt + 0.5) age = 0;
      lastTime = time;
      age += dt;
      const rush = 1 - smoothstep(age / 4);
      const pace = dt * (0.17 + 0.08 * energy + 0.35 * rush);
      for (let i = 0; i < starCount; i++) {
        const star = stars[i];
        if (!star) break;
        star.z -= pace;
        const reach = Math.max(Math.abs(star.x), Math.abs(star.y));
        const gone = (reach * LENS) / Math.max(star.z, NEAR) > 0.75;
        if (star.z <= NEAR || gone) placeStar(star, random(0.8, 1));
      }
    },
    draw(ctx, frame) {
      const { width, height, minSide, alpha } = frame;
      drawSky(ctx, frame);
      drawFarGalaxies(ctx, frame);
      drawStreams(ctx, frame);
      drawComets(ctx, frame);
      ctx.globalCompositeOperation = 'source-over';
      // The middle stays dark for the target and its ring.
      setAlpha(ctx, 0.5 * alpha);
      drawCentred(
        ctx,
        shade,
        width / 2,
        height * 0.52,
        Math.max(width, minSide) * 1.2,
        height * 0.62
      );
      drawSmallDragon(ctx, frame);
      drawMainDragon(ctx, frame);
    },
  };
};
