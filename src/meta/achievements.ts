import type { RunSummary } from '../core/types';
import {
  ACHIEVEMENTS,
  ACHIEVEMENTS_BY_ID,
  type AchievementDef,
  type Standing,
} from './achievementList';
import { addRun } from './lifetime';
import type { AchievementView, SaveData } from './types';

function standingOf(save: SaveData, run?: RunSummary): Standing {
  return {
    lifetime: run ? addRun(save.lifetime, run) : save.lifetime,
    bestScore: Math.max(save.bestScore, run?.score ?? 0),
    run,
  };
}

function toView(
  def: AchievementDef,
  save: SaveData,
  standing: Standing
): AchievementView {
  const { id, title, description, glyph, xp, target } = def;
  const unlockedAt = Object.hasOwn(save.achievements, id)
    ? save.achievements[id]
    : undefined;
  const unlocked = unlockedAt !== undefined;
  return {
    id,
    title,
    description,
    glyph,
    xp,
    unlocked,
    ...(unlocked && { unlockedAt }),
    // An unlocked goal stays full, also when a later run is worse.
    progress: {
      current: unlocked ? target : Math.min(def.measure(standing), target),
      target,
    },
  };
}

export function listAchievements(
  save: SaveData,
  run?: RunSummary
): AchievementView[] {
  const standing = standingOf(save, run);
  return ACHIEVEMENTS.map(def => toView(def, save, standing));
}

export function findNewAchievements(
  save: SaveData,
  run: RunSummary
): AchievementView[] {
  return listAchievements(save, run).filter(
    view => !view.unlocked && view.progress.current >= view.progress.target
  );
}

export function unlockAchievements(
  save: SaveData,
  ids: readonly string[],
  now: Date = new Date()
): SaveData {
  const next = structuredClone(save);
  for (const id of ids) {
    const def = ACHIEVEMENTS_BY_ID.get(id);
    if (!def || Object.hasOwn(next.achievements, id)) continue;
    next.achievements[id] = now.toISOString();
    next.totalXp += def.xp;
  }
  return next;
}
