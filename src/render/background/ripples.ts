import { strokeSoftCircle } from './canvas';
import { fill } from './math';

const MAX_RIPPLES = 8;
const LIFE_SECONDS = 0.8;
/** Small and faint: the renderer draws the main ring of a hit. */
const START_RADIUS = 40;
const MAX_GROWTH = 75;
const MAX_ALPHA = 0.13;

interface Ripple {
  x: number;
  y: number;
  strength: number;
  /** Seconds. The ripple is free when it is over the life. */
  age: number;
}

/** Wide, faint rings from the places of the last hits. */
export class Ripples {
  private readonly pool = fill<Ripple>(MAX_RIPPLES, () => ({
    x: 0,
    y: 0,
    strength: 0,
    age: LIFE_SECONDS,
  }));
  private next = 0;

  add(x: number, y: number, strength: number): void {
    const ripple = this.pool[this.next];
    if (!ripple || !Number.isFinite(x) || !Number.isFinite(y)) return;
    this.next = (this.next + 1) % MAX_RIPPLES;
    ripple.x = x;
    ripple.y = y;
    ripple.strength = strength;
    ripple.age = 0;
  }

  clear(): void {
    for (const ripple of this.pool) ripple.age = LIFE_SECONDS;
  }

  update(dt: number): void {
    for (const ripple of this.pool) ripple.age += dt;
  }

  draw(ctx: CanvasRenderingContext2D, color: string): void {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = color;
    for (const { x, y, strength, age } of this.pool) {
      if (age >= LIFE_SECONDS) continue;
      const progress = age / LIFE_SECONDS;
      const spread = 1 - (1 - progress) ** 3;
      const radius = START_RADIUS + spread * MAX_GROWTH * strength;
      const alpha = MAX_ALPHA * (0.4 + 0.6 * strength) * (1 - progress) ** 2;
      strokeSoftCircle(ctx, x, y, radius, 2 + spread * 4, alpha);
    }
    ctx.restore();
  }
}
