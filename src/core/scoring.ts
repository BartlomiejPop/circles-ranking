import { CONFIG, type GameConfig } from './config';
import type { GameState, HitGrade } from './types';

/** `usedFraction` is the part of the time limit that the player used. */
export function gradeForFraction(
  usedFraction: number,
  config: GameConfig['grade']
): HitGrade {
  if (usedFraction <= config.perfectFraction) return 'perfect';
  if (usedFraction <= config.greatFraction) return 'great';
  return 'good';
}

export function multiplierForStreak(
  streak: number,
  thresholds: readonly number[]
): number {
  const reached = thresholds.filter(threshold => streak >= threshold).length;
  return Math.max(reached, 1);
}

/** 0 to 1: progress to the next multiplier. 1 at the top multiplier. */
export function multiplierProgressForStreak(
  streak: number,
  thresholds: readonly number[]
): number {
  const multiplier = multiplierForStreak(streak, thresholds);
  const from = thresholds[multiplier - 1] ?? 0;
  const to = thresholds[multiplier];
  return to === undefined ? 1 : (streak - from) / (to - from);
}

/** What the points of a hit are multiplied by now, with the fever. */
export function totalMultiplier({
  multiplier,
  fever,
}: Pick<GameState, 'multiplier' | 'fever'>): number {
  return multiplier * (fever.active ? CONFIG.scoring.feverMultiplier : 1);
}

/** The highest multiple of `every` that the score passed, or `null` for none. */
export function milestonePassed(
  previousScore: number,
  score: number,
  every: number
): number | null {
  const milestone = Math.floor(score / every) * every;
  return milestone > previousScore ? milestone : null;
}
