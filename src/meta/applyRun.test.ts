import { describe, expect, it } from 'vitest';
import { findNewAchievements, unlockAchievements } from './achievements';
import { applyRun, xpForScore } from './applyRun';
import { defaultSave } from './defaults';
import { getRank } from './rank';
import { deepFreeze, makeRun } from './testUtils';

const now = new Date('2026-05-04T10:00:00.000Z');
const first = deepFreeze(defaultSave());
const run = deepFreeze(
  makeRun({
    score: 320,
    hits: 55,
    durationMs: 31_000,
    maxStreak: 21,
    maxMultiplier: 3,
    stageIndex: 1,
    perfects: 10,
    clutches: 2,
    misclicks: 1,
    fevers: 1,
    shieldsUsed: 1,
    bonusHits: { time: 2, gold: 1, freeze: 0, shield: 1 },
    lowestLimitMs: 690,
  })
);

describe('applyRun', () => {
  it('records a first run', () => {
    const result = applyRun(first, run, now);
    // score-50 10, first-gold 10, first-fever 15, shield-save 30.
    const xp = xpForScore(320) + 65;
    expect(result.newAchievements.map(a => a.id)).toEqual([
      'score-50',
      'first-gold',
      'first-fever',
      'shield-save',
    ]);
    expect(result.newAchievements.every(a => a.unlocked)).toBe(true);
    expect(result).toMatchObject({
      isNewBest: true,
      previousBest: 0,
      xpGained: xp,
      rankBefore: getRank(0),
      rankAfter: getRank(xp),
    });
    expect(result.rankAfter.level).toBe(2);
    expect(result.save).toMatchObject({ bestScore: 320, totalXp: xp });
    expect(result.save.lifetime).toEqual({
      runs: 1,
      totalScore: 320,
      totalHits: 55,
      totalPlayMs: 31_000,
      bestStreak: 21,
      bestMultiplier: 3,
      bestStageIndex: 1,
      perfects: 10,
      clutches: 2,
      fevers: 1,
      shieldsUsed: 1,
      bonusHits: { time: 2, gold: 1, freeze: 0, shield: 1 },
    });
    expect(first).toEqual(defaultSave());
  });

  it('adds a later run to the totals and keeps the bests', () => {
    const one = deepFreeze(applyRun(first, run, now));
    const worse = makeRun({
      score: 30,
      hits: 20,
      durationMs: 9000,
      maxStreak: 8,
      maxMultiplier: 2,
      stageIndex: 0,
      perfects: 3,
      lowestLimitMs: 850,
      bonusHits: { time: 1, gold: 0, freeze: 0, shield: 0 },
    });
    const two = applyRun(one.save, worse, now);
    expect(two).toMatchObject({
      isNewBest: false,
      previousBest: 320,
      xpGained: xpForScore(30),
      newAchievements: [],
      rankBefore: one.rankAfter,
    });
    expect(two.save.bestScore).toBe(320);
    expect(two.save.totalXp).toBe(one.save.totalXp + xpForScore(30));
    expect(two.save.lifetime).toMatchObject({
      runs: 2,
      totalScore: 350,
      totalHits: 75,
      totalPlayMs: 40_000,
      bestStreak: 21,
      bestMultiplier: 3,
      bestStageIndex: 1,
      perfects: 13,
      bonusHits: { time: 3, gold: 1, freeze: 0, shield: 1 },
    });
  });

  it('is not a new best when the score is equal', () => {
    const save = { ...defaultSave(), bestScore: 320 };
    expect(applyRun(save, run, now).isNewBest).toBe(false);
  });

  it('does not pay again for unlocks from during the run', () => {
    const ids = findNewAchievements(first, run).map(a => a.id);
    const during = deepFreeze(unlockAchievements(first, ids, now));
    const result = applyRun(during, run, new Date('2027-01-01'));
    expect(result.newAchievements).toEqual([]);
    expect(result.xpGained).toBe(xpForScore(320));
    expect(result.save.totalXp).toBe(applyRun(first, run, now).save.totalXp);
    expect(result.save.achievements).toEqual(during.achievements);
  });

  it('counts a run with 0 points', () => {
    const result = applyRun(first, makeRun(), now);
    expect(result.save.lifetime.runs).toBe(1);
    expect(result).toMatchObject({ isNewBest: false, xpGained: 0 });
  });

  it('does not share objects with its input', () => {
    const input = defaultSave();
    const { save } = applyRun(input, makeRun(), now);
    save.settings.muted = true;
    save.lifetime.bonusHits.gold = 9;
    expect(input).toEqual(defaultSave());
  });
});
