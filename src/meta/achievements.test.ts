import { describe, expect, it } from 'vitest';
import type { RunSummary } from '../core/types';
import {
  findNewAchievements,
  listAchievements,
  unlockAchievements,
} from './achievements';
import { defaultLifetime, defaultSave } from './defaults';
import { deepFreeze, makeRun } from './testUtils';
import type { LifetimeStats, SaveData } from './types';

const empty = deepFreeze(defaultSave());
const all = listAchievements(empty);

const saveWith = (lifetime: Partial<LifetimeStats>): SaveData => ({
  ...defaultSave(),
  lifetime: { ...defaultLifetime(), ...lifetime },
});

const bonus = (kind: 'time' | 'gold' | 'freeze' | 'shield', n: number) => ({
  bonusHits: { time: 0, gold: 0, freeze: 0, shield: 0, [kind]: n },
});

const idsFor = (run: RunSummary, save: SaveData = empty) =>
  findNewAchievements(save, run).map(view => view.id);

/** `[id, the run one under the goal, the run at the goal, the save]`. */
const boundaries: [string, Partial<RunSummary>, Partial<RunSummary>][] = [
  ['score-50', { score: 199 }, { score: 200 }],
  ['score-150', { score: 599 }, { score: 600 }],
  ['score-400', { score: 1499 }, { score: 1500 }],
  ['first-gold', {}, bonus('gold', 1)],
  ['first-freeze', {}, bonus('freeze', 1)],
  ['first-fever', {}, { fevers: 1 }],
  ['fever-3', { fevers: 2 }, { fevers: 3 }],
  ['streak-25', { maxStreak: 24 }, { maxStreak: 25 }],
  ['streak-60', { maxStreak: 59 }, { maxStreak: 60 }],
  ['streak-100', { maxStreak: 99 }, { maxStreak: 100 }],
  ['multiplier-5', { maxMultiplier: 4 }, { maxMultiplier: 5 }],
  ['perfect-chain-5', { bestPerfectChain: 4 }, { bestPerfectChain: 5 }],
  ['perfect-chain-10', { bestPerfectChain: 9 }, { bestPerfectChain: 10 }],
  ['perfect-30', { perfects: 29 }, { perfects: 30 }],
  ['clutch-5', { clutches: 4 }, { clutches: 5 }],
  ['time-circles-5', bonus('time', 4), bonus('time', 5)],
  ['shield-save', {}, { shieldsUsed: 1 }],
  ['stage-6', { stageIndex: 1 }, { stageIndex: 2 }],
  ['stage-9', { stageIndex: 4 }, { stageIndex: 5 }],
  ['stage-12', { stageIndex: 9 }, { stageIndex: 10 }],
  ['stage-50000', { stageIndex: 14 }, { stageIndex: 15 }],
  ['stage-100000', { stageIndex: 17 }, { stageIndex: 18 }],
  ['clean-40', { hits: 39 }, { hits: 40 }],
  ['run-60s', { durationMs: 59_999 }, { durationMs: 60_000 }],
  ['run-90s', { durationMs: 89_999 }, { durationMs: 90_000 }],
  [
    'limit-500',
    { hits: 1, lowestLimitMs: 500 },
    { hits: 1, lowestLimitMs: 499 },
  ],
  [
    'limit-400',
    { hits: 1, lowestLimitMs: 400 },
    { hits: 1, lowestLimitMs: 399 },
  ],
];

/** `[id, the save one under the goal of the run that follows, the run]`. */
const lifetimeBoundaries: [
  string,
  Partial<LifetimeStats>,
  Partial<LifetimeStats>,
  Partial<RunSummary>,
][] = [
  ['runs-10', { runs: 8 }, { runs: 9 }, {}],
  ['runs-50', { runs: 48 }, { runs: 49 }, {}],
  ['total-5000', { totalScore: 19_989 }, { totalScore: 19_990 }, { score: 10 }],
  [
    'gold-25',
    { bonusHits: { time: 0, gold: 22, freeze: 0, shield: 0 } },
    { bonusHits: { time: 0, gold: 23, freeze: 0, shield: 0 } },
    bonus('gold', 2),
  ],
];

describe('the list', () => {
  it('has unique kebab-case ids and complete texts', () => {
    expect(new Set(all.map(a => a.id)).size).toBe(all.length);
    expect(new Set(all.map(a => a.title)).size).toBe(all.length);
    for (const a of all) {
      expect(a.id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(a.glyph).toHaveLength(1);
      expect(a.glyph).not.toMatch(/\p{Emoji_Presentation}/u);
      expect(a.description).toMatch(/\.$/);
      expect(a.xp).toBeGreaterThanOrEqual(10);
      expect(a.xp).toBeLessThanOrEqual(250);
    }
  });

  it('gives more XP the later the achievement is', () => {
    const xp = all.map(a => a.xp);
    expect(xp).toEqual([...xp].sort((a, b) => a - b));
  });

  it('has a boundary test for every achievement', () => {
    const tested = [...boundaries, ...lifetimeBoundaries].map(([id]) => id);
    expect(tested.sort()).toEqual(all.map(a => a.id).sort());
  });

  it('unlocks nothing for an empty run', () => {
    expect(idsFor(makeRun())).toEqual([]);
  });

  it('unlocks 2 to 4 for a short first run', () => {
    const first = makeRun({
      score: 360,
      hits: 45,
      misclicks: 2,
      durationMs: 30_000,
      maxStreak: 20,
      maxMultiplier: 3,
      stageIndex: 0,
      bestPerfectChain: 3,
      fevers: 1,
      lowestLimitMs: 700,
      ...bonus('gold', 1),
    });
    expect(idsFor(first)).toEqual(['score-50', 'first-gold', 'first-fever']);
  });
});

describe('boundaries', () => {
  it.each(boundaries)('%s', (id, under, at) => {
    expect(idsFor(makeRun(under))).not.toContain(id);
    expect(idsFor(makeRun(at))).toContain(id);
  });

  it.each(lifetimeBoundaries)('%s', (id, under, at, run) => {
    expect(idsFor(makeRun(run), saveWith(under))).not.toContain(id);
    expect(idsFor(makeRun(run), saveWith(at))).toContain(id);
  });

  it('needs a hit for the time limit goals', () => {
    expect(idsFor(makeRun({ lowestLimitMs: 0 }))).toEqual([]);
  });

  it('needs no misclick for the accuracy goal', () => {
    const run = makeRun({ hits: 60, misclicks: 1 });
    expect(idsFor(run)).not.toContain('clean-40');
  });
});

describe('progress', () => {
  const progressOf = (id: string, save: SaveData, run?: RunSummary) =>
    listAchievements(save, run).find(a => a.id === id)?.progress;

  it('is never above the target', () => {
    const huge = makeRun({
      score: 1e6,
      hits: 1e4,
      durationMs: 1e7,
      maxStreak: 1e4,
      stageIndex: 11,
      perfects: 1e4,
    });
    for (const a of listAchievements(empty, huge)) {
      expect(a.progress.current).toBeLessThanOrEqual(a.progress.target);
    }
  });

  it('takes the best of the saved value and the run', () => {
    const save = saveWith({ bestStreak: 40 });
    const current = (maxStreak: number) =>
      progressOf('streak-60', save, makeRun({ maxStreak }))?.current;
    expect(current(10)).toBe(40);
    expect(current(50)).toBe(50);
    expect(progressOf('streak-60', save)?.current).toBe(40);
  });

  it('uses the saved best score', () => {
    const save = { ...defaultSave(), bestScore: 120 };
    expect(progressOf('score-150', save)).toEqual({
      current: 120,
      target: 600,
    });
  });

  it('counts only the run where the save keeps no best', () => {
    const save = saveWith({ perfects: 500 });
    expect(progressOf('perfect-30', save)?.current).toBe(0);
    const run = makeRun({ perfects: 12 });
    expect(progressOf('perfect-30', save, run)?.current).toBe(12);
  });

  it('adds the run to the lifetime totals', () => {
    const save = saveWith({ totalScore: 1000, runs: 3 });
    const run = makeRun({ score: 200 });
    expect(progressOf('total-5000', save, run)?.current).toBe(1200);
    expect(progressOf('runs-10', save, run)?.current).toBe(4);
    expect(progressOf('runs-10', save)?.current).toBe(3);
  });

  it('stays full after the unlock', () => {
    const save = unlockAchievements(empty, ['perfect-30']);
    expect(progressOf('perfect-30', save)?.current).toBe(30);
  });
});

describe('unlockAchievements', () => {
  const now = new Date('2026-05-04T10:00:00.000Z');

  it('adds the date and the XP, and does not change the input', () => {
    const next = unlockAchievements(empty, ['score-50', 'first-fever'], now);
    expect(next.totalXp).toBe(25);
    expect(next.achievements).toEqual({
      'score-50': now.toISOString(),
      'first-fever': now.toISOString(),
    });
    expect(empty).toEqual(defaultSave());
    const view = listAchievements(next).find(a => a.id === 'score-50');
    expect(view).toMatchObject({
      unlocked: true,
      unlockedAt: now.toISOString(),
    });
  });

  it('pays each id one time and ignores unknown ids', () => {
    const once = unlockAchievements(empty, ['score-50', 'score-50'], now);
    expect(once.totalXp).toBe(10);
    const again = unlockAchievements(
      deepFreeze(once),
      ['score-50', 'nope', 'toString', '__proto__'],
      new Date('2027-01-01')
    );
    expect(again).toEqual(once);
  });

  it('removes an unlocked achievement from the new ones', () => {
    const save = unlockAchievements(empty, ['score-50']);
    expect(idsFor(makeRun({ score: 60 }), save)).toEqual([]);
  });

  it('gives views without unlockedAt for locked achievements', () => {
    for (const a of all) expect(a).not.toHaveProperty('unlockedAt');
  });
});
