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

const idsFor = (run: RunSummary, save: SaveData = empty) =>
  findNewAchievements(save, run).map(view => view.id);

/** `[id, the run one under the goal, the run at the goal]`. */
const boundaries: [string, Partial<RunSummary>, Partial<RunSummary>][] = [
  ['first-fever', {}, { fevers: 1 }],
  ['score-50', { score: 199 }, { score: 200 }],
  ['score-400', { score: 1499 }, { score: 1500 }],
  ['score-10000', { score: 9999 }, { score: 10000 }],
  ['score-20000', { score: 19999 }, { score: 20000 }],
  ['score-30000', { score: 29999 }, { score: 30000 }],
  ['score-40000', { score: 39999 }, { score: 40000 }],
  ['score-60000', { score: 59999 }, { score: 60000 }],
  ['streak-25', { maxStreak: 24 }, { maxStreak: 25 }],
  ['streak-60', { maxStreak: 59 }, { maxStreak: 60 }],
  ['streak-100', { maxStreak: 99 }, { maxStreak: 100 }],
  ['streak-200', { maxStreak: 199 }, { maxStreak: 200 }],
  ['streak-300', { maxStreak: 299 }, { maxStreak: 300 }],
  ['streak-400', { maxStreak: 399 }, { maxStreak: 400 }],
  ['streak-500', { maxStreak: 499 }, { maxStreak: 500 }],
  ['streak-750', { maxStreak: 749 }, { maxStreak: 750 }],
  ['streak-1000', { maxStreak: 999 }, { maxStreak: 1000 }],
  ['stage-6', { stageIndex: 1 }, { stageIndex: 2 }],
  ['stage-9', { stageIndex: 4 }, { stageIndex: 5 }],
  ['stage-17500', { stageIndex: 6 }, { stageIndex: 7 }],
  ['stage-12', { stageIndex: 9 }, { stageIndex: 10 }],
  ['stage-35000', { stageIndex: 11 }, { stageIndex: 12 }],
  ['stage-50000', { stageIndex: 14 }, { stageIndex: 15 }],
  ['stage-75000', { stageIndex: 16 }, { stageIndex: 17 }],
  ['stage-100000', { stageIndex: 17 }, { stageIndex: 18 }],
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
      expect(a.xp).toBeLessThanOrEqual(3000);
    }
  });

  it('gives more XP the later the achievement is', () => {
    const xp = all.map(a => a.xp);
    expect(xp).toEqual([...xp].sort((a, b) => a - b));
  });

  it('has a boundary test for every achievement', () => {
    const tested = boundaries.map(([id]) => id);
    expect(tested.sort()).toEqual(all.map(a => a.id).sort());
  });

  it('unlocks nothing for an empty run', () => {
    expect(idsFor(makeRun())).toEqual([]);
  });

  it('unlocks only easy ones for a short first run', () => {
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
    });
    expect(idsFor(first)).toEqual(['score-50', 'first-fever']);
  });
});

describe('boundaries', () => {
  it.each(boundaries)('%s', (id, under, at) => {
    expect(idsFor(makeRun(under))).not.toContain(id);
    expect(idsFor(makeRun(at))).toContain(id);
  });

  it('gives the goals that the save reached before they existed', () => {
    const save = { ...saveWith({ bestStreak: 320 }), bestScore: 21_000 };
    const ids = idsFor(makeRun(), save);
    expect(ids).toContain('score-20000');
    expect(ids).toContain('streak-300');
    expect(ids).not.toContain('score-30000');
    expect(ids).not.toContain('streak-400');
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
    expect(progressOf('score-400', save)).toEqual({
      current: 120,
      target: 1500,
    });
  });

  it('adds the run to the lifetime totals', () => {
    const save = saveWith({ fevers: 0 });
    expect(progressOf('first-fever', save)?.current).toBe(0);
    const run = makeRun({ fevers: 1 });
    expect(progressOf('first-fever', save, run)?.current).toBe(1);
  });

  it('stays full after the unlock', () => {
    const save = unlockAchievements(empty, ['streak-300']);
    expect(progressOf('streak-300', save)?.current).toBe(300);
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
