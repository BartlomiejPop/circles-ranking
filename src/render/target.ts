import type { CircleState, GameState } from '../core/types';
import { getStage, type StagePalette } from '../core/stages';
import {
  DANGER,
  FIRE,
  GOLD,
  ICE,
  INK,
  mix,
  VIOLET,
  WARNING,
  WHITE,
  withAlpha,
} from './color';
import { easeOutBack, ratio, TAU } from './math';
import { ORB_MARGIN, stamp, type SpriteStore } from './sprites';

type Ctx = CanvasRenderingContext2D;

const POP_IN_MS = 140;
const HUE_STEP = 6;
const TOP = -Math.PI / 2;
const TRACK_COLOR = withAlpha(INK, 0.68);
const OUTLINE_COLOR = withAlpha(INK, 0.92);
/** Above this multiplier the satellites get smaller, or they are too much. */
const QUIET_ABOVE = 3;

/** Below this part of the limit, the display warns the player. */
export const LOW_TIME = 0.3;

/** The number of the stage (from 1) at which the target gets each extra. */
const EXTRAS = {
  innerRing: 2,
  orbit: 4,
  dashedRing: 6,
  comets: 8,
  rainbow: 10,
} as const;

/** Distances from the centre, in target radii. */
const REACH = {
  timer: 1.28,
  bubble: 1.42,
  satellites: 1.56,
  orbit: 1.76,
  dashedRing: 1.94,
  outerOrbit: 2.1,
} as const;

export interface CircleView {
  /** The visual clock, in ms. It also runs when the game clock stands still. */
  clock: number;
  /** Time since the renderer first saw the circle. */
  ageMs: number;
  calm: boolean;
}

/** Quick, and already visible at the start: the player must see it at once. */
export function popIn(ageMs: number): number {
  return 0.4 + 0.6 * easeOutBack(ratio(ageMs, POP_IN_MS, 1));
}

/** The same id always gives the same hue. */
export function targetHue(id: number, palette: StagePalette): number {
  const spread = (id * 0.618034) % 1;
  const hue = palette.hueFrom + spread * (palette.hueTo - palette.hueFrom);
  // Steps, so that the sprites can be used again.
  return (Math.round(hue / HUE_STEP) * HUE_STEP) % 360;
}

export function drawTarget(
  ctx: Ctx,
  sprites: SpriteStore,
  circle: CircleState,
  state: GameState,
  view: CircleView
): void {
  const r = circle.radius;
  if (!(r > 0)) return;
  const { index, palette } = getStage(state.stageIndex);
  const stageNumber = index + 1;
  const hue = targetHue(circle.id, palette);
  const ready = state.phase === 'ready';
  const turn = view.clock * (view.calm ? 0.0004 : 0.0014);
  const breath = ready ? 1 + 0.045 * Math.sin(view.clock / 380) : 1;
  const scale = popIn(view.ageMs) * breath;

  ctx.save();
  ctx.translate(circle.x, circle.y);
  ctx.scale(scale, scale);

  stamp(ctx, sprites.shade(), 0, 0, r * 1.9);
  ctx.globalCompositeOperation = 'lighter';
  const fever = state.fever.active;
  if (fever) drawFireAura(ctx, sprites, r, view);
  ctx.globalAlpha = 0.32;
  stamp(ctx, sprites.glow(palette.accent), 0, 0, r * 2.2);
  if (ready) drawInvitation(ctx, r, palette.accent, view.clock);
  drawStageExtras(ctx, sprites, r, stageNumber, palette, turn, fever);

  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  stamp(ctx, sprites.orb(hue, r), 0, 0, r * ORB_MARGIN);
  drawOrbExtras(ctx, sprites, r, stageNumber, turn);
  if (state.shields > 0) drawBubble(ctx, r, view.clock);
  drawSatellites(ctx, sprites, r, state, palette, turn);
  // Last, so that nothing covers it: this is the clock of the game.
  drawTimerRing(ctx, sprites, r, state, palette.accent, view);
  ctx.restore();
}

function drawTimerRing(
  ctx: Ctx,
  sprites: SpriteStore,
  r: number,
  state: GameState,
  accent: string,
  view: CircleView
): void {
  const left = ratio(state.timeLeftMs, state.limitMs, 1);
  const frozen = state.freezeMs > 0;
  const low = !frozen && state.phase === 'playing' && left < LOW_TIME;
  const color = frozen ? ICE : timerColor(accent, left);
  const pulse = low && !view.calm ? 0.2 * Math.sin(view.clock / 28) : 0;
  const base = Math.max(6, r * 0.16);
  const width = base * (low ? 1.25 + pulse : 1);
  const track = base + 4;
  const radius = r * REACH.timer;

  ctx.lineCap = 'butt';
  ctx.strokeStyle = TRACK_COLOR;
  ctx.lineWidth = track;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, TAU);
  ctx.stroke();
  ctx.strokeStyle = OUTLINE_COLOR;
  ctx.lineWidth = 1.5;
  for (const side of [-0.5, 0.5]) {
    ctx.beginPath();
    ctx.arc(0, 0, radius + side * track, 0, TAU);
    ctx.stroke();
  }
  if (left <= 0) return;

  // The gap opens at the top and grows clockwise, like the hand of a clock.
  const start = TOP + (1 - left) * TAU;
  const end = TOP + TAU;
  ctx.lineCap = 'round';
  ctx.strokeStyle = color;
  ctx.beginPath();
  ctx.arc(0, 0, radius, start, end);
  ctx.lineWidth = width;
  ctx.stroke();

  if (left >= 1) return;
  ctx.globalCompositeOperation = 'lighter';
  stamp(
    ctx,
    sprites.spark(color),
    Math.cos(start) * radius,
    Math.sin(start) * radius,
    width * 2
  );
  ctx.globalCompositeOperation = 'source-over';
}

function timerColor(accent: string, left: number): string {
  return left > 0.5
    ? mix(WARNING, accent, (left - 0.5) / 0.25)
    : mix(DANGER, WARNING, (left - 0.18) / 0.27);
}

/** Rings that go out from the target and ask for a press. */
function drawInvitation(
  ctx: Ctx,
  r: number,
  accent: string,
  clock: number
): void {
  ctx.strokeStyle = accent;
  for (let i = 0; i < 2; i++) {
    const t = (clock / 1800 + i / 2) % 1;
    ctx.globalAlpha = (1 - t) * 0.7;
    ctx.lineWidth = r * 0.07 * (1 - t) + 1;
    ctx.beginPath();
    ctx.arc(0, 0, r * (1.4 + t * 1.3), 0, TAU);
    ctx.stroke();
  }
}

/** Everything around the orb that shows how far the player is. */
function drawStageExtras(
  ctx: Ctx,
  sprites: SpriteStore,
  r: number,
  stageNumber: number,
  palette: StagePalette,
  turn: number,
  fever: boolean
): void {
  const alt = palette.accentAlt;
  const rainbow = stageNumber >= EXTRAS.rainbow;
  if (rainbow) {
    ctx.save();
    ctx.rotate(turn);
    ctx.globalAlpha = 0.6;
    stamp(ctx, sprites.rainbowLine(), 0, 0, r * REACH.dashedRing);
    ctx.restore();
  } else if (stageNumber >= EXTRAS.dashedRing) {
    const radius = r * REACH.dashedRing;
    const dash = (radius * TAU) / 36;
    ctx.globalAlpha = 0.45;
    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = Math.max(1, r * 0.028);
    ctx.lineCap = 'butt';
    ctx.setLineDash([dash, dash]);
    ctx.lineDashOffset = turn * r * 0.9;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  if (stageNumber >= EXTRAS.orbit) {
    const dots = stageNumber >= EXTRAS.comets ? 2 : 3;
    const tail = stageNumber >= EXTRAS.comets ? 9 : 1;
    const radius = r * REACH.orbit;
    drawOrbit(ctx, sprites, alt, radius, r * 0.18, dots, tail, -turn * 1.5);
  }
  // The flames of a fever already fill this place.
  if (rainbow && !fever) {
    const radius = r * REACH.outerOrbit;
    drawOrbit(ctx, sprites, WHITE, radius, r * 0.14, 2, 6, turn * 1.9);
  }
}

/** Lights on a circle. A tail above 1 makes each light a comet. */
function drawOrbit(
  ctx: Ctx,
  sprites: SpriteStore,
  color: string,
  radius: number,
  size: number,
  dots: number,
  tail: number,
  turn: number
): void {
  const sprite = sprites.spark(color);
  const back = turn < 0 ? 0.085 : -0.085;
  for (let dot = 0; dot < dots; dot++) {
    for (let i = 0; i < tail; i++) {
      const fade = 1 - i / tail;
      const angle = turn + (dot / dots) * TAU + i * back;
      ctx.globalAlpha = 0.85 * fade;
      stamp(
        ctx,
        sprite,
        Math.cos(angle) * radius,
        Math.sin(angle) * radius,
        size * (0.45 + 0.55 * fade)
      );
    }
  }
}

function drawOrbExtras(
  ctx: Ctx,
  sprites: SpriteStore,
  r: number,
  stageNumber: number,
  turn: number
): void {
  if (stageNumber >= EXTRAS.rainbow) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.34;
    ctx.rotate(-turn * 1.3);
    stamp(ctx, sprites.rainbow(), 0, 0, r * 0.94);
    ctx.restore();
  }
  if (stageNumber >= EXTRAS.innerRing) {
    ctx.globalAlpha = 0.6;
    ctx.strokeStyle = WHITE;
    ctx.lineWidth = Math.max(1.5, r * 0.045);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.56, 0, TAU);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
}

/** One light for each multiplier step above 1. */
function drawSatellites(
  ctx: Ctx,
  sprites: SpriteStore,
  r: number,
  state: GameState,
  palette: StagePalette,
  turn: number
): void {
  const count = Math.max(0, Math.floor(state.multiplier) - 1);
  if (count === 0) return;
  const color = state.fever.active ? GOLD : palette.accent;
  const radius = r * REACH.satellites;
  const quiet = state.multiplier > QUIET_ABOVE;
  const body = quiet ? Math.max(2, r * 0.055) : Math.max(3, r * 0.085);
  ctx.save();
  ctx.fillStyle = WHITE;
  for (let i = 0; i < count; i++) {
    const angle = turn * 2 + (i / count) * TAU;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = quiet ? 0.5 : 0.85;
    stamp(ctx, sprites.glow(color), x, y, body * 3);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = quiet ? 0.7 : 1;
    ctx.beginPath();
    ctx.arc(x, y, body, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

/** Shows that a shield waits to save the run. */
function drawBubble(ctx: Ctx, r: number, clock: number): void {
  ctx.globalAlpha = 0.6 + 0.15 * Math.sin(clock / 300);
  ctx.strokeStyle = VIOLET;
  ctx.lineWidth = Math.max(1.5, r * 0.035);
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * TAU + clock / 2600;
    // The corners are outside the timer ring, the sides just touch it.
    const radius = r * REACH.bubble * 1.12;
    ctx.lineTo(Math.cos(angle) * radius, Math.sin(angle) * radius);
  }
  ctx.closePath();
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.globalAlpha = 1;
}

function drawFireAura(
  ctx: Ctx,
  sprites: SpriteStore,
  r: number,
  view: CircleView
): void {
  const time = view.calm ? 0 : view.clock;
  ctx.globalAlpha = 0.3;
  stamp(ctx, sprites.glow(GOLD), 0, 0, r * (2.6 + 0.12 * Math.sin(time / 130)));
  const flames = 14;
  const fire = sprites.glow(FIRE);
  ctx.globalAlpha = 0.45;
  for (let i = 0; i < flames; i++) {
    const angle = (i / flames) * TAU;
    // Two waves for each flame: they never move together.
    const flicker =
      Math.sin(time / 95 + i * 2.4) * 0.5 + Math.sin(time / 61 + i * 5.1) * 0.5;
    const distance = r * (1.66 + 0.14 * flicker);
    stamp(
      ctx,
      fire,
      Math.cos(angle) * distance,
      // Fire goes up.
      Math.sin(angle) * distance - r * 0.12,
      r * (0.44 + 0.12 * flicker)
    );
  }
}
