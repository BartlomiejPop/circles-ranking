import type { GameState } from '../core/types';
import { getStage } from '../core/stages';
import { GOLD, WHITE, withAlpha } from './color';
import { TAU } from './math';
import { stamp, type SpriteStore } from './sprites';

const MAX_POINTS = 40;
/** Points that are closer than this give no useful direction. */
const MIN_STEP_PX = 2;

interface TrailPoint {
  x: number;
  y: number;
  ageMs: number;
}

/** The light behind the mouse. It gets longer and brighter with the multiplier. */
export class PointerTrail {
  enabled = true;
  /** Newest first. */
  private readonly points: TrailPoint[] = [];

  constructor(private readonly canvas: HTMLCanvasElement) {
    canvas.addEventListener('pointermove', this.onMove, { passive: true });
  }

  destroy(): void {
    this.canvas.removeEventListener('pointermove', this.onMove);
    this.clear();
  }

  clear(): void {
    this.points.length = 0;
  }

  update(multiplier: number, dtMs: number): void {
    const lifeMs = 90 + 35 * multiplier;
    for (const point of this.points) point.ageMs += dtMs;
    while ((this.points.at(-1)?.ageMs ?? 0) > lifeMs) this.points.pop();
  }

  draw(
    ctx: CanvasRenderingContext2D,
    sprites: SpriteStore,
    state: GameState
  ): void {
    const head = this.points[0];
    const tail = this.points.at(-1);
    if (!this.enabled || !head || !tail || this.points.length < 3) return;
    const color = state.fever.active
      ? GOLD
      : getStage(state.stageIndex).palette.accent;
    const width = 3 + state.multiplier * 1.1;
    const strength = 0.3 + state.multiplier * 0.1;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const fade = ctx.createLinearGradient(head.x, head.y, tail.x, tail.y);
    fade.addColorStop(0, withAlpha(color, 1));
    fade.addColorStop(1, withAlpha(color, 0));
    ctx.fillStyle = fade;
    ctx.globalAlpha = strength * 0.35;
    this.fillRibbon(ctx, width * 2.6);
    ctx.globalAlpha = strength;
    this.fillRibbon(ctx, width);
    stamp(ctx, sprites.glow(color), head.x, head.y, width * 3);
    ctx.fillStyle = WHITE;
    ctx.beginPath();
    ctx.arc(head.x, head.y, width * 0.4, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  /** One closed shape: separate lines would show a bright dot at each joint. */
  private fillRibbon(ctx: CanvasRenderingContext2D, width: number): void {
    const last = this.points.length - 1;
    ctx.beginPath();
    for (let i = 0; i <= last; i++) this.edge(ctx, i, last, width);
    for (let i = last; i >= 0; i--) this.edge(ctx, i, last, -width);
    ctx.closePath();
    ctx.fill();
  }

  private edge(
    ctx: CanvasRenderingContext2D,
    index: number,
    last: number,
    width: number
  ): void {
    const point = this.points[index] as TrailPoint;
    const before = this.points[Math.max(0, index - 1)] as TrailPoint;
    const after = this.points[Math.min(last, index + 1)] as TrailPoint;
    const dx = after.x - before.x;
    const dy = after.y - before.y;
    const length = Math.hypot(dx, dy) || 1;
    const half = (width / 2) * (1 - index / last);
    ctx.lineTo(point.x - (dy / length) * half, point.y + (dx / length) * half);
  }

  private readonly onMove = (event: PointerEvent): void => {
    if (!this.enabled || event.pointerType !== 'mouse') return;
    const { offsetX: x, offsetY: y } = event;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    const head = this.points[0];
    if (head && Math.hypot(x - head.x, y - head.y) < MIN_STEP_PX) return;
    if (this.points.length >= MAX_POINTS) this.points.pop();
    this.points.unshift({ x, y, ageMs: 0 });
  };
}
