import { createGame } from '../core/game';
import { mulberry32 } from '../core/rng';
import { STAGES } from '../core/stages';
import type { HitGrade, Insets, RunSummary } from '../core/types';
import { createPlayer, PROFILES, type ProfileName } from './player';

export interface Field {
  width: number;
  height: number;
  insets?: Insets;
}

export const FIELDS = {
  desktop: { width: 1280, height: 720 },
  phone: {
    width: 390,
    height: 760,
    insets: { top: 90, right: 0, bottom: 0, left: 0 },
  },
} satisfies Record<string, Field>;

export type FieldName = keyof typeof FIELDS;

const STEP_MS = 16;
/** Stops a run that never ends, so that bad numbers fail and do not hang. */
const MAX_RUN_MS = 45 * 60_000;
/** A limit under this is "late in a run". */
export const LATE_LIMIT_MS = 600;

export interface RunResult {
  summary: RunSummary;
  /** `stageTimesMs[i]` is when the run reached stage `i`. */
  stageTimesMs: number[];
  /** When the run reached x2. `null` for never. */
  doubleAtMs: number | null;
  bonusSeen: number;
  lateHits: number;
  latePerfects: number;
}

export function playRun(
  profile: ProfileName,
  field: FieldName,
  seed: number
): RunResult {
  const game = createGame({ random: mulberry32(seed) });
  const { state } = game;
  const { width, height, insets }: Field = FIELDS[field];
  const stageTimesMs = [0];
  let doubleAtMs: number | null = null;
  let bonusSeen = 0;
  let lateHits = 0;
  let latePerfects = 0;

  game.on(event => {
    if (event.type === 'circleSpawned' && event.circle.kind !== 'target') {
      bonusSeen += 1;
    }
    if (event.type === 'stageUp') stageTimesMs.push(state.elapsedMs);
    if (event.type === 'multiplierChanged' && event.to === 2) {
      doubleAtMs ??= state.elapsedMs;
    }
    if (
      event.type === 'circleHit' &&
      event.grade &&
      state.limitMs < LATE_LIMIT_MS
    ) {
      lateHits += 1;
      if (event.grade === 'perfect') latePerfects += 1;
    }
  });

  game.resize(width, height, insets);
  game.start({ bestScore: 0 });
  // The player has its own random stream, so that both can change alone.
  const player = createPlayer(game, PROFILES[profile], mulberry32(~seed));
  while (state.phase !== 'over' && state.elapsedMs < MAX_RUN_MS) {
    game.update(STEP_MS);
    player.step(STEP_MS);
  }
  return {
    summary: game.summary(),
    stageTimesMs,
    doubleAtMs,
    bonusSeen,
    lateHits,
    latePerfects,
  };
}

export interface Spread {
  p10: number;
  median: number;
  p90: number;
  p95: number;
}

export interface Report {
  profile: ProfileName;
  field: FieldName;
  score: Spread;
  seconds: Spread;
  /** Stage index, from 0. */
  stage: Spread;
  multiplier: Spread;
  fevers: Spread;
  bonusHits: Spread;
  bonusSeen: Spread;
  /** Part of all target hits, from 0 to 1. */
  grades: Record<HitGrade, number>;
  /** Part of the target hits with a short limit that were perfect. */
  latePerfectShare: number;
  misclickShare: number;
  /** Part of the runs with at least one fever. */
  feverShare: number;
  /** Part of the runs that reached each stage. */
  stageShares: number[];
  shieldsPerRun: number;
  timeCirclesPerRun: number;
  /** Median seconds to x2, in the runs that reached it. */
  secondsToDouble: number;
  /** Median seconds from stage `i` to `i + 1`, in the runs that did both. */
  stageGaps: number[];
}

export function quantile(values: readonly number[], q: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.round((sorted.length - 1) * q)] ?? NaN;
}

const sum = (values: readonly number[]): number =>
  values.reduce((total, value) => total + value, 0);

function spreadOf(values: readonly number[]): Spread {
  return {
    p10: quantile(values, 0.1),
    median: quantile(values, 0.5),
    p90: quantile(values, 0.9),
    p95: quantile(values, 0.95),
  };
}

export function simulate(
  profile: ProfileName,
  field: FieldName,
  runs: number
): Report {
  const results = Array.from({ length: runs }, (_, i) =>
    playRun(profile, field, 1000 + i)
  );
  const spread = (value: (summary: RunSummary) => number): Spread =>
    spreadOf(results.map(({ summary }) => value(summary)));
  const total = (value: (result: RunResult) => number): number =>
    sum(results.map(value));
  const share = (test: (result: RunResult) => boolean): number =>
    results.filter(test).length / runs;

  const hits = total(({ summary }) => summary.hits);
  const misclicks = total(({ summary }) => summary.misclicks);
  const stageGaps = STAGES.slice(1).map(({ index }) => {
    const gaps = results.flatMap(({ stageTimesMs }) => {
      const from = stageTimesMs[index - 1];
      const to = stageTimesMs[index];
      return from === undefined || to === undefined ? [] : [(to - from) / 1000];
    });
    return quantile(gaps, 0.5);
  });

  return {
    profile,
    field,
    score: spread(s => s.score),
    seconds: spread(s => s.durationMs / 1000),
    stage: spread(s => s.stageIndex),
    multiplier: spread(s => s.maxMultiplier),
    fevers: spread(s => s.fevers),
    bonusHits: spread(s => sum(Object.values(s.bonusHits))),
    bonusSeen: spreadOf(results.map(result => result.bonusSeen)),
    grades: {
      perfect: total(({ summary }) => summary.perfects) / hits,
      great: total(({ summary }) => summary.greats) / hits,
      good: total(({ summary }) => summary.goods) / hits,
    },
    latePerfectShare: total(r => r.latePerfects) / total(r => r.lateHits),
    misclickShare: misclicks / (hits + misclicks),
    feverShare: share(({ summary }) => summary.fevers > 0),
    stageShares: STAGES.map(({ index }) =>
      share(({ summary }) => summary.stageIndex >= index)
    ),
    shieldsPerRun: total(({ summary }) => summary.bonusHits.shield) / runs,
    timeCirclesPerRun: total(({ summary }) => summary.bonusHits.time) / runs,
    secondsToDouble:
      quantile(
        results.flatMap(({ doubleAtMs }) => doubleAtMs ?? []),
        0.5
      ) / 1000,
    stageGaps,
  };
}
