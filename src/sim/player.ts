import { CONFIG } from '../core/config';
import type { Random } from '../core/rng';
import { distance, type Point } from '../core/spawn';
import type { CircleState, Game } from '../core/types';

/**
 * Where the numbers come from (general human factors knowledge, not our own
 * measurements): simple visual reaction is about 200 to 250 ms, and slower
 * when the place is not known. Mouse pointing by Fitts's law, in the form of
 * MacKenzie (1992), costs about 100 ms for each bit; slower users need up to
 * 170. Reaction times have a long right tail, so the model adds an
 * exponential part (ex-Gaussian).
 */
export interface Profile {
  /** Reaction to a new target: normal part, plus the mean of the slow tail. */
  reactionMs: number;
  reactionSdMs: number;
  reactionTailMs: number;
  /** Fitts's law: `a + b * log2(distance / width + 1)`. */
  fittsA: number;
  fittsB: number;
  /** Spread of the movement time, as a part of it. */
  movementSd: number;
  /** Spread of the press on each axis, as a part of the hit radius. */
  aimSd: number;
  /** Goes for a bonus when the detour needs less than this part of the time. */
  greed: number;
}

export const PROFILES = {
  novice: {
    reactionMs: 275,
    reactionSdMs: 35,
    reactionTailMs: 40,
    fittsA: 20,
    fittsB: 160,
    movementSd: 0.14,
    aimSd: 0.35,
    greed: 0.8,
  },
  casual: {
    reactionMs: 248,
    reactionSdMs: 32,
    reactionTailMs: 30,
    fittsA: 15,
    fittsB: 132,
    movementSd: 0.13,
    aimSd: 0.34,
    greed: 0.85,
  },
  skilled: {
    reactionMs: 222,
    reactionSdMs: 29,
    reactionTailMs: 25,
    fittsA: 10,
    fittsB: 112,
    movementSd: 0.125,
    aimSd: 0.325,
    greed: 0.88,
  },
  expert: {
    reactionMs: 202,
    reactionSdMs: 26,
    reactionTailMs: 20,
    fittsA: 5,
    fittsB: 96,
    movementSd: 0.12,
    aimSd: 0.31,
    greed: 0.9,
  },
} satisfies Record<string, Profile>;

export type ProfileName = keyof typeof PROFILES;

/** Part of a full reaction to turn to a circle that the player already sees. */
const KNOWN_CIRCLE_REACTION = 0.4;
/** Part of a full reaction to see a miss and correct it. */
const MISS_REACTION = 0.5;
/** The player hurries when the movement needs more than this part of the time. */
const HURRY_FROM = 0.6;
/** In a full hurry, the hand is faster by this part, and less exact. */
const HURRY_SPEED_UP = 0.2;
const HURRY_AIM_LOSS = 0.4;

interface Plan {
  circle: CircleState;
  press: Point;
  waitMs: number;
}

export interface Player {
  /** Moves the player's own clock, and presses when the hand arrives. */
  step(dtMs: number): void;
}

const hitRadius = ({ radius }: CircleState): number =>
  radius * CONFIG.circle.hitSlopFactor + CONFIG.circle.hitSlopPx;

/** Call it after `game.start()`. */
export function createPlayer(
  game: Game,
  profile: Profile,
  random: Random
): Player {
  const { state } = game;
  let hand: Point = { x: state.width / 2, y: state.height / 2 };
  let seenIds: readonly number[] = [];
  let plan = makePlan(1);

  function normal(): number {
    const size = Math.sqrt(-2 * Math.log(1 - random()));
    return size * Math.cos(2 * Math.PI * random());
  }

  function reaction(): number {
    const { reactionMs, reactionSdMs, reactionTailMs } = profile;
    const tail = -reactionTailMs * Math.log(1 - random());
    return Math.max(reactionMs + reactionSdMs * normal() + tail, 120);
  }

  function movementMs(from: Point, to: CircleState): number {
    const width = 2 * hitRadius(to);
    const bits = Math.log2(distance(from, to) / width + 1);
    return profile.fittsA + profile.fittsB * bits;
  }

  /**
   * The bonus circle with the shortest detour, if the time allows one. The
   * player can go at once to a bonus that they saw before the last hit: they
   * see the new target on the way.
   */
  function chooseBonus(
    target: CircleState,
    timeMs: number,
    reactMs: number
  ): { circle: CircleState; startMs: number } | null {
    const turnMs = profile.reactionMs * KNOWN_CIRCLE_REACTION;
    let best: { circle: CircleState; startMs: number } | null = null;
    let bestMs = timeMs * profile.greed;
    for (const circle of state.circles) {
      if (circle.lifeMs === null) continue;
      const startMs = seenIds.includes(circle.id)
        ? Math.min(turnMs, reactMs)
        : reactMs;
      const reachMs = startMs + movementMs(hand, circle);
      const totalMs = reachMs + turnMs + movementMs(circle, target);
      const staysLongEnough = circle.ageMs + reachMs < circle.lifeMs * 0.9;
      if (staysLongEnough && totalMs < bestMs) {
        best = { circle, startMs };
        bestMs = totalMs;
      }
    }
    return best;
  }

  function makePlan(reactionPart: number): Plan | null {
    const target = state.circles.find(({ kind }) => kind === 'target');
    if (!target) return null;

    const reactMs = reaction() * reactionPart;
    const timeMs = state.timeLeftMs + state.freezeMs;
    const { circle, startMs } = chooseBonus(target, timeMs, reactMs) ?? {
      circle: target,
      startMs: reactMs,
    };
    seenIds = state.circles.map(({ id }) => id);

    const moveMs = movementMs(hand, circle);
    const load = moveMs / Math.max(timeMs - startMs, 1);
    const hurry = Math.min(
      Math.max((load - HURRY_FROM) / (1 - HURRY_FROM), 0),
      1
    );
    const noise = Math.max(1 + profile.movementSd * normal(), 0.6);
    const spread =
      profile.aimSd * hitRadius(circle) * (1 + HURRY_AIM_LOSS * hurry);
    return {
      circle,
      press: {
        x: circle.x + spread * normal(),
        y: circle.y + spread * normal(),
      },
      waitMs: startMs + moveMs * (1 - HURRY_SPEED_UP * hurry) * noise,
    };
  }

  const isAlive = ({ id }: CircleState): boolean =>
    state.circles.some(circle => circle.id === id);

  function step(dtMs: number): void {
    if (!plan) return;
    plan.waitMs -= dtMs;
    if (plan.waitMs > 0) return;

    const { circle, press } = plan;
    hand = press;
    // A bonus circle that went away: turn to the target without a press.
    if (!isAlive(circle)) {
      plan = makePlan(KNOWN_CIRCLE_REACTION);
      return;
    }
    game.pointerDown(press.x, press.y);
    if (isAlive(circle)) plan = makePlan(MISS_REACTION);
    else plan = makePlan(circle.kind === 'target' ? 1 : KNOWN_CIRCLE_REACTION);
  }

  return { step };
}
