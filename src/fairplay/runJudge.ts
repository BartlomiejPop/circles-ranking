/**
 * Decides if a person played a run. It looks only at the run itself, keeps
 * nothing and sends nothing. A wrong alarm takes a good run from a real
 * player, so each rule needs many hits and has a wide margin: see
 * `runJudge.test.ts`, which plays it against the simulated players.
 */
import { distance } from '../core/spawn';
import type { CircleState, GameEvent } from '../core/types';

export type Suspicion =
  /** The browser says that a program controls it. */
  | 'automation'
  /** Faster than eyes and hands can be, for many hits. */
  | 'speed'
  /** The same time for each hit, or always the exact centre. */
  | 'precision'
  /** The game clock ran much slower than real time. */
  | 'clock'
  /** The score is not the sum of the hits. */
  | 'score';

export const JUDGE = {
  /** Hits that a rule looks at. */
  window: 30,
  /** People need about 200 ms to see a circle, and then they must move. */
  minMedianReactionMs: 140,
  /** The reactions of a person spread by 30 ms or more. */
  minReactionSpreadMs: 9,
  /** Distance from the centre, as a part of the radius (root mean square). */
  minAimSpread: 0.05,
  /** A slow device loses some time too, so all three must be true. */
  minSlowSteps: 20,
  minLostMs: 5000,
  minLostShare: 0.35,
  maxLossPerStepMs: 1000,
} as const;

export interface RunJudge {
  /** `null` while the run looks fair. After a suspicion it does not change. */
  readonly suspicion: Suspicion | null;
  handleEvent(event: GameEvent): void;
  /** A step of the clock in a run: real time, and the time that the game took. */
  addStep(realMs: number, gameMs: number): void;
}

export interface JudgeOptions {
  automated?: boolean;
}

export function createRunJudge({
  automated = false,
}: JudgeOptions = {}): RunJudge {
  const reactions: number[] = [];
  const offsets: number[] = [];
  let suspicion: Suspicion | null = null;
  let points = 0;
  let gameMs = 0;
  let lostMs = 0;
  let slowSteps = 0;
  let opening = false;

  function suspect(reason: Suspicion): void {
    suspicion ??= reason;
  }

  function reset(): void {
    reactions.length = 0;
    offsets.length = 0;
    suspicion = automated ? 'automation' : null;
    points = 0;
    gameMs = 0;
    lostMs = 0;
    slowSteps = 0;
    opening = false;
  }

  function judgeHits(): void {
    if (offsets.length === JUDGE.window) {
      const spread = Math.sqrt(mean(offsets.map(square)));
      if (spread < JUDGE.minAimSpread) suspect('precision');
    }
    if (reactions.length === JUDGE.window) {
      if (median(reactions) < JUDGE.minMedianReactionMs) suspect('speed');
      if (deviation(reactions) < JUDGE.minReactionSpreadMs) {
        suspect('precision');
      }
    }
  }

  reset();
  return {
    get suspicion() {
      return suspicion;
    },
    handleEvent(event) {
      switch (event.type) {
        case 'runStarted':
          reset();
          return;
        case 'clockStarted':
          opening = true;
          return;
        case 'circleHit': {
          points += event.points;
          if (event.score !== points) suspect('score');
          keepLast(offsets, offsetOf(event.circle, event.x, event.y));
          // A hit that starts the clock has no reaction time.
          if (event.grade && !opening) keepLast(reactions, event.reactionMs);
          opening = false;
          judgeHits();
          return;
        }
        case 'gameOver':
          if (event.summary.score !== points) suspect('score');
          return;
      }
    },
    addStep(realMs, stepMs) {
      gameMs += stepMs;
      // One long stop, such as a sleeping computer, must not decide alone.
      const lost = Math.min(realMs - stepMs, JUDGE.maxLossPerStepMs);
      if (lost <= 0) return;
      lostMs += lost;
      slowSteps += 1;
      if (
        slowSteps >= JUDGE.minSlowSteps &&
        lostMs >= JUDGE.minLostMs &&
        lostMs / (lostMs + gameMs) >= JUDGE.minLostShare
      ) {
        suspect('clock');
      }
    },
  };
}

function keepLast(values: number[], value: number): void {
  values.push(value);
  if (values.length > JUDGE.window) values.shift();
}

function offsetOf(circle: CircleState, x: number, y: number): number {
  return distance({ x, y }, circle) / circle.radius;
}

const square = (value: number): number => value * value;

const mean = (values: readonly number[]): number =>
  values.reduce((sum, value) => sum + value, 0) / values.length;

function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
}

function deviation(values: readonly number[]): number {
  const centre = mean(values);
  return Math.sqrt(mean(values.map(value => square(value - centre))));
}
