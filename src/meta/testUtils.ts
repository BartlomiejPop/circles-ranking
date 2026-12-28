import type { RunSummary } from '../core/types';

/** A run in which nothing happened. */
export function makeRun(changes: Partial<RunSummary> = {}): RunSummary {
  return {
    score: 0,
    hits: 0,
    durationMs: 0,
    maxStreak: 0,
    maxMultiplier: 1,
    stageIndex: 0,
    perfects: 0,
    greats: 0,
    goods: 0,
    clutches: 0,
    bestPerfectChain: 0,
    misclicks: 0,
    bonusHits: { time: 0, gold: 0, freeze: 0, shield: 0 },
    fevers: 0,
    shieldsUsed: 0,
    avgReactionMs: 0,
    fastestReactionMs: 0,
    lowestLimitMs: 0,
    accuracy: 1,
    ...changes,
  };
}

/** Freezes all levels, so that a write to an input throws. */
export function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null) {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}
