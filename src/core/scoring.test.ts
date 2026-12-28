import { describe, expect, it } from 'vitest';
import { CONFIG } from './config';
import { mulberry32 } from './rng';
import {
  gradeForFraction,
  milestonePassed,
  multiplierForStreak,
  multiplierProgressForStreak,
} from './scoring';

describe('scoring', () => {
  it('grades a hit by the part of the limit that it used', () => {
    const { perfectFraction, greatFraction } = CONFIG.grade;
    const grade = (used: number) => gradeForFraction(used, CONFIG.grade);
    expect(grade(0)).toBe('perfect');
    expect(grade(perfectFraction)).toBe('perfect');
    expect(grade(perfectFraction + 0.01)).toBe('great');
    expect(grade(greatFraction)).toBe('great');
    expect(grade(greatFraction + 0.01)).toBe('good');
  });

  it('gives the multiplier and its progress for a streak', () => {
    const { multiplierThresholds: thresholds } = CONFIG.scoring;
    expect(
      [0, 7, 8, 19, 20, 40, 69, 70, 500].map(streak =>
        multiplierForStreak(streak, thresholds)
      )
    ).toEqual([1, 1, 2, 2, 3, 4, 4, 5, 5]);
    expect(multiplierProgressForStreak(0, thresholds)).toBe(0);
    expect(multiplierProgressForStreak(4, thresholds)).toBe(0.5);
    expect(multiplierProgressForStreak(8, thresholds)).toBe(0);
    expect(multiplierProgressForStreak(14, thresholds)).toBe(0.5);
    expect(multiplierProgressForStreak(70, thresholds)).toBe(1);
  });

  it('gives only the highest milestone that the score passed', () => {
    expect(milestonePassed(0, 49, 50)).toBeNull();
    expect(milestonePassed(49, 50, 50)).toBe(50);
    expect(milestonePassed(50, 51, 50)).toBeNull();
    expect(milestonePassed(49, 160, 50)).toBe(150);
  });
});

describe('mulberry32', () => {
  it('repeats the same numbers for the same seed', () => {
    const first = mulberry32(7);
    const second = mulberry32(7);
    const numbers = Array.from({ length: 100 }, () => first());
    expect(numbers).toEqual(Array.from({ length: 100 }, () => second()));
    expect(numbers.every(n => n >= 0 && n < 1)).toBe(true);
    expect(mulberry32(8)()).not.toBe(numbers[0]);
  });
});
