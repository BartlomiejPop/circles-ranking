/**
 * Plays a run again from its seed and its log. It has no DOM and no clock, so
 * a server can check a run. The input can come from anybody: it trusts nothing.
 */
import { CONFIG } from '../core/config';
import { createGame } from '../core/game';
import { targetSpread } from '../core/spawn';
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
      /**
       * How far apart targets could be on the smallest playfield of the run, in
       * target radii. A server can refuse a playfield that is too small.
       */
      smallestSpread: number;
    }
  | { ok: false; reason: RefusalReason; problem: string };

export type RefusalReason =
  /** The seed or the log is not valid. */
  | 'input'
  /** The playfield was too small. */
  | 'playfield'
  | 'pauses'
  /** The judge does not think that a person played. */
  | 'suspicion';

/** What a server allows. The replay stops at once when a run breaks one. */
export interface ReplayLimits {
  /** For `smallestSpread`. */
  minSpread: number;
  maxPauses: number;
}

class Refusal extends Error {
  constructor(
    readonly reason: RefusalReason,
    message: string
  ) {
    super(message);
  }
}

const MAX_SEED = 2 ** 32 - 1;

const isSeed = (value: unknown): value is number =>
  typeof value === 'number' &&
  Number.isInteger(value) &&
  value >= 0 &&
  value <= MAX_SEED;

/** The caller must compare the rules version of the run with `RULES_VERSION`. */
export function replayRun(
  seed: unknown,
  log: unknown,
  limits?: ReplayLimits
): ReplayResult {
  const replay = replayInParts(seed, log, limits);
  for (;;) {
    const { done, value } = replay.next();
    if (done) return value;
  }
}

const refuse = (reason: RefusalReason, problem: string): ReplayResult => ({
  ok: false,
  reason,
  problem,
});

/**
 * As `replayRun`, but it stops after each short part of the log. A server can
 * answer other requests before it calls `next()` again.
 */
export function* replayInParts(
  seed: unknown,
  log: unknown,
  limits?: ReplayLimits
): Generator<undefined, ReplayResult> {
  if (!isSeed(seed)) return refuse('input', 'The seed is not valid');
  if (typeof log !== 'string') return refuse('input', 'The log is not text');

  const game = createGame();
  const judge = createRunJudge();
  game.on(event => judge.handleEvent(event));
  const { state } = game;
  let ticks = 0;
  let smallestSpread = Infinity;
  let pauses = 0;

  function checkJudge(): void {
    if (limits && judge.suspicion) {
      throw new Refusal('suspicion', judge.suspicion);
    }
  }

  function expectPhase(...phases: (typeof state.phase)[]): void {
    if (!phases.includes(state.phase)) {
      throw new LogError(`An entry does not fit the phase "${state.phase}"`);
    }
  }

  try {
    yield* readLog(log, {
      resize({ width, height, insets }) {
        expectPhase('idle', 'ready', 'playing', 'paused');
        const field = { width, height, insets };
        smallestSpread = Math.min(smallestSpread, targetSpread(field, CONFIG));
        if (limits && smallestSpread < limits.minSpread) {
          throw new Refusal('playfield', 'The playfield is too small');
        }
        game.resize(width, height, insets);
        // The first entry is the playfield at the start.
        if (state.phase === 'idle') game.start({ seed, bestScore: 0 });
      },
      step(stepTicks) {
        expectPhase('ready', 'playing', 'paused');
        ticks += stepTicks;
        if (state.phase === 'playing') applyStep(game, judge, stepTicks);
        checkJudge();
      },
      press(x, y) {
        expectPhase('ready', 'playing');
        game.pointerDown(x, y);
        checkJudge();
      },
      pause() {
        expectPhase('ready', 'playing');
        pauses += 1;
        if (limits && pauses > limits.maxPauses) {
          throw new Refusal('pauses', 'The run has too many pauses');
        }
        game.pause();
      },
      resume() {
        expectPhase('paused');
        game.resume();
      },
    });
  } catch (error) {
    if (error instanceof LogError) return refuse('input', error.message);
    if (error instanceof Refusal) return refuse(error.reason, error.message);
    throw error;
  }
  if (state.phase === 'idle') return refuse('input', 'The log is empty');

  return {
    ok: true,
    summary: game.summary(),
    ended: state.phase === 'over',
    suspicion: judge.suspicion,
    realMs: ticks / TICKS_PER_MS,
    smallestSpread,
  };
}
