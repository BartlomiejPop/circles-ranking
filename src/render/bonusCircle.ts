import { BONUS_COLORS } from '../core/config';
import type { CircleState } from '../core/types';
import { INK, WHITE, withAlpha } from './color';
import { ratio, TAU } from './math';
import { ORB_MARGIN, stamp, type SpriteStore } from './sprites';
import { popIn, type CircleView } from './target';

const TOP = -Math.PI / 2;
const TRACK_COLOR = withAlpha(INK, 0.55);
/** The circle blinks in this last part of its life. */
const BLINK_PART = 0.3;
const DASHES = 12;

export function drawBonusCircle(
  ctx: CanvasRenderingContext2D,
  sprites: SpriteStore,
  circle: CircleState,
  view: CircleView
): void {
  const { kind, radius: r } = circle;
  if (kind === 'target' || !(r > 0)) return;
  const color = BONUS_COLORS[kind];
  const left =
    circle.lifeMs === null ? 1 : 1 - ratio(circle.ageMs, circle.lifeMs);
  const scale = popIn(view.ageMs);
  const visible = blink(left, view);

  ctx.save();
  ctx.translate(circle.x, circle.y);
  ctx.scale(scale, scale);

  ctx.globalAlpha = visible;
  stamp(ctx, sprites.shade(), 0, 0, r * 1.6);
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.35 * visible;
  stamp(ctx, sprites.glow(color), 0, 0, r * 1.9);
  ctx.globalCompositeOperation = 'source-over';

  ctx.globalAlpha = visible;
  stamp(ctx, sprites.bonusOrb(kind, r), 0, 0, r * ORB_MARGIN);

  // Closer and thinner than the timer ring: a bonus circle can be almost as
  // large as the target, and must not look like it.
  const border = r * 1.13;
  const dash = (border * TAU) / (DASHES * 2);
  ctx.strokeStyle = WHITE;
  ctx.lineWidth = Math.max(1.5, r * 0.045);
  ctx.lineCap = 'butt';
  ctx.setLineDash([dash, dash]);
  ctx.lineDashOffset = -view.clock * (view.calm ? 0.008 : 0.03);
  ctx.beginPath();
  ctx.arc(0, 0, border, 0, TAU);
  ctx.stroke();
  ctx.setLineDash([]);

  const life = r * 1.26;
  ctx.strokeStyle = TRACK_COLOR;
  ctx.lineWidth = Math.max(4, r * 0.1);
  ctx.beginPath();
  ctx.arc(0, 0, life, 0, TAU);
  ctx.stroke();
  if (left > 0) {
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(2.5, r * 0.06);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, life, TOP + (1 - left) * TAU, TOP + TAU);
    ctx.stroke();
  }
  ctx.restore();
}

function blink(left: number, view: CircleView): number {
  if (left >= BLINK_PART) return 1;
  // With reduced motion, the circle fades and does not blink.
  if (view.calm) return 0.45 + 0.55 * (left / BLINK_PART);
  return 0.68 + 0.32 * Math.cos(view.clock / 38);
}
