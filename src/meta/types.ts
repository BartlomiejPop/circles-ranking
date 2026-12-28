/**
 * The contract of the meta module: what the game keeps between runs.
 * `src/meta/index.ts` exports the functions of `MetaApi` by name.
 */
import type { BonusKind, RunSummary } from '../core/types';

export interface Settings {
  /** 0 to 1. */
  sfxVolume: number;
  /** 0 to 1. */
  musicVolume: number;
  muted: boolean;
  /** Less movement: no screen shake, no flashes, fewer particles. */
  reducedMotion: boolean;
  screenShake: boolean;
}

/** Totals of all finished runs. */
export interface LifetimeStats {
  runs: number;
  totalScore: number;
  /** Targets hit. */
  totalHits: number;
  totalPlayMs: number;
  bestStreak: number;
  bestMultiplier: number;
  /** The highest stage reached (index into `STAGES`). */
  bestStageIndex: number;
  perfects: number;
  clutches: number;
  fevers: number;
  shieldsUsed: number;
  bonusHits: Record<BonusKind, number>;
}

export interface SaveData {
  version: 1;
  bestScore: number;
  totalXp: number;
  lifetime: LifetimeStats;
  /** Achievement id to the ISO date of its unlock. */
  achievements: Record<string, string>;
  settings: Settings;
}

/** The player level that comes from the XP of all runs. */
export interface RankInfo {
  /** Starts at 1. */
  level: number;
  /** For example "Rookie". */
  title: string;
  totalXp: number;
  /** XP gained in this level. */
  xpIntoLevel: number;
  /** XP that this level needs in total. */
  xpForLevel: number;
  /** 0 to 1: `xpIntoLevel / xpForLevel`. */
  progress: number;
}

/** An achievement, ready for display. */
export interface AchievementView {
  id: string;
  title: string;
  /** One short sentence that says how to get it. */
  description: string;
  /** One character that the UI shows as the icon, for example "★". No emoji. */
  glyph: string;
  /** XP that the unlock gives. */
  xp: number;
  unlocked: boolean;
  /** ISO date. Only when unlocked. */
  unlockedAt?: string;
  /** How far the player is. `current` is never above `target`. */
  progress: { current: number; target: number };
}

/** What one finished run changed. */
export interface RunResult {
  /** The new save data. `applyRun` does not change its input. */
  save: SaveData;
  isNewBest: boolean;
  /** The best score before the run. */
  previousBest: number;
  /** XP from the score and from `newAchievements`. */
  xpGained: number;
  rankBefore: RankInfo;
  rankAfter: RankInfo;
  /** Achievements that this call unlocked. */
  newAchievements: AchievementView[];
}

/** The part of `window.localStorage` that the save store uses. */
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface SaveStore {
  /** Never throws. Bad or missing data gives `defaultSave()`. */
  load(): SaveData;
  /** Never throws, also when the storage is full or blocked. */
  save(data: SaveData): void;
  clear(): void;
}

export interface MetaApi {
  /** Without `backend`: `window.localStorage` when it works, else memory. */
  createSaveStore(backend?: StorageLike): SaveStore;
  defaultSave(): SaveData;
  defaultSettings(): Settings;
  getRank(totalXp: number): RankInfo;
  /**
   * All achievements in a fixed order, with their state for `save`.
   * With `run`, the progress also counts the run in progress.
   */
  listAchievements(save: SaveData, run?: RunSummary): AchievementView[];
  /**
   * The achievements that `save` plus `run` earns and that `save` does not
   * have yet. `run` can be a run in progress. Does not change `save`.
   */
  findNewAchievements(save: SaveData, run: RunSummary): AchievementView[];
  /** Returns new save data with the ids unlocked and their XP added. */
  unlockAchievements(
    save: SaveData,
    ids: readonly string[],
    now?: Date
  ): SaveData;
  /**
   * Adds a finished run: best score, lifetime totals, XP and achievements.
   * Achievements that `save` already has are not in `newAchievements`.
   */
  applyRun(save: SaveData, run: RunSummary, now?: Date): RunResult;
}
