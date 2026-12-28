import type { GameConfig } from './config';
import type { Random } from './rng';
import type { BonusKind, Insets } from './types';

export interface Point {
  readonly x: number;
  readonly y: number;
}

/** A circle that a new circle must not overlap. */
export interface Obstacle extends Point {
  readonly radius: number;
}

export interface Playfield {
  readonly width: number;
  readonly height: number;
  readonly insets: Insets;
}

/** The part of the playfield in which a circle centre can be. */
export interface Area {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

const BONUS_KINDS: readonly BonusKind[] = ['time', 'gold', 'freeze', 'shield'];
/** The least space between the edges of two circles. */
const GAP_PX = 12;
const MAX_TRIES = 60;
/** When no spot is perfect, an overlap is much worse than a wrong distance. */
const OVERLAP_WEIGHT = 1000;

const clamp = (value: number, min: number, max: number): number =>
  Math.min(Math.max(value, min), max);

/** `Math.hypot` gives other last digits in other browsers. A replay needs the same. */
export function distance(a: Point, b: Point): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.sqrt(dx * dx + dy * dy);
}

export function targetRadiusFor(
  width: number,
  height: number,
  config: GameConfig['circle']
): number {
  return clamp(
    Math.min(width, height) * config.radiusViewportFactor,
    config.minRadius,
    config.maxRadius
  );
}

/** An axis with no room becomes one point: the centre of the playfield. */
export function playArea(field: Playfield, padding: number): Area {
  const { width, height, insets } = field;
  const left = insets.left + padding;
  const right = width - insets.right - padding;
  const top = insets.top + padding;
  const bottom = height - insets.bottom - padding;
  const hasWidth = left <= right;
  const hasHeight = top <= bottom;
  return {
    left: hasWidth ? left : width / 2,
    right: hasWidth ? right : width / 2,
    top: hasHeight ? top : height / 2,
    bottom: hasHeight ? bottom : height / 2,
  };
}

/**
 * How far apart targets can be: the diagonal of the play area, in target
 * radii. A small one makes the game easier.
 */
export function targetSpread(field: Playfield, config: GameConfig): number {
  const radius = targetRadiusFor(field.width, field.height, config.circle);
  const area = playArea(field, config.spawn.edgePaddingRadii * radius);
  const corner = { x: area.left, y: area.top };
  return distance(corner, { x: area.right, y: area.bottom }) / radius;
}

export function clampToArea(point: Point, area: Area): Point {
  return {
    x: clamp(point.x, area.left, area.right),
    y: clamp(point.y, area.top, area.bottom),
  };
}

/** How deep a circle goes into the space of the obstacles. 0 for a free spot. */
function overlap(
  point: Point,
  radius: number,
  obstacles: readonly Obstacle[]
): number {
  return obstacles.reduce((total, obstacle) => {
    const needed = radius + obstacle.radius + GAP_PX;
    return total + Math.max(needed - distance(point, obstacle), 0);
  }, 0);
}

/** Tries random points. Gives the first with penalty 0, else the best one. */
function findSpot(
  random: Random,
  area: Area,
  penaltyOf: (point: Point) => number
): { point: Point; penalty: number } {
  const tryOne = () => {
    const point = {
      x: area.left + random() * (area.right - area.left),
      y: area.top + random() * (area.bottom - area.top),
    };
    return { point, penalty: penaltyOf(point) };
  };

  let best = tryOne();
  for (let i = 1; i < MAX_TRIES && best.penalty > 0; i += 1) {
    const next = tryOne();
    if (next.penalty < best.penalty) best = next;
  }
  return best;
}

export interface TargetPlacement {
  area: Area;
  radius: number;
  obstacles: readonly Obstacle[];
  /** The last target. `null` for the first target of a run. */
  from: Point | null;
  minDistance: number;
  maxDistance: number;
}

/** Always gives a point in the area, also when no point fits all the rules. */
export function placeTarget(random: Random, options: TargetPlacement): Point {
  const { area, radius, obstacles, minDistance, maxDistance } = options;
  if (options.from === null) {
    return findSpot(random, area, p => overlap(p, radius, obstacles)).point;
  }

  const from = clampToArea(options.from, area);
  // Only points near the last target can fit, so do not try the others.
  const reach: Area = {
    left: Math.max(area.left, from.x - maxDistance),
    right: Math.min(area.right, from.x + maxDistance),
    top: Math.max(area.top, from.y - maxDistance),
    bottom: Math.min(area.bottom, from.y + maxDistance),
  };
  return findSpot(random, reach, point => {
    const travel = distance(point, from);
    return (
      overlap(point, radius, obstacles) * OVERLAP_WEIGHT +
      Math.max(minDistance - travel, 0) +
      Math.max(travel - maxDistance, 0)
    );
  }).point;
}

/** `null` when there is no free spot: a bonus circle must not cover the target. */
export function placeBonus(
  random: Random,
  area: Area,
  radius: number,
  obstacles: readonly Obstacle[]
): Point | null {
  const spot = findSpot(random, area, p => overlap(p, radius, obstacles));
  return spot.penalty > 0 ? null : spot.point;
}

/** Picks a kind by weight. `null` when no kind can appear. */
export function pickBonusKind(
  random: Random,
  kinds: GameConfig['bonus']['kinds'],
  stageIndex: number,
  canHoldShield: boolean
): BonusKind | null {
  const candidates = BONUS_KINDS.filter(
    kind =>
      kinds[kind].weight > 0 &&
      kinds[kind].minStage <= stageIndex &&
      (kind !== 'shield' || canHoldShield)
  );
  const total = candidates.reduce((sum, kind) => sum + kinds[kind].weight, 0);

  let roll = random() * total;
  for (const kind of candidates) {
    roll -= kinds[kind].weight;
    if (roll < 0) return kind;
  }
  return candidates.at(-1) ?? null;
}
