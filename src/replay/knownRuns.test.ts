import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { RULES_VERSION } from '../core/rules';
import { PROFILES } from '../sim/player';
import knownRuns from './knownRuns.json';
import { replayRun } from './replay';
import { playTestRun } from './testRuns';

/**
 * Long stored runs. They fail when the code of the rules changes and no number
 * in the config does. Then raise `RULES_VERSION` and store new runs:
 * `SAVE_RUNS=1 npx vitest run src/replay/knownRuns.test.ts`
 */
if (import.meta.env.SAVE_RUNS) {
  const runs = ([11, 12, 13] as const).map(seed => {
    const { record, summary } = playTestRun({
      seed,
      profile: PROFILES.expert,
      field: seed === 11 ? 'desktop' : 'phone',
      framesPerSecond: 60,
      disturbed: true,
    });
    return { ...record, summary };
  });
  writeFileSync(
    'src/replay/knownRuns.json',
    `${JSON.stringify(runs, null, 2)}\n`
  );
}

describe('the stored runs', () => {
  it.runIf(!import.meta.env.SAVE_RUNS)('give the same numbers', () => {
    expect(knownRuns.length).toBeGreaterThan(0);
    for (const { rulesVersion, seed, log, summary } of knownRuns) {
      expect(rulesVersion).toBe(RULES_VERSION);
      expect(
        replayRun(seed, log),
        'The rules changed. Raise RULES_VERSION and store new runs.'
      ).toMatchObject({ ok: true, ended: true, summary });
    }
  });
});
