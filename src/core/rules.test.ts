import { describe, expect, it } from 'vitest';
import { CONFIG } from './config';
import { RULES_VERSION } from './rules';
import history from './rules.history.json';
import { STAGES } from './stages';

/**
 * The numbers of each version of the rules. After a change of a number, raise
 * `RULES_VERSION` and add its numbers here. Never change an old version: runs
 * in the ranking were played with it.
 */
const versions: Record<string, unknown> = history;

const rulesNow = {
  config: CONFIG,
  stageMinScores: STAGES.map(({ minScore }) => minScore),
};

describe('the rules version', () => {
  it('has the numbers of the game', () => {
    expect(
      versions[RULES_VERSION],
      'A number of the rules changed. Raise RULES_VERSION in rules.ts and add the new numbers to rules.history.json.'
    ).toEqual(rulesNow);
  });

  it('is the newest version, and each version has other numbers', () => {
    const numbers = Object.keys(versions).map(Number);
    expect(Math.max(...numbers)).toBe(RULES_VERSION);
    const texts = Object.values(versions).map(rules => JSON.stringify(rules));
    expect(new Set(texts).size).toBe(texts.length);
  });
});
