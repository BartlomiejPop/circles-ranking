import {
  createGlow,
  createLightBar,
  drawCentred,
  setAlpha,
  type Sprite,
} from '../canvas';
import { fill, fract, lerp, random, smoothstep, TAU } from '../math';
import type { SceneFactory } from '../types';
import {
  createPart,
  drawPart,
  type LegShape,
  limbOutline,
  noise,
  paintCanvas,
  type Part,
  type Point,
  Puppet,
  reveal,
  solid,
  solveLeg,
  traceBlade,
  traceShape,
} from './midShared';

const DETAIL = 2.4;
const BLACK = '#18211f';
/** A little lighter, so that the arm shows in front of the chest. */
const NEAR_BLACK = '#25312d';
const FAR_BLACK = '#0d1413';
const JOINTS = 7;

interface Tone {
  light: string;
  mid: string;
  dark: string;
}

const TONES: readonly Tone[] = [
  { light: '#2c6e50', mid: '#235c44', dark: '#1a4a38' },
  { light: '#43895a', mid: '#2f6e48', dark: '#1b4a34' },
  { light: '#6ba257', mid: '#417c43', dark: '#1d4a2f' },
];

const createStem = ({ light, mid, dark }: Tone): Sprite =>
  paintCanvas(48, 896, ctx => {
    const body = ctx.createLinearGradient(6, 0, 42, 0);
    body.addColorStop(0, dark);
    body.addColorStop(0.3, light);
    body.addColorStop(0.55, mid);
    body.addColorStop(1, dark);
    const tall = 896 / JOINTS;
    for (let i = 0; i < JOINTS; i++) {
      const y = i * tall;
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.moveTo(6, y + 3);
      ctx.quadraticCurveTo(12, y + tall / 2, 6, y + tall - 3);
      ctx.lineTo(42, y + tall - 3);
      ctx.quadraticCurveTo(36, y + tall / 2, 42, y + 3);
      ctx.fill();
      ctx.fillStyle = dark;
      ctx.fillRect(5, y + tall - 5, 38, 5);
      ctx.fillStyle = light;
      ctx.fillRect(5, y, 38, 3);
    }
  });

/** A twig with leaves that hang down, from its root at the left. */
const createSpray = ({ light, mid, dark }: Tone): Sprite =>
  paintCanvas(220, 200, ctx => {
    ctx.translate(4, 60);
    ctx.strokeStyle = mid;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(50, -26, 110, -4);
    ctx.stroke();
    const leaves = [
      [30, -12, 1.25, 80, dark],
      [60, -17, 1.05, 95, mid],
      [82, -14, 0.75, 100, light],
      [108, -4, 0.35, 98, mid],
      [106, -5, 0.95, 105, dark],
      [70, -16, -0.35, 80, light],
      [40, -14, 0.5, 70, mid],
    ] as const;
    for (const [x, y, angle, length, color] of leaves) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.fillStyle = color;
      traceBlade(ctx, length, 9, 6);
      ctx.fill();
      ctx.restore();
    }
  });

const createLeaf = (): Sprite =>
  paintCanvas(96, 32, ctx => {
    ctx.translate(2, 16);
    ctx.fillStyle = '#86b85c';
    traceBlade(ctx, 90, 11, 2);
    ctx.fill();
    ctx.strokeStyle = '#4f8544';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(45, 0, 88, 2);
    ctx.stroke();
  });

/** Ferns and grass that hide the feet of the stems. */
const createGrass = (color: string): Sprite =>
  paintCanvas(512, 160, ctx => {
    ctx.fillStyle = color;
    ctx.fillRect(0, 118, 512, 42);
    for (let i = 0; i < 90; i++) {
      ctx.save();
      ctx.translate((i / 90) * 512, 132);
      ctx.rotate(-Math.PI / 2 + (noise(i) - 0.5) * 1.3);
      const length = 45 + 75 * noise(i + 100);
      traceBlade(ctx, length, 4, (noise(i + 50) - 0.5) * 40);
      ctx.fill();
      ctx.restore();
    }
  });

function furGradient(
  ctx: CanvasRenderingContext2D,
  top: number,
  bottom: number
): CanvasGradient {
  const gradient = ctx.createLinearGradient(-20, top, 10, bottom);
  gradient.addColorStop(0, '#b3c0ae');
  gradient.addColorStop(0.6, '#93a492');
  gradient.addColorStop(1, '#687b6e');
  return gradient;
}

interface PandaParts {
  torso: Part;
  head: Part;
  jaw: Part;
}

function createPandaParts(): PandaParts {
  const torso = createPart(-70, -105, 50, 8, DETAIL, ctx => {
    ctx.fillStyle = furGradient(ctx, -90, 0);
    traceShape(
      ctx,
      [
        [-40, -2, 0.4],
        [-54, -18],
        [-55, -42],
        [-43, -68],
        [-22, -88],
        [4, -92],
        [22, -80],
        [32, -56],
        [34, -30],
        [28, -8],
        [6, 0, 0.2],
      ],
      { length: 3 }
    );
    ctx.fill();
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = BLACK;
    traceShape(
      ctx,
      [
        [-36, -100],
        [-34, -78],
        [-18, -64],
        [4, -56],
        [40, -46],
        [44, -78],
        [20, -104],
      ],
      { length: 3 }
    );
    ctx.fill();
  });

  const head = createPart(-50, -62, 60, 28, DETAIL * 1.3, ctx => {
    const ear = (x: number, y: number, color: string): void => {
      ctx.fillStyle = color;
      traceShape(
        ctx,
        [
          [x - 10, y + 6],
          [x - 11, y - 6],
          [x - 1, y - 12],
          [x + 9, y - 6],
          [x + 9, y + 7],
        ],
        { length: 1.6 }
      );
      ctx.fill();
    };
    ear(13, -39, FAR_BLACK);
    const fur = ctx.createLinearGradient(-5, -42, 5, 16);
    fur.addColorStop(0, '#bfcab7');
    fur.addColorStop(1, '#869988');
    ctx.fillStyle = fur;
    traceShape(
      ctx,
      [
        [-31, -10],
        [-28, -28],
        [-13, -41],
        [6, -42],
        [21, -33, 0.4],
        [28, -21, 0],
        [40, -17, 0],
        [47, -10, 0],
        [45, -2, 0],
        [32, 1, 0],
        [18, 10, 1.4],
        [0, 15, 1.6],
        [-20, 9, 1.4],
      ],
      { length: 2.6 }
    );
    ctx.fill();
    ctx.fillStyle = BLACK;
    traceShape(ctx, [
      [10, -22],
      [17, -27],
      [24, -23],
      [24, -16],
      [17, -10],
      [9, -7],
      [6, -12],
    ]);
    ctx.fill();
    ctx.fillStyle = '#e8f0dc';
    ctx.beginPath();
    ctx.ellipse(20.5, -20.5, 1.4, 1.2, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#101615';
    traceShape(ctx, [
      [40, -17],
      [46, -15],
      [49, -10],
      [45, -8],
      [41, -11],
    ]);
    ctx.fill();
    ear(-17, -36, BLACK);
  });

  const jaw = createPart(8, -10, 50, 16, DETAIL * 1.3, ctx => {
    ctx.fillStyle = '#7a8d7d';
    traceShape(
      ctx,
      [
        [12, -6],
        [42, -5],
        [42, 1],
        [32, 6],
        [16, 9],
      ],
      { length: 1.2 }
    );
    ctx.fill();
  });
  return { torso, head, jaw };
}

const ARM: LegShape = {
  x: 8,
  y: -70,
  upper: 32,
  lower: 34,
  foot: 4,
  bend: -1,
  widths: [14, 12, 9.5, 8],
};
const LEG: LegShape = {
  x: -8,
  y: -20,
  upper: 30,
  lower: 30,
  foot: 5,
  bend: -1,
  widths: [18, 15, 11.5, 10],
};

function drawLimb(
  ctx: CanvasRenderingContext2D,
  shape: LegShape,
  x: number,
  y: number,
  color: string
): void {
  ctx.fillStyle = color;
  const joints = solveLeg(shape, x, y, 0);
  // A round end needs one more joint past the paw.
  const [from, to] = [joints[1]!, joints[3]!];
  const long = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1;
  const end: Point = [
    to[0] + ((to[0] - from[0]) / long) * 6,
    to[1] + ((to[1] - from[1]) / long) * 6,
  ];
  traceShape(ctx, limbOutline([...joints, end], [...shape.widths, 5]), {
    length: 1.6,
    steps: 6,
    flow: [-0.3, 0.4],
  });
  ctx.fill();
}

/** 1: the snack is at the mouth. 0: the panda looks at it. */
function biteAt(time: number): number {
  const cycle = fract(time / 6.5);
  return smoothstep(cycle * 9) * smoothstep((0.8 - cycle) * 9);
}

/** A panda that sits, looks to the right and eats. */
function createEater(
  parts: PandaParts,
  stem: Sprite,
  spray: Sprite,
  detail: number
) {
  const puppet = new Puppet(-75, -160, 115, 10, detail, '#e4ffc0', 0.5);
  return {
    pose(time: number): void {
      const bite = biteAt(time);
      const chew = Math.sin(time * 9) * (0.35 + 0.65 * bite);
      const breathe = Math.sin(time * 1.5);
      puppet.pose(ctx => {
        drawLimb(ctx, { ...LEG, x: 0 }, 58, -13, FAR_BLACK);
        const handX = lerp(56, 53, bite) + 1.5 * chew * bite;
        const handY = lerp(-58, -80, bite) + 1.2 * chew * bite;
        drawLimb(ctx, { ...ARM, x: 16 }, handX + 8, handY + 22, FAR_BLACK);
        ctx.save();
        ctx.scale(1 + 0.008 * breathe, 1 + 0.01 * breathe);
        drawPart(ctx, parts.torso);
        ctx.restore();

        // One foot rocks while the panda eats.
        const rock = 0.08 * Math.sin(time * 1.9);
        drawLimb(ctx, LEG, 48, -9, BLACK);
        ctx.save();
        ctx.translate(53, -4);
        ctx.rotate(0.18 + rock);
        ctx.fillStyle = BLACK;
        traceShape(
          ctx,
          [
            [-9, 3],
            [-9, -16],
            [-1, -27],
            [8, -22],
            [10, -6],
            [6, 4],
          ],
          { length: 1.2 }
        );
        ctx.fill();
        ctx.fillStyle = '#46524d';
        ctx.beginPath();
        ctx.ellipse(6, -10, 2.2, 6, 0.1, 0, TAU);
        ctx.fill();
        ctx.restore();

        ctx.save();
        ctx.translate(8, -96 + breathe * 0.8);
        ctx.rotate(lerp(0.2, 0.06, bite) + 0.012 * chew);
        ctx.save();
        ctx.translate(14, 0);
        ctx.rotate(0.12 + 0.1 * chew);
        ctx.translate(-14, 0);
        drawPart(ctx, parts.jaw);
        ctx.restore();
        drawPart(ctx, parts.head);
        ctx.restore();

        ctx.save();
        ctx.translate(handX, handY);
        ctx.rotate(lerp(0.75, 0.42, bite) + 0.03 * chew);
        ctx.drawImage(stem, -4, -34, 8, 90);
        ctx.rotate(-0.9);
        ctx.drawImage(spray, 14, -44, 46, 42);
        ctx.restore();
        drawLimb(ctx, ARM, handX - 3, handY + 4, NEAR_BLACK);
      });
    },
    draw: puppet.draw.bind(puppet),
  };
}

const CLIMB_SECONDS = 15;

/** A small panda that goes up a stem in pulls, rests, and slides down. */
function createClimber(parts: PandaParts) {
  const puppet = new Puppet(-75, -160, 90, 40, 1.8, '#e4ffc0', 0.4);
  const stemX = 46;
  return {
    stemX,
    /** 0 at the foot, 1 at the top. */
    height(time: number): number {
      const at = fract(time / CLIMB_SECONDS);
      const pulls = Math.min(at / 0.6, 1) * 5;
      const up = (Math.floor(pulls) + smoothstep(fract(pulls) * 1.6)) / 5;
      return Math.min(up, 1) * (1 - smoothstep((at - 0.8) / 0.12));
    },
    pose(time: number): void {
      const at = fract(time / CLIMB_SECONDS);
      const climbing = at < 0.6 ? 1 : 0;
      const pull = Math.sin(Math.PI * fract((at / 0.6) * 5)) * climbing;
      const side = Math.floor((at / 0.6) * 5) % 2 ? 1 : -1;
      const near = pull * 13 * side;
      puppet.pose(ctx => {
        drawLimb(ctx, { ...ARM, x: 14 }, stemX, -92 + near, FAR_BLACK);
        drawLimb(ctx, { ...LEG, x: 2 }, stemX - 2, -16 - near, FAR_BLACK);
        ctx.save();
        ctx.rotate(0.03 * pull * side);
        drawPart(ctx, parts.torso);
        ctx.restore();
        drawLimb(ctx, LEG, stemX - 3, -6 + near, BLACK);
        ctx.save();
        ctx.translate(2, -98);
        ctx.rotate(-0.25 + 0.08 * Math.sin(time * 1.3));
        drawPart(ctx, parts.jaw);
        drawPart(ctx, parts.head);
        ctx.restore();
        drawLimb(ctx, ARM, stemX - 2, -78 - near, NEAR_BLACK);
      });
    },
    draw: puppet.draw.bind(puppet),
  };
}

interface Stem {
  layer: 0 | 1 | 2;
  x: number;
  /** Half of the width, as a part of the shorter side. */
  half: number;
  lean: number;
  phase: number;
  /** Moves the joints up, so that they do not make rows. */
  shift: number;
  sprays: { at: number; side: number; size: number }[];
}

const LAYER_COUNT = [9, 6, 0] as const;

function createStems(aspect: number): Stem[] {
  const stems: Stem[] = [];
  const add = (layer: 0 | 1 | 2, x: number, seed: number): void => {
    stems.push({
      layer,
      x,
      half: [0.012, 0.02, 0.034][layer]! * (0.85 + 0.3 * noise(seed)),
      lean: (noise(seed + 1) - 0.5) * 0.09,
      phase: noise(seed + 2) * TAU,
      shift: noise(seed + 5) * 0.15,
      sprays: fill(layer === 0 ? 2 : 3, i => ({
        at: (JOINTS - (layer === 2 ? 0 : 1) - i * (layer ? 1 : 2)) / JOINTS,
        side: (i + Math.round(noise(seed + 3))) % 2 ? 1 : -1,
        size: ([0.2, 0.27, 0.36][layer] ?? 0.2) * (0.8 + 0.4 * noise(seed + i)),
      })),
    });
  };
  const wide = Math.min(Math.max(aspect, 1), 2.2);
  for (const layer of [0, 1] as const) {
    const count = Math.round(LAYER_COUNT[layer] * wide);
    for (let i = 0; i < count; i++) {
      add(
        layer,
        (i + 0.2 + 0.6 * noise(i + layer * 50)) / count,
        i * 7 + layer
      );
    }
  }
  add(2, 0.03, 301);
  add(2, 0.9, 323);
  return stems;
}

/** Stage 4: a bamboo wood with mist, and pandas that eat and climb. */
export const createBambooPanda: SceneFactory = ({ accent }) => {
  const stemSprites = TONES.map(createStem);
  const spraySprites = TONES.map(createSpray);
  const leafSprite = createLeaf();
  const backGrass = createGrass('#0f3a2a');
  const frontGrass = createGrass('#07231a');
  const mist = createGlow('#7fc3a0');
  const shaft = createLightBar(accent);
  const parts = createPandaParts();
  const eater = createEater(parts, stemSprites[2]!, spraySprites[2]!, DETAIL);
  const child = createEater(parts, stemSprites[2]!, spraySprites[2]!, 1.7);
  const climber = createClimber(parts);
  const leaves = fill(34, i => ({
    x: Math.random(),
    y: Math.random(),
    size: random(0.035, 0.065),
    pace: random(0.045, 0.085),
    phase: random(0, TAU),
    from: i < 10 ? 0 : 0.1 + 0.75 * ((i - 10) / 24),
  }));
  let stems = createStems(1);

  return {
    resize(width, height) {
      if (width > 0 && height > 0) stems = createStems(width / height);
    },
    update() {},
    draw(ctx, { width, height, minSide, time, energy, crowd, alpha }) {
      const drawStem = (stem: Stem): void => {
        const { layer, phase } = stem;
        const tall = height * (1.12 + stem.shift * 1.4);
        const gust = 1 + 0.5 * Math.sin(time * 0.23 + stem.x * 3);
        const sway =
          gust * (0.006 + 0.005 * layer) * Math.sin(time * 0.75 + phase);
        const half = stem.half * minSide;
        ctx.save();
        ctx.translate(stem.x * width, height * 1.04);
        ctx.rotate(stem.lean * (layer === 2 ? 0.4 : 1) + sway);
        ctx.drawImage(stemSprites[layer]!, -half, -tall, half * 2, tall);
        for (const { at, side, size } of stem.sprays) {
          const long = size * minSide;
          ctx.save();
          ctx.translate(side * half * 0.6, -tall * at);
          ctx.scale(side, 1);
          ctx.rotate(0.08 * Math.sin(time * 1.3 + phase + at * 9) + sway * 4);
          ctx.drawImage(
            spraySprites[layer]!,
            0,
            -long * 0.27,
            long,
            long * 0.91
          );
          ctx.restore();
        }
        ctx.restore();
      };
      const drawMist = (from: number, to: number): void => {
        for (let i = from; i < to; i++) {
          const across = fract(time * 0.011 * (1 + (i % 3) * 0.35) + i * 0.37);
          setAlpha(ctx, (0.13 + 0.05 * Math.sin(time * 0.3 + i)) * alpha);
          drawCentred(
            ctx,
            mist,
            (across * 2 - 0.5) * width,
            height * (0.42 + 0.085 * i),
            Math.max(width, minSide) * 1.3,
            minSide * 0.36
          );
        }
      };
      const drawGrass = (sprite: Sprite, tall: number): void => {
        const long = tall * 3.2;
        for (let x = 0; x < width; x += long) {
          ctx.drawImage(sprite, x, height - tall, long + 1, tall);
        }
      };

      for (const layer of [0, 1] as const) {
        setAlpha(ctx, (layer ? 0.72 : 0.6) * alpha);
        for (const stem of stems) if (stem.layer === layer) drawStem(stem);
        drawMist(layer * 3, layer * 3 + 3);
      }

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.rotate(0.32);
      for (let i = 0; i < 3; i++) {
        const glow =
          0.045 + 0.02 * Math.sin(time * 0.4 + i * 2) + 0.03 * energy;
        setAlpha(ctx, glow * alpha);
        ctx.drawImage(
          shaft,
          width * (0.22 + 0.33 * i),
          -height * 0.6,
          minSide * (0.16 + 0.07 * i),
          height * 1.7
        );
      }
      ctx.restore();

      setAlpha(ctx, alpha);
      drawGrass(backGrass, minSide * 0.24);

      setAlpha(ctx, solid(alpha));
      for (const stem of stems) if (stem.layer === 2) drawStem(stem);

      const climberShown = reveal(crowd, 0.4, 0.66);
      if (climberShown > 0.01) {
        const size = minSide * 0.0016;
        const trunk = stems.at(-1)!;
        const y = height * lerp(0.72, 0.5, climber.height(time));
        // The stem leans, so its middle moves with the height.
        const lean = trunk.lean * 0.4 * (height * 1.04 - y + 50 * size);
        climber.pose(time);
        climber.draw(
          ctx,
          trunk.x * width + lean - climber.stemX * size,
          y,
          size,
          climberShown * 0.92 * alpha,
          1
        );
      }

      const ground = height - minSide * 0.075;
      const size = minSide * 0.0027;
      const seat = Math.max(width * 0.3, width / 2 - minSide * 0.55);
      eater.pose(time);
      eater.draw(ctx, seat, ground, size, solid(alpha), 1);
      const childShown = reveal(crowd, 0.76, 1);
      if (childShown > 0.01) {
        child.pose(time * 1.25 + 3);
        child.draw(
          ctx,
          seat + minSide * 0.44,
          ground + minSide * 0.01,
          size * 0.56,
          childShown * alpha,
          -1
        );
      }

      setAlpha(ctx, alpha);
      drawGrass(frontGrass, minSide * 0.13);

      for (const { x, y, size: long, pace, phase, from } of leaves) {
        const shown = from === 0 ? 1 : reveal(crowd, from - 0.1, from + 0.1);
        if (shown < 0.01) continue;
        const fall = fract(y + time * pace);
        const swing = Math.sin(time * 1.5 + phase);
        ctx.save();
        ctx.translate(
          fract(x + fall * 0.12) * width + swing * minSide * 0.05,
          (fall * 1.1 - 0.05) * height
        );
        ctx.rotate(swing * 0.8 + phase);
        // A flat leaf turns over while it falls.
        ctx.scale(1, 0.35 + 0.65 * Math.abs(Math.cos(time * 1.1 + phase)));
        setAlpha(ctx, 0.62 * shown * alpha);
        drawCentred(
          ctx,
          leafSprite,
          0,
          0,
          long * minSide,
          (long * minSide) / 3
        );
        ctx.restore();
      }
    },
  };
};
