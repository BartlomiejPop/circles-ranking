import {
  createGlow,
  createTwinkle,
  drawCentred,
  setAlpha,
  type Sprite,
} from '../canvas';
import { clamp, clamp01, fill, fract, lerp, random, TAU } from '../math';
import { mixColors, withAlpha } from '../palette';
import type { SceneFactory } from '../types';
import {
  addBlob,
  addFurryBlob,
  addLimb,
  arrive,
  bake,
  inSpace,
  Puppet,
  solid,
  type Coat,
  type Part,
  type Point,
} from './lateShared';

/** Where the path of the gates ends. */
const FAR_Y = 0.46;
const GATES = 7;
const GATE_GAP = 0.85;
const TAILS = 9;
const TAIL_JOINTS = 9;

const COAT: Coat = {
  rim: '#ffe3f2',
  light: [-1.1, -1.3],
  shade: '#4a1a55',
  shadeStrength: 0.6,
  furStrength: 0.14,
};
const FUR = '#cdb4d6';
const FUR_FAR = '#8d6fa0';
const MARK = '#d8386e';

/** A fox that sits and looks to the right. */
const BODY: readonly Point[] = [
  [8, -84],
  [-5, -70],
  [-17, -52],
  [-29, -34],
  [-37, -16],
  [-34, -2],
  [-14, 0],
  [8, -3],
  [20, -10],
  [27, -30],
  [33, -46],
  [35, -60],
  [30, -74],
  [22, -84],
];
const HEAD: readonly Point[] = [
  [-13, -4],
  [-7, -13],
  [4, -16],
  [13, -11],
  [21, -4],
  [34, 2],
  [39, 5],
  [37, 9],
  [26, 12],
  [14, 14],
  [5, 22, 1],
  [2, 16],
  [-7, 19, 1],
  [-9, 10],
];

interface FoxPose {
  head: Point;
  angle: number;
  twitch: number;
  time: number;
}

function foxParts({ head, angle, twitch, time }: FoxPose): Part[] {
  const inHead = (ctx: CanvasRenderingContext2D, shape: () => void) =>
    inSpace(ctx, head, angle, 1, shape);
  const breath = Math.sin(time * 1.5) * 0.8;
  const frontLeg = (ctx: CanvasRenderingContext2D, shift: number) => {
    addLimb(
      ctx,
      [
        [20 + shift, -50],
        [24 + shift, -28],
        [24 + shift, -12],
        [25 + shift, -3],
      ],
      [18, 11, 7, 7]
    );
    addBlob(ctx, [
      [20 + shift, -5],
      [27 + shift, -7],
      [34 + shift, -3],
      [33 + shift, 0],
      [21 + shift, 0],
    ]);
  };
  return [
    {
      color: FUR_FAR,
      shape: ctx =>
        inHead(ctx, () =>
          addBlob(ctx, [
            [1, -11],
            [4, -26],
            [10 - twitch, -41, 1],
            [15, -24],
            [14, -9],
          ])
        ),
    },
    { color: FUR_FAR, shape: ctx => frontLeg(ctx, 9) },
    { color: FUR, shape: ctx => addFurryBlob(ctx, BODY, 1.8, -0.4, 0.9) },
    { color: FUR, shape: ctx => frontLeg(ctx, 0) },
    {
      color: '#d6bfdd',
      shape: ctx => {
        addBlob(ctx, [
          [-34, -14],
          [-24, -33],
          [-8, -35],
          [6, -22],
          [6, -8],
          [14, -6],
          [20, -2],
          [18, 0],
          [-26, 0],
        ]);
      },
    },
    {
      color: '#e2cfe6',
      shape: ctx => {
        // The soft bib of a fox, in locks.
        addBlob(ctx, [
          [8, -80],
          [30, -80],
          [38 + breath, -64],
          [37 + breath, -52, 1],
          [32, -54],
          [31 + breath, -40, 1],
          [25, -47],
          [21, -34, 1],
          [17, -46],
          [11, -42, 1],
          [8, -58],
        ]);
      },
    },
    {
      color: '#dcc8e2',
      shape: ctx =>
        inHead(ctx, () => {
          addBlob(ctx, HEAD);
          addBlob(ctx, [
            [-11, -7],
            [-13, -24],
            [-9 - twitch * 1.6, -44, 1],
            [2, -28],
            [6, -13],
          ]);
        }),
    },
  ];
}

function paintFace(ctx: CanvasRenderingContext2D, pose: FoxPose): void {
  inSpace(ctx, pose.head, pose.angle, 1, () => {
    ctx.fillStyle = '#a8467c';
    ctx.beginPath();
    addBlob(ctx, [
      [-7, -14],
      [-9, -24],
      [-8 - pose.twitch * 1.6, -37, 1],
      [-1, -26],
      [2, -15],
    ]);
    ctx.fill();
    ctx.fillStyle = '#3a1030';
    ctx.beginPath();
    addBlob(ctx, [
      [35, 1],
      [40, 4],
      [38, 8],
      [34, 5],
    ]);
    ctx.fill();
    ctx.lineCap = 'round';
    ctx.strokeStyle = MARK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    // Closed eyes and red marks: a fox from a festival mask.
    ctx.moveTo(8, -3);
    ctx.quadraticCurveTo(13, 1, 18, -1);
    ctx.moveTo(1, 5);
    ctx.lineTo(10, 7);
    ctx.moveTo(1, 9.5);
    ctx.lineTo(9, 10.5);
    ctx.moveTo(7, -13);
    ctx.quadraticCurveTo(10, -10, 11, -7);
    ctx.stroke();
  });
}

const GATE_WIDTH = 480;
const GATE_HEIGHT = 420;

/** A torii gate. Its posts stand at x 90 and x 390. */
function paintGate(ctx: CanvasRenderingContext2D): void {
  const wood = ctx.createLinearGradient(0, 0, 0, GATE_HEIGHT);
  wood.addColorStop(0, '#93294a');
  wood.addColorStop(0.5, '#701c40');
  wood.addColorStop(1, '#3a0e30');
  ctx.fillStyle = wood;
  ctx.fillRect(60, 104, 360, 20);
  ctx.fillRect(228, 62, 24, 44);
  for (const [x, lean] of [
    [90, 8],
    [390, -8],
  ] as const) {
    ctx.beginPath();
    ctx.moveTo(x - 12 + lean, 50);
    ctx.lineTo(x + 12 + lean, 50);
    ctx.lineTo(x + 15, GATE_HEIGHT);
    ctx.lineTo(x - 15, GATE_HEIGHT);
    ctx.fill();
    ctx.fillStyle = '#1d0820';
    ctx.fillRect(x - 18, GATE_HEIGHT - 44, 36, 44);
    ctx.fillStyle = 'rgba(255, 170, 200, 0.28)';
    ctx.beginPath();
    ctx.moveTo(x - 12 + lean, 58);
    ctx.lineTo(x - 8 + lean, 58);
    ctx.lineTo(x - 11, GATE_HEIGHT - 44);
    ctx.lineTo(x - 15, GATE_HEIGHT - 44);
    ctx.fill();
    ctx.fillStyle = wood;
  }
  const beam = (top: number, thick: number, half: number, color: string) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(240 - half, top - 16);
    ctx.quadraticCurveTo(240 - half * 0.5, top + 2, 240, top + 2);
    ctx.quadraticCurveTo(240 + half * 0.5, top + 2, 240 + half, top - 16);
    ctx.lineTo(240 + half - 12, top + thick - 12);
    ctx.quadraticCurveTo(240 + half * 0.5, top + thick, 240, top + thick);
    ctx.quadraticCurveTo(
      240 - half * 0.5,
      top + thick,
      240 - half + 12,
      top + thick - 12
    );
    ctx.closePath();
    ctx.fill();
  };
  beam(44, 20, 208, '#8a2645');
  beam(26, 20, 224, '#24092a');
  ctx.strokeStyle = 'rgba(255, 180, 210, 0.3)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(18, 11);
  ctx.quadraticCurveTo(128, 28, 240, 28);
  ctx.quadraticCurveTo(352, 28, 462, 11);
  ctx.stroke();
  // A rope with paper strips.
  ctx.strokeStyle = '#80507c';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(100, 128);
  ctx.quadraticCurveTo(240, 176, 380, 128);
  ctx.stroke();
  ctx.fillStyle = '#8f6390';
  for (const [x, y] of [
    [150, 142],
    [210, 151],
    [270, 151],
    [330, 142],
  ] as const) {
    ctx.beginPath();
    ctx.moveTo(x - 5, y);
    ctx.lineTo(x + 5, y);
    ctx.lineTo(x + 2, y + 12);
    ctx.lineTo(x + 9, y + 12);
    ctx.lineTo(x + 5, y + 25);
    ctx.lineTo(x + 11, y + 25);
    ctx.lineTo(x + 1, y + 42);
    ctx.lineTo(x + 2, y + 28);
    ctx.lineTo(x - 5, y + 28);
    ctx.lineTo(x - 2, y + 14);
    ctx.lineTo(x - 8, y + 14);
    ctx.fill();
  }
}

/** A paper lantern: a soft box, so that nobody takes it for a target. */
function paintLantern(ctx: CanvasRenderingContext2D): void {
  const light = ctx.createLinearGradient(0, 14, 0, 84);
  light.addColorStop(0, '#a5486a');
  light.addColorStop(0.6, '#e08a72');
  light.addColorStop(1, '#f0b27c');
  ctx.fillStyle = light;
  ctx.beginPath();
  addBlob(ctx, [
    [14, 14, 1],
    [32, 10],
    [50, 14, 1],
    [54, 48],
    [47, 84, 1],
    [32, 87],
    [17, 84, 1],
    [10, 48],
  ]);
  ctx.fill();
  ctx.strokeStyle = 'rgba(90, 20, 60, 0.45)';
  ctx.lineWidth = 1.5;
  for (const y of [28, 42, 56, 70]) {
    ctx.beginPath();
    ctx.moveTo(11, y);
    ctx.quadraticCurveTo(32, y + 4, 53, y);
    ctx.stroke();
  }
  ctx.fillStyle = '#3a1030';
  ctx.fillRect(16, 9, 32, 5);
  ctx.fillRect(18, 84, 28, 4);
}

function paintPetal(ctx: CanvasRenderingContext2D): void {
  const gradient = ctx.createLinearGradient(0, 0, 32, 32);
  gradient.addColorStop(0, '#ffd3e6');
  gradient.addColorStop(1, '#e8689f');
  ctx.fillStyle = gradient;
  ctx.beginPath();
  addBlob(ctx, [
    [4, 28, 1],
    [5, 13],
    [15, 4],
    [25, 3, 1],
    [24, 8, 1],
    [29, 8, 1],
    [27, 18],
    [18, 26],
  ]);
  ctx.fill();
}

/** Fox-fire: a flame with a bent tip. */
function paintFlame(ctx: CanvasRenderingContext2D): void {
  for (const [scale, color, alpha] of [
    [1, '#5b6bff', 0.35],
    [0.76, '#62c8ff', 0.55],
    [0.46, '#d8f6ff', 0.75],
  ] as const) {
    ctx.save();
    ctx.translate(32, 88);
    ctx.scale(scale, scale);
    ctx.fillStyle = withAlpha(color, alpha);
    ctx.beginPath();
    addBlob(ctx, [
      [0, 0],
      [-17, -10],
      [-19, -30],
      [-8, -50],
      [6, -82, 1],
      [6, -58],
      [18, -36],
      [16, -10],
    ]);
    ctx.fill();
    ctx.restore();
  }
}

/** A cherry branch that comes in from the top left corner. */
function paintBranch(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = '#1a0720';
  ctx.beginPath();
  const twigs: readonly (readonly [readonly Point[], number])[] = [
    [
      [
        [-10, 20],
        [60, 44],
        [130, 40],
        [210, 74],
        [290, 78],
      ],
      15,
    ],
    [
      [
        [70, 44],
        [104, 84],
        [150, 104],
        [180, 142],
      ],
      9,
    ],
    [
      [
        [150, 48],
        [190, 30],
        [244, 30],
      ],
      6,
    ],
    [
      [
        [20, 30],
        [38, 84],
        [66, 126],
      ],
      8,
    ],
  ];
  for (const [joints, thick] of twigs) {
    addLimb(
      ctx,
      joints,
      joints.map((_, i) => thick * (1 - i / joints.length))
    );
  }
  ctx.fill();
  const colors = ['#7d2c62', '#a84a80', '#c96c9b'];
  for (let i = 0; i < 230; i++) {
    const [joints] = twigs[i % twigs.length] as (typeof twigs)[number];
    const along = random(0.15, 1) * (joints.length - 1);
    const at = Math.min(Math.floor(along), joints.length - 2);
    const a = joints[at] as Point;
    const b = joints[at + 1] as Point;
    const x = lerp(a[0], b[0], along - at) + random(-17, 17);
    const y = lerp(a[1], b[1], along - at) + random(-13, 17);
    const size = random(3, 6.5);
    const turn = random(0, TAU);
    ctx.fillStyle = colors[Math.floor((i / 230) * colors.length)] ?? '#a84a80';
    setAlpha(ctx, 0.9);
    ctx.beginPath();
    for (let petal = 0; petal < 5; petal++) {
      const angle = turn + (petal / 5) * TAU;
      const px = x + Math.cos(angle) * size * 0.6;
      const py = y + Math.sin(angle) * size * 0.6;
      ctx.moveTo(px + size * 0.5, py);
      ctx.arc(px, py, size * 0.5, 0, TAU);
    }
    ctx.fill();
  }
}

function paintWoods(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  minSide: number
): void {
  const far = height * FAR_Y;
  const ground = ctx.createLinearGradient(0, far, 0, height);
  ground.addColorStop(0, withAlpha('#4a1048', 0));
  ground.addColorStop(0.2, '#3a0d3d');
  ground.addColorStop(1, '#15051f');
  ctx.fillStyle = ground;
  ctx.fillRect(0, far, width, height - far);

  // Old cedars at both sides, darker when they are near.
  for (const [layer, color] of ['#3d1148', '#2b0b38', '#1c0728'].entries()) {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const away = 0.17 + layer * 0.12 + Math.floor(i / 2) * 0.13;
      const x = width / 2 + side * (away * width + random(0, minSide * 0.04));
      const thick = minSide * (0.018 + layer * 0.016) * random(0.8, 1.2);
      const foot = far + height * (0.05 + layer * 0.07);
      const lean = random(-0.3, 0.3) * thick;
      addLimb(
        ctx,
        [
          [x + lean * 2, -20],
          [x + lean, far * 0.5],
          [x, foot - thick * 2],
          [x, foot],
        ],
        [thick * 0.8, thick, thick * 1.25, thick * 2.4]
      );
    }
    ctx.fill();
  }

  // The stone path goes to the end of the gates.
  const stones = 15;
  for (let i = 0; i < stones; i++) {
    const near = 5.5 / (1 + i * 0.55);
    const next = 5.5 / (1 + (i + 0.86) * 0.55);
    const y = far + height * 0.1 * near;
    const top = far + height * 0.1 * next;
    const half = minSide * 0.075 * near;
    const halfTop = minSide * 0.075 * next;
    ctx.fillStyle = withAlpha('#8a4a80', 0.3 - i * 0.014);
    ctx.beginPath();
    addBlob(ctx, [
      [width / 2 - half, y, 1],
      [width / 2 - halfTop, top, 1],
      [width / 2 + halfTop, top, 1],
      [width / 2 + half, y, 1],
    ]);
    ctx.fill();
  }
}

/** The colours of the tails when their magic wakes up. */
const TAIL_LIGHTS = [
  '#ff8fc4',
  '#c79bff',
  '#8fd0ff',
  '#ffb3d9',
  '#a9a0ff',
  '#ff9fb0',
  '#9fe4ff',
  '#e0a0ff',
  '#ffc2e0',
] as const;

const FOX_BOX = { left: -48, top: -140, right: 72, bottom: 4 };

/** Stage 8: a white fox with nine tails, on the path of the torii gates. */
export const createSpiritFox: SceneFactory = ({ accent, accentAlt }) => {
  const fox = new Puppet(FOX_BOX, COAT);
  const gate = bake(GATE_WIDTH * 1.5, GATE_HEIGHT * 1.5, ctx => {
    ctx.scale(1.5, 1.5);
    paintGate(ctx);
  });
  const lantern = bake(128, 192, ctx => {
    ctx.scale(2, 2);
    paintLantern(ctx);
  });
  const petal = bake(32, 32, paintPetal);
  const flame = bake(128, 192, ctx => {
    ctx.scale(2, 2);
    paintFlame(ctx);
  });
  const branch = bake(640, 360, ctx => {
    ctx.scale(2, 2);
    paintBranch(ctx);
  });
  const haze = createGlow(accent, 256);
  const warm = createGlow('#ff9a6a');
  const cold = createGlow('#6f8cff');
  const star = createTwinkle(accentAlt);
  const tailGlows = [accent, '#a98bff', '#7fc4ff'].map(color =>
    createGlow(color)
  );

  const stars = fill(26, () => ({
    x: Math.random(),
    y: random(0, 0.5),
    size: random(4, 11),
    phase: random(0, TAU),
  }));
  const lanterns = fill(12, i => ({
    x: fract(i * 0.382 + 0.08),
    y: Math.random(),
    size: random(0.03, 0.055),
    pace: random(0.008, 0.016),
    phase: random(0, TAU),
    full: i < 6 ? 0 : ((i % 3) + 1) / 3,
  }));
  const petals = fill(62, i => ({
    x: Math.random(),
    y: Math.random(),
    size: random(0.014, 0.034),
    fall: random(0.03, 0.075),
    turn: random(-1.6, 1.6),
    phase: random(0, TAU),
    full: i < 20 ? 0 : ((i % 3) + 1) / 3,
  }));
  const flames = fill(9, i => ({
    // Around the fox, from far left to far right.
    x: lerp(-0.62, 0.42, fract(i * 0.382)),
    y: random(0.03, 0.27),
    size: random(0.055, 0.09),
    phase: random(0, TAU),
    full: i < 2 ? 0 : i < 4 ? 1 / 3 : i < 7 ? 2 / 3 : 1,
  }));
  let woods: Sprite | null = null;

  function drawTails(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    unit: number,
    time: number,
    crowd: number,
    energy: number,
    alpha: number
  ): void {
    const tips: { x: number; y: number; lit: number; index: number }[] = [];
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(unit, unit);
    setAlpha(ctx, solid(alpha));
    for (let order = 0; order < TAILS; order++) {
      // From the outside to the middle, so that the fan has depth.
      const index = order % 2 === 0 ? order / 2 : TAILS - (order + 1) / 2;
      const part = index / (TAILS - 1);
      const base = lerp(-3.25, -1.2, part);
      const long = 150 + 18 * Math.sin(part * Math.PI) - (index % 2) * 10;
      const curl = lerp(0.95, -0.75, part);
      const joints: Point[] = [];
      let jx = -26 + part * 6;
      let jy = -12 - part * 4;
      for (let j = 0; j < TAIL_JOINTS; j++) {
        const s = j / (TAIL_JOINTS - 1);
        joints.push([jx, jy]);
        const wave =
          0.62 * s * Math.sin(time * 1.25 - s * 3.4 + index * 0.75) +
          0.24 * s * Math.sin(time * 2.1 - s * 5 + index * 1.9);
        // The tail bends out first and comes back at its tip, like an S.
        const angle = base + curl * (s * 1.5 - s * s * 1.9) + wave;
        jx += (Math.cos(angle) * long) / (TAIL_JOINTS - 1);
        jy += (Math.sin(angle) * long) / (TAIL_JOINTS - 1);
      }
      const width = (s: number, full: number) =>
        full *
        (0.2 + 0.8 * Math.sin(Math.PI * clamp01(s * 0.92 + 0.06) ** 1.5));
      const widths = (full: number) =>
        joints.map((_, j) =>
          j === TAIL_JOINTS - 1 ? 3 : width(j / (TAIL_JOINTS - 1), full)
        );
      // Two tails glow from the start. The crowd wakes the others.
      const wake = clamp01(2 + crowd * 7.2 - ((index * 4) % TAILS));
      const lit = wake * (0.72 + 0.28 * Math.sin(time * 1.6 + index * 1.3));
      const light = TAIL_LIGHTS[index] ?? accent;

      ctx.fillStyle = mixColors('#6a4486', light, 0.25 + 0.6 * lit);
      ctx.beginPath();
      addLimb(ctx, joints, widths(26));
      ctx.fill();
      ctx.fillStyle = mixColors('#8d72a6', '#cdb2dc', 0.3 + 0.4 * lit);
      ctx.beginPath();
      addLimb(ctx, joints, widths(20));
      ctx.fill();
      const end = joints.slice(5);
      ctx.fillStyle = mixColors('#8a5a9c', light, 0.2 + 0.8 * lit);
      ctx.beginPath();
      addLimb(
        ctx,
        end,
        end.map((_, j) => [0, 13, 13, 3][j] ?? 0)
      );
      ctx.fill();
      const [tipX, tipY] = joints[TAIL_JOINTS - 2] as Point;
      tips.push({ x: tipX, y: tipY, lit, index });
    }
    ctx.globalCompositeOperation = 'lighter';
    for (const tip of tips) {
      const sprite = tailGlows[tip.index % tailGlows.length];
      if (!sprite || tip.lit <= 0) continue;
      setAlpha(ctx, (0.15 + 0.08 * energy) * tip.lit * alpha);
      drawCentred(ctx, sprite, tip.x, tip.y, 78);
    }
    ctx.restore();
  }

  return {
    resize(width, height) {
      if (width <= 0 || height <= 0) return;
      const minSide = Math.min(width, height);
      fox.resize(minSide * 0.00225);
      woods = bake(width, height, ctx =>
        paintWoods(ctx, width, height, minSide)
      );
    },
    update() {},
    draw(ctx, { width, height, minSide, time, energy, crowd, alpha }) {
      const body = solid(alpha);
      const farY = FAR_Y * height;
      const middle = width / 2;

      ctx.globalCompositeOperation = 'lighter';
      for (const { x, y, size, phase } of stars) {
        setAlpha(ctx, (0.4 + 0.35 * Math.sin(time * 1.2 + phase)) * alpha);
        drawCentred(ctx, star, x * width, y * height, size);
      }
      ctx.globalCompositeOperation = 'source-over';
      if (woods) {
        setAlpha(ctx, body);
        ctx.drawImage(woods, 0, 0, width, height);
      }
      ctx.globalCompositeOperation = 'lighter';
      const breath = Math.sin(time * 0.7);
      setAlpha(ctx, (0.2 + 0.04 * breath + 0.06 * energy) * alpha);
      drawCentred(ctx, haze, middle, farY, minSide * 1.5, height * 0.5);
      ctx.globalCompositeOperation = 'source-over';

      // The view glides through the gates for ever, the far ones first.
      const glide = fract(time * 0.075);
      const span = Math.min(width, height * 0.8);
      for (let i = GATES - 1; i >= 0; i--) {
        const depth = 0.62 + (i + 1 - glide) * GATE_GAP;
        const size = 1 / depth;
        const wide = span * 1.62 * size;
        const tall = Math.min((wide * GATE_HEIGHT) / GATE_WIDTH, height * size);
        const foot = farY + height * 0.36 * size;
        const fog = clamp01((GATES - i - 1 + glide) / 2.2);
        const near = clamp01((depth - 0.62) / 0.5);
        setAlpha(ctx, fog * near * (0.55 + 0.4 * clamp(size, 0, 1)) * body);
        ctx.drawImage(gate, middle - wide / 2, foot - tall, wide, tall);
      }

      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 4; i++) {
        const drift = Math.sin(time * 0.23 + i * 1.9);
        setAlpha(ctx, (0.11 + 0.03 * drift) * alpha);
        drawCentred(
          ctx,
          haze,
          (0.12 + i * 0.26 + drift * 0.08) * width,
          height * (0.62 + i * 0.075),
          width * 0.95,
          height * 0.09
        );
      }

      for (const { x, y, size, pace, phase, full } of lanterns) {
        const here = full === 0 ? 1 : arrive(crowd, full);
        if (here <= 0) continue;
        const rise = fract(y - time * pace);
        const px = (x + 0.025 * Math.sin(time * 0.5 + phase)) * width;
        const py = (rise * 1.1 - 0.05) * height * 0.8;
        const tall = size * minSide * 1.5;
        const fade = here * clamp01(Math.sin(Math.PI * rise) * 3);
        const flicker = 0.85 + 0.15 * Math.sin(time * 5 + phase * 3);
        ctx.globalCompositeOperation = 'lighter';
        setAlpha(ctx, 0.3 * flicker * fade * alpha);
        drawCentred(ctx, warm, px, py, tall * 2.8);
        ctx.globalCompositeOperation = 'source-over';
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(0.1 * Math.sin(time * 0.9 + phase));
        setAlpha(ctx, 0.68 * flicker * fade * alpha);
        drawCentred(ctx, lantern, 0, 0, (tall * 2) / 3, tall);
        ctx.restore();
      }

      const unit = minSide * 0.00225;
      const foxX = middle + minSide * 0.09;
      const foxY = height * 0.925;
      ctx.globalCompositeOperation = 'lighter';
      setAlpha(ctx, (0.24 + 0.12 * crowd) * alpha);
      drawCentred(
        ctx,
        haze,
        foxX - unit * 40,
        foxY - unit * 70,
        unit * 420,
        unit * 330
      );
      ctx.globalCompositeOperation = 'source-over';
      drawTails(ctx, foxX, foxY, unit, time, crowd, energy, alpha);
      const look = Math.sin(time * 0.45);
      const pose: FoxPose = {
        head: [17, -91 - look * 1.5 + Math.sin(time * 1.5) * 0.6],
        angle: -0.06 - look * 0.14,
        twitch: Math.max(Math.sin(time * 2.3) - 0.75, 0) * 14,
        time,
      };
      fox.paint(foxParts(pose), face => paintFace(face, pose));
      fox.draw(ctx, foxX, foxY, body);

      ctx.globalCompositeOperation = 'lighter';
      for (const { x, y, size, phase, full } of flames) {
        const here = full === 0 ? 1 : arrive(crowd, full);
        if (here <= 0) continue;
        const px = foxX + (x + 0.03 * Math.sin(time * 0.6 + phase)) * minSide;
        const py =
          foxY - (y + 0.018 * Math.sin(time * 1.1 + phase * 2)) * minSide;
        const tall = size * minSide;
        const lick = 1 + 0.13 * Math.sin(time * 9 + phase);
        setAlpha(ctx, 0.34 * here * alpha);
        drawCentred(ctx, cold, px, py, tall * 2.6);
        // Added light over the white tails would be brighter than a target.
        ctx.globalCompositeOperation = 'source-over';
        setAlpha(ctx, 0.8 * here * alpha);
        ctx.save();
        ctx.translate(px, py + tall * 0.4);
        ctx.transform(1, 0, 0.2 * Math.sin(time * 4 + phase), 1, 0, 0);
        ctx.drawImage(
          flame,
          -tall / 3 / lick,
          -tall * lick,
          (tall * 2) / 3 / lick,
          tall * lick
        );
        ctx.restore();
        ctx.globalCompositeOperation = 'lighter';
      }
      ctx.globalCompositeOperation = 'source-over';

      const bough = minSide * 0.62;
      for (const side of [1, -1] as const) {
        ctx.save();
        ctx.translate(side === 1 ? 0 : width, side === 1 ? 0 : -bough * 0.1);
        ctx.scale(side, 1);
        ctx.rotate(0.025 * Math.sin(time * 0.6 + side));
        setAlpha(ctx, 0.9 * body);
        const long = side === 1 ? bough : bough * 0.72;
        ctx.drawImage(branch, -long * 0.03, -long * 0.03, long, long * 0.5625);
        ctx.restore();
      }

      for (const { x, y, size, fall, turn, phase, full } of petals) {
        const here = full === 0 ? 1 : arrive(crowd, full);
        if (here <= 0) continue;
        const drop = fract(y + time * fall);
        const sway = 0.04 * Math.sin(time * 0.9 + phase);
        const wide = size * minSide;
        ctx.save();
        ctx.translate(
          (fract(x + time * 0.018) * 1.1 - 0.05 + sway) * width,
          (drop * 1.1 - 0.05) * height
        );
        ctx.rotate(phase + time * turn);
        // A petal turns over in the air.
        ctx.scale(1, 0.35 + 0.65 * Math.abs(Math.sin(time * 1.3 + phase)));
        setAlpha(ctx, 0.62 * here * alpha);
        drawCentred(ctx, petal, 0, 0, wide);
        ctx.restore();
      }
    },
  };
};
