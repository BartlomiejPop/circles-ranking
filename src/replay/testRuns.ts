/** Whole runs of simulated players through the run driver, for the tests. */
import { createGame } from '../core/game';
import { mulberry32 } from '../core/rng';
import type { Game, RunSummary } from '../core/types';
import { createRunJudge, type Suspicion } from '../fairplay/runJudge';
import { createPlayer, type Profile } from '../sim/player';
import { FIELDS } from '../sim/runner';
import type { Field } from './log';
import { createRunDriver, type RunRecord } from './runDriver';

export interface TestRun {
  seed: number;
  profile: Profile;
  field: keyof typeof FIELDS;
  framesPerSecond: number;
  /** Adds pauses, resizes and slow frames. */
  disturbed?: boolean;
  maxMs?: number;
}

export interface PlayedRun {
  record: RunRecord | null;
  summary: RunSummary;
  suspicion: Suspicion | null;
  ended: boolean;
  frames: number;
  realMs: number;
}

const NO_INSETS = { top: 0, right: 0, bottom: 0, left: 0 };

function fieldFor(name: keyof typeof FIELDS): Field {
  const field: { width: number; height: number; insets?: Field['insets'] } =
    FIELDS[name];
  return { ...field, insets: field.insets ?? NO_INSETS };
}

export function playTestRun(run: TestRun): PlayedRun {
  const { seed, framesPerSecond, disturbed = false, maxMs = Infinity } = run;
  const random = mulberry32(seed ^ 0x5bd1e995);
  const game = createGame();
  const judge = createRunJudge();
  game.on(event => judge.handleEvent(event));
  const driver = createRunDriver(game, judge);

  const startedAt = 5000 * random();
  let now = startedAt;
  let frames = 0;
  const field = fieldFor(run.field);
  driver.resize(field);
  driver.start({ seed, bestScore: 0 }, now);
  // The player presses at a time of its own, between two frames.
  const throughDriver: Game = {
    ...game,
    pointerDown: (x, y) => driver.press(x, y, now + random() * 8),
  };
  const player = createPlayer(throughDriver, run.profile, mulberry32(~seed));

  while (game.state.phase !== 'over' && game.state.elapsedMs < maxMs) {
    frames += 1;
    let frameMs = 1000 / framesPerSecond;
    if (disturbed && random() < 0.002) frameMs += 300 * random();
    now += frameMs;
    driver.advanceTo(now);
    player.step(frameMs);
    if (disturbed && random() < 0.001) {
      driver.pause();
      now += 20_000 * random();
      if (random() < 0.5) driver.advanceTo(now);
      driver.resume(now);
    }
    if (disturbed && random() < 0.001) {
      driver.resize({
        width: field.width * (0.7 + 0.6 * random()),
        height: field.height * (0.7 + 0.6 * random()),
        insets: { ...field.insets, top: 100 * random() },
      });
    }
  }
  return {
    record: driver.record(),
    summary: game.summary(),
    suspicion: judge.suspicion,
    ended: game.state.phase === 'over',
    frames,
    realMs: now - startedAt,
  };
}
