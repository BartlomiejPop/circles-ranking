import type { BonusKind } from '../core/types';
import { TAU } from './math';

type Ctx = CanvasRenderingContext2D;

function clockIcon(ctx: Ctx, s: number): void {
  ctx.beginPath();
  ctx.arc(0, 0, s * 0.92, 0, TAU);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, -s * 0.56);
  ctx.lineTo(0, 0);
  ctx.lineTo(s * 0.42, s * 0.24);
  ctx.stroke();
}

function starIcon(ctx: Ctx, s: number): void {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const radius = i % 2 === 0 ? s * 1.05 : s * 0.48;
    const angle = (i / 10) * TAU - Math.PI / 2;
    ctx.lineTo(Math.cos(angle) * radius, Math.sin(angle) * radius);
  }
  ctx.closePath();
  ctx.fill();
}

function snowflakeIcon(ctx: Ctx, s: number): void {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * TAU - Math.PI / 2;
    const forkX = Math.cos(angle) * s * 0.58;
    const forkY = Math.sin(angle) * s * 0.58;
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(angle) * s, Math.sin(angle) * s);
    for (const side of [-0.75, 0.75]) {
      ctx.moveTo(forkX, forkY);
      ctx.lineTo(
        forkX + Math.cos(angle + side) * s * 0.36,
        forkY + Math.sin(angle + side) * s * 0.36
      );
    }
  }
  ctx.stroke();
}

function shieldIcon(ctx: Ctx, s: number): void {
  ctx.beginPath();
  ctx.moveTo(0, -s);
  ctx.quadraticCurveTo(s * 0.45, -s * 0.68, s * 0.84, -s * 0.66);
  ctx.bezierCurveTo(s * 0.88, s * 0.24, s * 0.5, s * 0.78, 0, s * 1.05);
  ctx.bezierCurveTo(
    -s * 0.5,
    s * 0.78,
    -s * 0.88,
    s * 0.24,
    -s * 0.84,
    -s * 0.66
  );
  ctx.quadraticCurveTo(-s * 0.45, -s * 0.68, 0, -s);
  ctx.closePath();
  ctx.fill();
}

const ICONS: Record<BonusKind, (ctx: Ctx, size: number) => void> = {
  time: clockIcon,
  gold: starIcon,
  freeze: snowflakeIcon,
  shield: shieldIcon,
};

/** Draws an icon around the origin. `size` is about half of its height. */
export function drawIcon(
  ctx: Ctx,
  kind: BonusKind,
  size: number,
  color: string
): void {
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineWidth = size * 0.24;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ICONS[kind](ctx, size);
}
