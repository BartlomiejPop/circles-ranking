/**
 * Plays a run again from its seed and its log. It has no DOM and no clock, so
 * a server can check a run. The input can come from anybody: it trusts nothing.
 */
import { createGame } from '../core/game';
import type { RunSummary } from '../core/types';
import { createRunJudge, type Suspicion } from '../fairplay/runJudge';
import { LogError, readLog, TICKS_PER_MS } from './log';
import { applyStep } from './runDriver';

export type ReplayResult =
  | {
      ok: true;
      summary: RunSummary;
      /** The time ran out. False when the player left the run. */
      ended: boolean;
      /**
       * `null` for a run that looks fair. Never `automation`: only the
       * browser knows that.
       */
      suspicion: Suspicion | null;
      /** Real time from the start of the run to the last entry, with pauses. */
      realMs: number;
    }
  | { ok: false; problem: string };

const MAX_SEED = 2 ** 32 - 1;

const isSeed = (value: unknown): value is number =>
  typeof value === 'number' &&
  Number.isInteger(value) &&
  value >= 0 &&
  value <= MAX_SEED;

/** The caller must compare the rules version of the run with `RULES_VERSION`. */
export function replayRun(seed: unknown, log: unknown): ReplayResult {
  if (!isSeed(seed)) return { ok: false, problem: 'The seed is not valid' };
  if (typeof log !== 'string') {
    return { ok: false, problem: 'The log is not text' };
  }

  const game = createGame();
  const judge = createRunJudge();
  game.on(event => judge.handleEvent(event));
  const { state } = game;
  let ticks = 0;

  function expectPhase(...phases: (typeof state.phase)[]): void {
    if (!phases.includes(state.phase)) {
      throw new LogError(`An entry does not fit the phase "${state.phase}"`);
    }
  }

  try {
    readLog(log, {
      resize({ width, height, insets }) {
        expectPhase('idle', 'ready', 'playing', 'paused');
        game.resize(width, height, insets);
        // The first entry is the playfield at the start.
        if (state.phase === 'idle') game.start({ seed, bestScore: 0 });
      },
      step(stepTicks) {
        expectPhase('ready', 'playing', 'paused');
        ticks += stepTicks;
        if (state.phase === 'playing') applyStep(game, judge, stepTicks);
      },
      press(x, y) {
        expectPhase('ready', 'playing');
        game.pointerDown(x, y);
      },
      pause() {
        expectPhase('ready', 'playing');
        game.pause();
      },
      resume() {
        expectPhase('paused');
        game.resume();
      },
    });
  } catch (error) {
    if (error instanceof LogError) {
      return { ok: false, problem: error.message };
    }
    throw error;
  }
  if (state.phase === 'idle') return { ok: false, problem: 'The log is empty' };

  return {
    ok: true,
    summary: game.summary(),
    ended: state.phase === 'over',
    suspicion: judge.suspicion,
    realMs: ticks / TICKS_PER_MS,
  };
}
