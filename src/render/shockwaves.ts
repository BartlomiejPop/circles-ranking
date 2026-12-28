import { easeOutCubic, lerp, TAU } from './math';

const MAX_WAVES = 40;

export interface Shockwave {
  x: number;
  y: number;
  /** A ring that closes has a `from` that is larger than `to`. */
  from: number;
  to: number;
  width: number;
  lifeMs: number;
  color: string;
  /** 0 to 1. The default is 1. */
  strength?: number;
}

interface LiveWave extends Shockwave {
  ageMs: number;
}

export class Shockwaves {
  private waves: LiveWave[] = [];

  add(wave: Shockwave): void {
    if (this.waves.length >= MAX_WAVES) this.waves.shift();
    this.waves.push({ ...wave, ageMs: 0 });
  }

  clear(): void {
    this.waves.length = 0;
  }

  update(dtMs: number): void {
    if (this.waves.length === 0) return;
    for (const wave of this.waves) wave.ageMs += dtMs;
    this.waves = this.waves.filter(wave => wave.ageMs < wave.lifeMs);
  }

  draw(ctx: CanvasRenderingContext2D): void {
    if (this.waves.length === 0) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const wave of this.waves) {
      const t = wave.ageMs / wave.lifeMs;
      const radius = Math.max(0, lerp(wave.from, wave.to, easeOutCubic(t)));
      const alpha = (1 - t) * (wave.strength ?? 1);
      const width = Math.max(0.5, wave.width * (1 - t * 0.8));
      ctx.strokeStyle = wave.color;
      ctx.beginPath();
      ctx.arc(wave.x, wave.y, radius, 0, TAU);
      // A wide weak line below a thin strong line looks like light.
      ctx.globalAlpha = alpha * 0.28;
      ctx.lineWidth = width * 3;
      ctx.stroke();
      ctx.globalAlpha = alpha;
      ctx.lineWidth = width;
      ctx.stroke();
    }
    ctx.restore();
  }
}
