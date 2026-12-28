/** Turns unknown data from storage into valid save data, field by field. */
import { stageIndexForScore } from '../core/stages';
import { ACHIEVEMENTS } from './achievementList';
import { defaultLifetime, defaultSave, defaultSettings } from './defaults';
import type { LifetimeStats, SaveData, Settings } from './types';

type Fields = Record<string, unknown>;

/** The fields of a plain object. No fields for all other values. */
function fields(value: unknown): Fields {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Fields)
    : {};
}

function count(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? value
    : fallback;
}

function flag(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function volume(value: unknown, fallback: number): number {
  return Math.min(count(value, fallback), 1);
}

function settingsFrom(value: unknown): Settings {
  const raw = fields(value);
  const base = defaultSettings();
  return {
    sfxVolume: volume(raw.sfxVolume, base.sfxVolume),
    musicVolume: volume(raw.musicVolume, base.musicVolume),
    muted: flag(raw.muted, base.muted),
    reducedMotion: flag(raw.reducedMotion, base.reducedMotion),
    screenShake: flag(raw.screenShake, base.screenShake),
  };
}

function lifetimeFrom(value: unknown, bestScore: number): LifetimeStats {
  const raw = fields(value);
  const bonus = fields(raw.bonusHits);
  const base = defaultLifetime();
  return {
    runs: count(raw.runs, base.runs),
    totalScore: count(raw.totalScore, base.totalScore),
    totalHits: count(raw.totalHits, base.totalHits),
    totalPlayMs: count(raw.totalPlayMs, base.totalPlayMs),
    bestStreak: count(raw.bestStreak, base.bestStreak),
    bestMultiplier: count(raw.bestMultiplier, base.bestMultiplier),
    // An older version had other stages, so the best score has the last word.
    bestStageIndex: Math.min(
      Math.trunc(count(raw.bestStageIndex, base.bestStageIndex)),
      stageIndexForScore(bestScore)
    ),
    perfects: count(raw.perfects, base.perfects),
    clutches: count(raw.clutches, base.clutches),
    fevers: count(raw.fevers, base.fevers),
    shieldsUsed: count(raw.shieldsUsed, base.shieldsUsed),
    bonusHits: {
      time: count(bonus.time, base.bonusHits.time),
      gold: count(bonus.gold, base.bonusHits.gold),
      freeze: count(bonus.freeze, base.bonusHits.freeze),
      shield: count(bonus.shield, base.bonusHits.shield),
    },
  };
}

/** Keeps the known ids that have a date. */
function achievementsFrom(value: unknown): Record<string, string> {
  const raw = fields(value);
  const result: Record<string, string> = {};
  for (const { id } of ACHIEVEMENTS) {
    const date = Object.hasOwn(raw, id) ? raw[id] : undefined;
    if (typeof date === 'string' && !Number.isNaN(Date.parse(date))) {
      result[id] = date;
    }
  }
  return result;
}

export function sanitizeSave(value: unknown): SaveData {
  const raw = fields(value);
  const base = defaultSave();
  if (raw.version !== base.version) return base;
  const bestScore = count(raw.bestScore, base.bestScore);
  return {
    version: base.version,
    bestScore,
    totalXp: count(raw.totalXp, base.totalXp),
    lifetime: lifetimeFrom(raw.lifetime, bestScore),
    achievements: achievementsFrom(raw.achievements),
    settings: settingsFrom(raw.settings),
  };
}
