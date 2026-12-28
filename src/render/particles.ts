import { GOLD, WHITE } from './color';
import { randomBetween, TAU } from './math';
import { stamp, type Sprite, type SpriteStore } from './sprites';

export const MAX_PARTICLES = 700;

/** With reduced motion, a burst keeps this part of its particles. */
const CALM_DENSITY = 0.25;
const COIN_EDGE = '#b9770e';

export type ParticleKind =
  /** Lights: drawn additively. */
  | 'glow'
  | 'spark'
  | 'snow'
  /** One large soft light that grows and goes. */
  | 'bloom'
  /** Solid pieces. */
  | 'confetti'
  | 'coin'
  | 'shard';

interface Particle {
  kind: ParticleKind;
  x: number;
  y: number;
  /** Pixels for each second. */
  vx: number;
  vy: number;
  ageMs: number;
  lifeMs: number;
  size: number;
  gravity: number;
  drag: number;
  rotation: number;
  spin: number;
  color: string;
  sprite: Sprite | null;
}

export interface Burst {
  kind: ParticleKind;
  x: number;
  y: number;
  count: number;
  colors: readonly string[];
  speed: readonly [number, number];
  lifeMs: readonly [number, number];
  size: readonly [number, number];
  /** Pixels for each second squared. */
  gravity?: number;
  /** Part of the speed that is lost: a higher value stops the particle sooner. */
  drag?: number;
  /** Middle of the direction. The default spread is a full circle. */
  angle?: number;
  spread?: number;
  /** The particles start on a circle of this radius. */
  startRadius?: number;
}

const isLight = (kind: ParticleKind): boolean =>
  kind === 'glow' || kind === 'spark' || kind === 'snow' || kind === 'bloom';

const createParticle = (): Particle => ({
  kind: 'glow',
  x: 0,
  y: 0,
  vx: 0,
  vy: 0,
  ageMs: 0,
  lifeMs: 1,
  size: 1,
  gravity: 0,
  drag: 0,
  rotation: 0,
  spin: 0,
  color: WHITE,
  sprite: null,
});

export class ParticleSystem {
  calm = false;
  /** The first `count` items are alive. The rest wait for use. */
  private readonly pool: Particle[] = Array.from(
    { length: MAX_PARTICLES },
    createParticle
  );
  private alive = 0;

  constructor(private readonly sprites: SpriteStore) {}

  get count(): number {
    return this.alive;
  }

  clear(): void {
    this.alive = 0;
  }

  burst(options: Burst): void {
    const {
      kind,
      colors,
      speed,
      lifeMs,
      size,
      gravity = 0,
      drag = 0,
      angle = 0,
      spread = TAU,
      startRadius = 0,
    } = options;
    // The random part keeps some of the particles that come one by one.
    const count = this.calm
      ? Math.floor(options.count * CALM_DENSITY + Math.random())
      : Math.round(options.count);
    for (let i = 0; i < count; i++) {
      const p = this.pool[this.alive];
      if (!p) return;
      this.alive++;
      const direction = angle + (Math.random() - 0.5) * spread;
      const velocity = randomBetween(speed[0], speed[1]);
      const cos = Math.cos(direction);
      const sin = Math.sin(direction);
      p.kind = kind;
      p.x = options.x + cos * startRadius;
      p.y = options.y + sin * startRadius;
      p.vx = cos * velocity;
      p.vy = sin * velocity;
      p.ageMs = 0;
      p.lifeMs = Math.max(1, randomBetween(lifeMs[0], lifeMs[1]));
      p.size = randomBetween(size[0], size[1]);
      p.gravity = gravity;
      p.drag = drag;
      p.rotation = Math.random() * TAU;
      p.spin = randomBetween(-9, 9);
      p.color = colors[Math.floor(Math.random() * colors.length)] ?? WHITE;
      p.sprite = this.spriteFor(kind, p.color);
    }
  }

  update(dtMs: number, floorY: number): void {
    const dt = dtMs / 1000;
    let i = 0;
    while (i < this.alive) {
      const p = this.pool[i] as Particle;
      p.ageMs += dtMs;
      if (p.ageMs >= p.lifeMs || (p.vy > 0 && p.y > floorY + 40)) {
        this.release(i);
        continue;
      }
      if (p.drag > 0) {
        const keep = Math.exp(-p.drag * dt);
        p.vx *= keep;
        p.vy *= keep;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rotation += p.spin * dt;
      if (p.kind === 'snow' || p.kind === 'confetti') {
        p.x += Math.sin(p.rotation) * 26 * dt;
      }
      i++;
    }
  }

  draw(ctx: CanvasRenderingContext2D): void {
    if (this.alive === 0) return;
    ctx.save();
    for (let i = 0; i < this.alive; i++) {
      const p = this.pool[i] as Particle;
      if (!isLight(p.kind)) drawSolid(ctx, p);
    }
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (let i = 0; i < this.alive; i++) {
      const p = this.pool[i] as Particle;
      if (isLight(p.kind)) drawLight(ctx, p);
    }
    ctx.restore();
  }

  /** The last live particle takes the free place, so nothing has to move. */
  private release(index: number): void {
    this.alive--;
    const gone = this.pool[index] as Particle;
    this.pool[index] = this.pool[this.alive] as Particle;
    this.pool[this.alive] = gone;
  }

  private spriteFor(kind: ParticleKind, color: string): Sprite | null {
    if (kind === 'glow' || kind === 'snow') return this.sprites.spark(color);
    if (kind === 'bloom') return this.sprites.glow(color);
    return null;
  }
}

function drawLight(ctx: CanvasRenderingContext2D, p: Particle): void {
  const left = 1 - p.ageMs / p.lifeMs;
  if (p.kind === 'spark') {
    ctx.globalAlpha = Math.min(1, left * 1.8);
    ctx.strokeStyle = p.color;
    ctx.lineWidth = p.size * (0.4 + 0.6 * left);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x - p.vx * 0.035, p.y - p.vy * 0.035);
    ctx.stroke();
    return;
  }
  if (!p.sprite) return;
  if (p.kind === 'bloom') {
    ctx.globalAlpha = left * left;
    stamp(ctx, p.sprite, p.x, p.y, p.size * (1.15 - 0.55 * left));
    return;
  }
  // Snow comes and goes slowly. A light is brightest at the start.
  ctx.globalAlpha =
    p.kind === 'snow'
      ? Math.min(1, left * 2, (1 - left) * 6) * 0.8
      : Math.min(1, left * 1.6);
  const shrink = p.kind === 'snow' ? 1 : 0.35 + 0.65 * left;
  stamp(ctx, p.sprite, p.x, p.y, p.size * 3.4 * shrink);
}

function drawSolid(ctx: CanvasRenderingContext2D, p: Particle): void {
  ctx.globalAlpha = Math.min(1, (1 - p.ageMs / p.lifeMs) * 2.5);
  ctx.fillStyle = p.color;
  if (p.kind === 'coin') {
    const turn = Math.max(0.12, Math.abs(Math.cos(p.rotation)));
    ctx.fillStyle = COIN_EDGE;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, p.size * turn, p.size, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = turn > 0.85 ? '#fff3b0' : GOLD;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, p.size * turn * 0.74, p.size * 0.78, 0, 0, TAU);
    ctx.fill();
    return;
  }
  // The corners are worked out by hand: a save and a restore for each piece
  // would cost more.
  const cos = Math.cos(p.rotation) * p.size;
  const sin = Math.sin(p.rotation) * p.size;
  ctx.beginPath();
  if (p.kind === 'shard') {
    ctx.moveTo(p.x + cos, p.y + sin);
    ctx.lineTo(p.x - cos * 0.7 - sin * 0.45, p.y - sin * 0.7 + cos * 0.45);
    ctx.lineTo(p.x - cos * 0.35 + sin * 0.6, p.y - sin * 0.35 - cos * 0.6);
  } else {
    // The paper turns over while it falls.
    const flip = Math.sin(p.rotation * 1.7) * 0.55;
    ctx.moveTo(p.x + cos - sin * flip, p.y + sin + cos * flip);
    ctx.lineTo(p.x - cos - sin * flip, p.y - sin + cos * flip);
    ctx.lineTo(p.x - cos + sin * flip, p.y - sin - cos * flip);
    ctx.lineTo(p.x + cos + sin * flip, p.y + sin - cos * flip);
  }
  ctx.closePath();
  ctx.fill();
}
