import type { BonusKind, GameState, HitGrade, RunSummary } from './types';

/** The numbers of a run that are not part of the live state. */
export interface RunStats {
  maxStreak: number;
  maxMultiplier: number;
  grades: Record<HitGrade, number>;
  clutches: number;
  perfectChain: number;
  bestPerfectChain: number;
  misclicks: number;
  bonusHits: Record<BonusKind, number>;
  fevers: number;
  shieldsUsed: number;
  reactionCount: number;
  reactionTotalMs: number;
  fastestReactionMs: number;
  lowestLimitMs: number;
}

export function createStats(startLimitMs: number): RunStats {
  return {
    maxStreak: 0,
    maxMultiplier: 1,
    grades: { perfect: 0, great: 0, good: 0 },
    clutches: 0,
    perfectChain: 0,
    bestPerfectChain: 0,
    misclicks: 0,
    bonusHits: { time: 0, gold: 0, freeze: 0, shield: 0 },
    fevers: 0,
    shieldsUsed: 0,
    reactionCount: 0,
    reactionTotalMs: 0,
    fastestReactionMs: 0,
    lowestLimitMs: startLimitMs,
  };
}

export function recordReaction(stats: RunStats, reactionMs: number): void {
  stats.fastestReactionMs =
    stats.reactionCount === 0
      ? reactionMs
      : Math.min(stats.fastestReactionMs, reactionMs);
  stats.reactionCount += 1;
  stats.reactionTotalMs += reactionMs;
}

export function summarise(state: GameState, stats: RunStats): RunSummary {
  const { bonusHits, grades, misclicks, reactionCount } = stats;
  const circlesHit =
    state.hits +
    bonusHits.time +
    bonusHits.gold +
    bonusHits.freeze +
    bonusHits.shield;
  const clicks = circlesHit + misclicks;

  return {
    score: state.score,
    hits: state.hits,
    durationMs: state.elapsedMs,
    maxStreak: stats.maxStreak,
    maxMultiplier: stats.maxMultiplier,
    // The score never falls, so the stage now is the highest stage.
    stageIndex: state.stageIndex,
    perfects: grades.perfect,
    greats: grades.great,
    goods: grades.good,
    clutches: stats.clutches,
    bestPerfectChain: stats.bestPerfectChain,
    misclicks,
    bonusHits: { ...bonusHits },
    fevers: stats.fevers,
    shieldsUsed: stats.shieldsUsed,
    avgReactionMs:
      reactionCount === 0 ? 0 : stats.reactionTotalMs / reactionCount,
    fastestReactionMs: stats.fastestReactionMs,
    lowestLimitMs: stats.lowestLimitMs,
    accuracy: clicks === 0 ? 1 : circlesHit / clicks,
  };
}
