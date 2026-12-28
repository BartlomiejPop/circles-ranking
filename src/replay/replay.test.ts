import { describe, expect, it } from 'vitest';
import { createGame } from '../core/game';
import { createRunJudge } from '../fairplay/runJudge';
import { PROFILES, type Profile, type ProfileName } from '../sim/player';
import { createLogWriter, LIMITS } from './log';
import { replayInParts, replayRun } from './replay';
import { createRunDriver } from './runDriver';
import { playTestRun, type PlayedRun } from './testRuns';

const FIELD = {
  width: 800,
  height: 600,
  insets: { top: 0, right: 0, bottom: 0, left: 0 },
};
/** Plays for a very long time, to see how large a log gets. */
const MARATHON: Profile = {
  ...PROFILES.expert,
  reactionMs: 150,
  reactionSdMs: 16,
  reactionTailMs: 8,
  fittsB: 60,
  movementSd: 0.08,
  aimSd: 0.2,
};

function expectSameReplay(played: PlayedRun): void {
  const { record, summary, suspicion, ended, realMs } = played;
  if (!record) throw new Error('The run has no record');
  const result = replayRun(record.seed, record.log);
  // `toEqual`, not `toBeCloseTo`: a server compares the exact numbers.
  expect(result).toMatchObject({ ok: true, summary, suspicion, ended });
  if (result.ok) expect(Math.abs(result.realMs - realMs)).toBeLessThan(10);
}

function problemOf(seed: unknown, log: unknown): string {
  const result = replayRun(seed, log);
  return result.ok ? '' : result.problem;
}

/** A log that starts with the playfield. */
function logWith(write: (log: ReturnType<typeof createLogWriter>) => void) {
  const log = createLogWriter();
  log.resize(FIELD);
  write(log);
  return log.text() ?? '';
}

describe('a replay', () => {
  const names = Object.keys(PROFILES) as ProfileName[];
  describe.each(names)('of a %s player', name => {
    it.each(['desktop', 'phone'] as const)(
      'gives the same result on a %s, with pauses and resizes',
      field => {
        for (let seed = 1; seed <= 40; seed += 1) {
          expectSameReplay(
            playTestRun({
              seed,
              field,
              profile: PROFILES[name],
              framesPerSecond: [60, 90, 120, 144][seed % 4] ?? 60,
              disturbed: seed % 5 !== 0,
            })
          );
        }
      },
      60_000
    );
  });

  it('works for a run that the player left', () => {
    const played = playTestRun({
      seed: 3,
      field: 'phone',
      profile: PROFILES.expert,
      framesPerSecond: 60,
      maxMs: 20_000,
    });
    expect(played.ended).toBe(false);
    expectSameReplay(played);
  });

  it('gives the spread of the smallest playfield', () => {
    const spreadOf = (log: string): number => {
      const result = replayRun(1, log);
      return result.ok ? result.smallestSpread : NaN;
    };
    const phone = {
      width: 390,
      height: 700,
      insets: { ...FIELD.insets, top: 100, bottom: 30 },
    };
    const tiny = { ...FIELD, width: 120, height: 120 };
    const falseInsets = {
      ...FIELD,
      insets: { ...FIELD.insets, left: 700, top: 500 },
    };
    expect(spreadOf(logWith(log => log.resize(phone)))).toBeCloseTo(11.6, 1);
    // The playfield counts also when it was small for a moment only.
    for (const small of [tiny, falseInsets]) {
      const log = logWith(
        writer => (writer.resize(small), writer.resize(phone))
      );
      expect(spreadOf(log)).toBeLessThan(1);
    }
  });

  it('gives other circles for another seed', () => {
    const { record, summary } = playTestRun({
      seed: 4,
      field: 'phone',
      profile: PROFILES.casual,
      framesPerSecond: 60,
    });
    const other = replayRun(5, record?.log);
    if (other.ok) expect(other.summary.score).toBeLessThan(summary.score);
  });

  it('keeps the log of a long run small', () => {
    const played = playTestRun({
      seed: 1,
      field: 'phone',
      profile: MARATHON,
      framesPerSecond: 60,
      maxMs: 14 * 60_000,
    });
    expectSameReplay(played);
    expect(played.summary.durationMs).toBeGreaterThan(5 * 60_000);
    const minutes = played.realMs / 60_000;
    expect((played.record?.log.length ?? 0) / minutes).toBeLessThan(5000);
  });
});

describe('the run driver', () => {
  it('starts each run with its own seed and log', () => {
    const game = createGame();
    const driver = createRunDriver(game, createRunJudge());
    driver.resize(FIELD);
    expect(driver.record()).toBeNull();
    driver.start({ seed: 7, bestScore: 0 }, 0);
    const first = game.state.circles[0];
    driver.press(first?.x ?? 0, first?.y ?? 0, 100);
    driver.start({ seed: 7, bestScore: 0 }, 200);
    expect(game.state.circles[0]).toMatchObject({ x: first?.x, y: first?.y });
    driver.start({ seed: 8, bestScore: 0 }, 300);
    expect(game.state.circles[0]?.x).not.toBe(first?.x);
    expect(driver.record()).toMatchObject({ seed: 8, log: logWith(() => {}) });
  });

  it('counts the time of a pause without frames', () => {
    const driver = createRunDriver(createGame(), createRunJudge());
    driver.start({ seed: 1, bestScore: 0 }, 1000);
    driver.pause();
    driver.resume(61_000);
    const { seed, log } = driver.record() ?? {};
    expect(replayRun(seed, log)).toMatchObject({ ok: true, realMs: 60_000 });
  });

  it('gives no record when the log is too long', () => {
    const driver = createRunDriver(createGame(), createRunJudge());
    driver.start({ seed: 1, bestScore: 0 }, 0);
    for (let i = 0; i < LIMITS.chars / 2; i += 1) {
      driver.pause();
      driver.resume(0);
    }
    expect(driver.record()).toBeNull();
  });
});

describe('the limits of a server', () => {
  const limits = { minSpread: 6.5, maxPauses: 2 };
  const reasonOf = (log: string): string => {
    const result = replayRun(1, log, limits);
    return result.ok ? 'ok' : result.reason;
  };

  it('stop a small playfield, also for a moment', () => {
    const small = { ...FIELD, width: 200, height: 200 };
    expect(reasonOf(logWith(() => {}))).toBe('ok');
    expect(
      reasonOf(logWith(log => (log.resize(small), log.resize(FIELD))))
    ).toBe('playfield');
  });

  it('stop a run with many pauses', () => {
    const withPauses = (count: number): string =>
      logWith(log => {
        for (let i = 0; i < count; i += 1) (log.pause(), log.resume());
      });
    expect(reasonOf(withPauses(2))).toBe('ok');
    expect(reasonOf(withPauses(3))).toBe('pauses');
  });

  it('stop a program that needs no time', () => {
    const game = createGame();
    const driver = createRunDriver(game, createRunJudge());
    driver.resize(FIELD);
    driver.start({ seed: 1, bestScore: 0 }, 0);
    for (let i = 0; i < 200; i += 1) {
      const target = game.state.circles.find(({ kind }) => kind === 'target');
      driver.press((target?.x ?? 0) + (i % 9) * 4, target?.y ?? 0, 0);
    }
    expect(reasonOf(driver.record()?.log ?? '')).toBe('suspicion');
  });

  it('do not change a fair run, and it stops between the parts', () => {
    const { record, summary } = playTestRun({
      seed: 6,
      field: 'phone',
      profile: PROFILES.expert,
      framesPerSecond: 144,
    });
    const { seed, log = '' } = record ?? {};
    const replay = replayInParts(seed, log, limits);
    let parts = 1;
    let step = replay.next();
    for (; !step.done; step = replay.next()) parts += 1;
    expect(step.value).toMatchObject({ ok: true, summary });
    expect(parts).toBeGreaterThanOrEqual(Math.floor(log.length / 2100));
  });
});

describe('bad input', () => {
  const good = logWith(log => log.step(100));

  it.each([undefined, null, '1', NaN, -1, 1.5, 2 ** 32, Infinity, {}])(
    'refuses the seed %s',
    seed => {
      expect(problemOf(seed, good)).toContain('seed');
    }
  );

  it.each([undefined, null, 5, {}, [good]])('refuses the log %s', log => {
    expect(problemOf(1, log)).toContain('not text');
  });

  it.each([
    ['nothing', ''],
    ['another letter', `${good}!`],
    ['a letter with no meaning', `${good}_`],
    ['a cut entry', logWith(log => log.press(100, 100)).slice(0, -1)],
    ['a step that is not in the list', `${logWith(() => {})}A`],
    ['an empty step', logWith(log => log.step(0))],
    ['a step of more than a day', logWith(log => log.step(1e10))],
    ['a number that never ends', `${logWith(() => {})}s${'_'.repeat(50)}`],
    ['a huge playfield', logWith(log => log.resize({ ...FIELD, width: 1e6 }))],
    ['too many letters', good + 'k'.repeat(LIMITS.chars)],
    ['no playfield at the start', good.slice(good.indexOf('s'))],
    ['a pause in a pause', logWith(log => (log.pause(), log.pause()))],
    ['a press in a pause', logWith(log => (log.pause(), log.press(1, 1)))],
    ['a resume with no pause', logWith(log => log.resume())],
  ])('refuses %s', (_, log) => {
    expect(problemOf(1, log)).not.toBe('');
  });

  it('refuses entries after the end', () => {
    const { record } = playTestRun({
      seed: 2,
      field: 'phone',
      profile: PROFILES.novice,
      framesPerSecond: 60,
    });
    const { seed, log = '' } = record ?? {};
    expect(problemOf(seed, log)).toBe('');
    // `k` repeats the last step, and `v` is a pause.
    expect(problemOf(seed, `${log}k`)).toContain('over');
    expect(problemOf(seed, `${log}v`)).toContain('over');
  });

  it('never throws and never hangs, whatever the text is', () => {
    const letters =
      'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
    for (let i = 0; i < 3000; i += 1) {
      const noise = Array.from({ length: i % 60 }, (_, at) =>
        letters.charAt((i * 7919 + at * at * 104_729 + at * i) % 64)
      ).join('');
      expect(() => replayRun(i, good + noise)).not.toThrow();
    }
  });
});
