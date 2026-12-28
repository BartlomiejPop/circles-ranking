import type { LifetimeStats, SaveData, Settings } from './types';

export function defaultSettings(): Settings {
  return {
    sfxVolume: 0.8,
    musicVolume: 0.5,
    muted: false,
    reducedMotion: false,
    screenShake: true,
  };
}

export function defaultLifetime(): LifetimeStats {
  return {
    runs: 0,
    totalScore: 0,
    totalHits: 0,
    totalPlayMs: 0,
    bestStreak: 0,
    bestMultiplier: 0,
    bestStageIndex: 0,
    perfects: 0,
    clutches: 0,
    fevers: 0,
    shieldsUsed: 0,
    bonusHits: { time: 0, gold: 0, freeze: 0, shield: 0 },
  };
}

export function defaultSave(): SaveData {
  return {
    version: 1,
    bestScore: 0,
    totalXp: 0,
    lifetime: defaultLifetime(),
    achievements: {},
    settings: defaultSettings(),
  };
}
