import type { Sprite } from '../canvas';
import { paintSoon } from '../paintQueue';

/** Paints a picture once. `originX` and `originY` are the 0, 0 of `paint`. */
export function paintPicture(
  width: number,
  height: number,
  scale: number,
  originX: number,
  originY: number,
  paint: (ctx: CanvasRenderingContext2D) => void
): Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(width * scale);
  canvas.height = Math.ceil(height * scale);
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.scale(scale, scale);
    ctx.translate(originX, originY);
    paintSoon(canvas, () => paint(ctx));
  }
  return canvas;
}

/** One lock of fur: wide at the root, bent through `bend`, sharp at the tip. */
export function fillTuft(
  ctx: CanvasRenderingContext2D,
  rootX: number,
  rootY: number,
  bendX: number,
  bendY: number,
  tipX: number,
  tipY: number,
  width: number
): void {
  const length = Math.hypot(bendX - rootX, bendY - rootY) || 1;
  const sideX = (-(bendY - rootY) / length) * width * 0.5;
  const sideY = ((bendX - rootX) / length) * width * 0.5;
  ctx.beginPath();
  ctx.moveTo(rootX + sideX, rootY + sideY);
  ctx.quadraticCurveTo(bendX + sideX, bendY + sideY, tipX, tipY);
  ctx.quadraticCurveTo(
    bendX - sideX,
    bendY - sideY,
    rootX - sideX,
    rootY - sideY
  );
  ctx.fill();
}
