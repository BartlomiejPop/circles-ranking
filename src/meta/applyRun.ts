import type { RunSummary } from '../core/types';
import {
  findNewAchievements,
  listAchievements,
  unlockAchievements,
} from './achievements';
import { addRun } from './lifetime';
import { getRank } from './rank';
import type { RunResult, SaveData } from './types';

/** Keeps the ranks as slow as before the points of a hit grew. */
const POINTS_PER_XP = 4;

export const xpForScore = (score: number): number =>
  Math.round(score / POINTS_PER_XP);

export function applyRun(
  save: SaveData,
  run: RunSummary,
  now: Date = new Date()
): RunResult {
  const ids = findNewAchievements(save, run).map(view => view.id);
  const withRun: SaveData = {
    ...save,
    bestScore: Math.max(save.bestScore, run.score),
    totalXp: save.totalXp + xpForScore(run.score),
    lifetime: addRun(save.lifetime, run),
  };
  const next = unlockAchievements(withRun, ids, now);
  return {
    save: next,
    isNewBest: run.score > save.bestScore,
    previousBest: save.bestScore,
    xpGained: next.totalXp - save.totalXp,
    rankBefore: getRank(save.totalXp),
    rankAfter: getRank(next.totalXp),
    newAchievements: listAchievements(next).filter(view =>
      ids.includes(view.id)
    ),
  };
}
