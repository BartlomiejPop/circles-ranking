import { describe, expect, it } from 'vitest';
import { getRank } from './rank';

/** The lowest total XP of a level. */
function xpToReach(level: number): number {
  let xp = 0;
  for (let l = 1; l < level; l++) xp += getRank(xp).xpForLevel;
  return xp;
}

describe('getRank', () => {
  it('starts at level 1 as a Rookie', () => {
    expect(getRank(0)).toEqual({
      level: 1,
      title: 'Rookie',
      totalXp: 0,
      xpIntoLevel: 0,
      xpForLevel: 70,
      progress: 0,
    });
  });

  it.each([-5, Number.NaN])('treats %s as 0', xp => {
    expect(getRank(xp)).toEqual(getRank(0));
  });

  it('ends for a huge value', () => {
    expect(getRank(Infinity).level).toBeGreaterThan(1000);
  });

  it('changes level exactly at each boundary', () => {
    for (let level = 2; level <= 60; level++) {
      const xp = xpToReach(level);
      expect(getRank(xp)).toMatchObject({ level, xpIntoLevel: 0 });
      const before = getRank(xp - 1);
      expect(before.level).toBe(level - 1);
      expect(before.xpIntoLevel).toBe(before.xpForLevel - 1);
    }
  });

  it('needs more XP for each level', () => {
    for (let level = 2; level <= 80; level++) {
      expect(getRank(xpToReach(level)).xpForLevel).toBeGreaterThan(
        getRank(xpToReach(level - 1)).xpForLevel
      );
    }
  });

  it('never goes down, and keeps progress under 1', () => {
    let last = 1;
    for (let xp = 0; xp < 60_000; xp += 7) {
      const rank = getRank(xp);
      expect(rank.level).toBeGreaterThanOrEqual(last);
      expect(rank.progress).toBeGreaterThanOrEqual(0);
      expect(rank.progress).toBeLessThan(1);
      expect(rank.progress).toBe(rank.xpIntoLevel / rank.xpForLevel);
      last = rank.level;
    }
  });

  it('keeps the pace targets', () => {
    // A first run of 80 points passes level 1.
    expect(getRank(80).level).toBeGreaterThanOrEqual(2);
    // Level 5 after about 5 fair runs of 130 XP.
    expect(getRank(5 * 130).level).toBe(5);
    // Level 30 needs more than 100 runs of 500 XP.
    expect(xpToReach(30)).toBeGreaterThan(50_000);
  });

  it.each([
    [2, 'Rookie'],
    [3, 'Clicker'],
    [5, 'Sharp Eye'],
    [8, 'Quick Hand'],
    [11, 'Circle Hunter'],
    [15, 'Reflex Pro'],
    [19, 'Speedster'],
    [24, 'Ace'],
    [30, 'Master'],
    [40, 'Grandmaster'],
    [50, 'Legend'],
    [90, 'Legend'],
  ])('gives level %i the title %s', (level, title) => {
    expect(getRank(xpToReach(level)).title).toBe(title);
  });
});
