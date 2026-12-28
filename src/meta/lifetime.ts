import type { RunSummary } from '../core/types';
import type { LifetimeStats } from './types';

/** The lifetime stats with one more run. */
export function addRun(
  lifetime: LifetimeStats,
  run: RunSummary
): LifetimeStats {
  const { bonusHits } = lifetime;
  return {
    runs: lifetime.runs + 1,
    totalScore: lifetime.totalScore + run.score,
    totalHits: lifetime.totalHits + run.hits,
    totalPlayMs: lifetime.totalPlayMs + run.durationMs,
    bestStreak: Math.max(lifetime.bestStreak, run.maxStreak),
    bestMultiplier: Math.max(lifetime.bestMultiplier, run.maxMultiplier),
    bestStageIndex: Math.max(lifetime.bestStageIndex, run.stageIndex),
    perfects: lifetime.perfects + run.perfects,
    clutches: lifetime.clutches + run.clutches,
    fevers: lifetime.fevers + run.fevers,
    shieldsUsed: lifetime.shieldsUsed + run.shieldsUsed,
    bonusHits: {
      time: bonusHits.time + run.bonusHits.time,
      gold: bonusHits.gold + run.bonusHits.gold,
      freeze: bonusHits.freeze + run.bonusHits.freeze,
      shield: bonusHits.shield + run.bonusHits.shield,
    },
  };
}
