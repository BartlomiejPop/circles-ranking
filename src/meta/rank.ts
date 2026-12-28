import type { RankInfo } from './types';

/** `[first level, title]`, by rising level. */
const TITLES: readonly (readonly [number, string])[] = [
  [1, 'Rookie'],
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
];

/** XP from `level` to the next one. Low at the start, then it grows fast. */
function xpForLevel(level: number): number {
  const step = level - 1;
  return 70 + 50 * step + 4 * step * step;
}

function titleFor(level: number): string {
  let title = '';
  for (const [from, name] of TITLES) {
    if (level >= from) title = name;
  }
  return title;
}

export function getRank(totalXp: number): RankInfo {
  // The upper limit keeps the loop short for a damaged value.
  const xp = totalXp > 0 ? Math.min(totalXp, Number.MAX_SAFE_INTEGER) : 0;
  let level = 1;
  let xpIntoLevel = xp;
  while (xpIntoLevel >= xpForLevel(level)) {
    xpIntoLevel -= xpForLevel(level);
    level += 1;
  }
  const needed = xpForLevel(level);
  return {
    level,
    title: titleFor(level),
    totalXp: xp,
    xpIntoLevel,
    xpForLevel: needed,
    progress: xpIntoLevel / needed,
  };
}
