/**
 * Gives the input of the player to the game and writes the same values to the
 * log. All input of a run must go through it, or a replay gives other numbers.
 */
import { RULES_VERSION } from '../core/rules';
import type { Game } from '../core/types';
import type { RunJudge } from '../fairplay/runJudge';
import {
  createLogWriter,
  LIMITS,
  TICKS_PER_MS,
  toLogField,
  toLogPosition,
  type Field,
  type LogWriter,
} from './log';

/** A longer step (a slow device, a tab switch) counts as this much game time. */
export const MAX_STEP_MS = 100;

/** What a server needs to check a run. */
export interface RunRecord {
  rulesVersion: number;
  seed: number;
  log: string;
}

export interface RunStart {
  /** A whole number from 0 to 2^32 - 1. It decides all circles of the run. */
  seed: number;
  bestScore: number;
}

/** All times are values of one clock, in ms. */
export interface RunDriver {
  start(run: RunStart, now: number): void;
  resize(field: Field): void;
  /** Moves the game to `now`. */
  advanceTo(now: number): void;
  press(x: number, y: number, now: number): void;
  pause(): void;
  resume(now: number): void;
  /** The run so far, or the last one. `null` with no run or a too long log. */
  record(): RunRecord | null;
}

/** The recorder and the replay must give the same numbers to the game. */
export function applyStep(game: Game, judge: RunJudge, ticks: number): void {
  const realMs = ticks / TICKS_PER_MS;
  const gameMs = Math.min(realMs, MAX_STEP_MS);
  judge.addStep(realMs, gameMs);
  game.update(gameMs);
}

export function createRunDriver(game: Game, judge: RunJudge): RunDriver {
  const { state } = game;
  let field: Field = toLogField({
    width: state.width,
    height: state.height,
    insets: { top: 0, right: 0, bottom: 0, left: 0 },
  });
  let run: { seed: number; log: LogWriter } | null = null;
  let lastTick = 0;
  /** Time in `ready` or `paused`. The game does not use it, so it is one step. */
  let waitTicks = 0;

  const isLive = (): boolean =>
    state.phase === 'ready' ||
    state.phase === 'playing' ||
    state.phase === 'paused';
  const takesPresses = (): boolean =>
    state.phase === 'ready' || state.phase === 'playing';

  /** The log for the next entry. */
  function openLog(): LogWriter | undefined {
    if (run && waitTicks > 0) {
      run.log.step(Math.min(waitTicks, LIMITS.stepTicks));
      waitTicks = 0;
    }
    return run?.log;
  }

  function advanceTo(now: number): void {
    const tick = Math.round(now * TICKS_PER_MS);
    // A frame time can be earlier than the press before it. The clock must
    // not go back, or the next step counts that time again.
    if (tick <= lastTick) return;
    const ticks = Math.min(tick - lastTick, LIMITS.stepTicks);
    lastTick = tick;
    if (state.phase === 'playing') {
      openLog()?.step(ticks);
      applyStep(game, judge, ticks);
    } else if (isLive()) {
      waitTicks += ticks;
    }
  }

  return {
    advanceTo,
    start({ seed, bestScore }, now) {
      run = { seed, log: createLogWriter() };
      waitTicks = 0;
      lastTick = Math.round(now * TICKS_PER_MS);
      run.log.resize(field);
      game.start({ seed, bestScore });
    },
    resize(newField) {
      field = toLogField(newField);
      if (isLive()) openLog()?.resize(field);
      game.resize(field.width, field.height, field.insets);
    },
    press(x, y, now) {
      if (!takesPresses()) return;
      advanceTo(now);
      // The time can run out in the step before the press.
      if (!takesPresses()) return;
      const [logX, logY] = [toLogPosition(x), toLogPosition(y)];
      openLog()?.press(logX, logY);
      game.pointerDown(logX, logY);
    },
    pause() {
      if (!takesPresses()) return;
      openLog()?.pause();
      game.pause();
    },
    resume(now) {
      if (state.phase !== 'paused') return;
      // The frames stop in a hidden tab, so count that time here.
      advanceTo(now);
      openLog()?.resume();
      game.resume();
    },
    record() {
      const log = openLog()?.text();
      if (!run || typeof log !== 'string') return null;
      return { rulesVersion: RULES_VERSION, seed: run.seed, log };
    },
  };
}
