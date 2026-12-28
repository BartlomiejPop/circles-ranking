import { describe, expect, it } from 'vitest';
import { RULES_VERSION } from '../core/rules';
import browserRuns from './browserRuns.json';
import { replayRun } from './replay';

/** Real runs, which `npm run test:browsers -- --save` recorded. */
describe.each(Object.entries(browserRuns))('a run in %s', (_, runs) => {
  it('gives the same numbers in Node', () => {
    for (const { record, summary } of runs) {
      expect(record.rulesVersion).toBe(RULES_VERSION);
      expect(replayRun(record.seed, record.log)).toMatchObject({
        ok: true,
        summary,
        suspicion: null,
      });
    }
    expect(runs.map(({ summary }) => summary.hits > 0)).toEqual([true, true]);
  });
});
