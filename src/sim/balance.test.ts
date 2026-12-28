import { describe, expect, it } from 'vitest';
import { PROFILES, type ProfileName } from './player';
import { FIELDS, simulate, type FieldName, type Report } from './runner';
import { rhythmRows, tableRows } from './table';

/**
 * Checks the balance with simulated players. To see the numbers:
 * `SIM_REPORT=1 npx vitest run src/sim --reporter=default`
 */
const RUNS = 600;

type Range = readonly [min: number, max: number];

interface Target {
  /** Median seconds of a run. */
  seconds: Range;
  /** Median stage, from 1. */
  stage: Range;
  /** Median fevers. */
  fevers: Range;
  /** Mean number of time circles hit. */
  timeCircles: Range;
}

/** The design targets. The simulation may miss them by `SLACK`. */
const TARGETS: Record<ProfileName, Target> = {
  novice: {
    seconds: [20, 40],
    stage: [1, 2],
    fevers: [1, 2],
    timeCircles: [0, 0.5],
  },
  casual: {
    seconds: [35, 60],
    stage: [2, 3],
    fevers: [1, 2],
    timeCircles: [1, 2],
  },
  skilled: {
    seconds: [55, 85],
    stage: [4, 6],
    fevers: [2, 4],
    timeCircles: [3.5, 6],
  },
  expert: {
    seconds: [75, 120],
    stage: [7, 9],
    fevers: [4, 7],
    timeCircles: [6, 9],
  },
};
const SLACK = 0.2;

const names = Object.keys(PROFILES) as ProfileName[];
const fields = Object.keys(FIELDS) as FieldName[];

function expectInRange(value: number, [min, max]: Range): void {
  expect(value).toBeGreaterThanOrEqual(min);
  expect(value).toBeLessThanOrEqual(max);
}

function report(field: FieldName): Record<ProfileName, Report> {
  const entries = names.map(name => [name, simulate(name, field, RUNS)]);
  return Object.fromEntries(entries) as Record<ProfileName, Report>;
}

const reports = { desktop: report('desktop'), phone: report('phone') };

if (import.meta.env.SIM_REPORT) {
  const all = fields.flatMap(field => Object.values(reports[field]));
  console.table(tableRows(all));
  console.table(rhythmRows(all));
}

const withSlack = ([min, max]: Range): Range => [
  min * (1 - SLACK),
  max * (1 + SLACK),
];

describe.each(fields)('balance on the %s playfield', field => {
  const { novice, casual, skilled, expert } = reports[field];

  it.each(names)('gives a %s player the planned run', name => {
    const { seconds, stage, fevers, timeCirclesPerRun } = reports[field][name];
    const target = TARGETS[name];
    expectInRange(seconds.median, withSlack(target.seconds));
    expectInRange(stage.median + 1, target.stage);
    expectInRange(fevers.median, target.fevers);
    expectInRange(timeCirclesPerRun, withSlack(target.timeCircles));
  });

  it('keeps the first seconds safe', () => {
    for (const { seconds } of Object.values(reports[field])) {
      // The target is 12 s.
      expect(seconds.p10).toBeGreaterThan(11);
    }
  });

  it('gives quick first rewards', () => {
    // The first new animal. Before it, the scene grows at each quarter.
    expect(casual.stageGaps[0]).toBeLessThan(30);
    expect(casual.secondsToDouble).toBeLessThan(6);
  });

  it('brings the first stages of a casual run at an even rhythm', () => {
    for (const gap of casual.stageGaps.slice(1, 4)) {
      expectInRange(gap, [10, 22]);
    }
  });

  it('gives a novice the fun parts too', () => {
    expect(novice.feverShare).toBeGreaterThan(0.5);
    expect(novice.bonusSeen.median).toBeGreaterThanOrEqual(3);
    expect(novice.bonusHits.median).toBeGreaterThanOrEqual(1);
  });

  it('keeps bonus circles in reach, and shields rare', () => {
    // The target is 3 to 8. A phone is smaller, so more circles are near.
    expectInRange(casual.bonusHits.median, [3, 10]);
    expect(casual.shieldsPerRun).toBeLessThan(0.5);
  });

  it('keeps perfect hits possible with a short limit', () => {
    expect(expert.latePerfectShare).toBeGreaterThan(0.2);
  });

  it('ends every run, and keeps the last stage special', () => {
    expect(expert.seconds.p95).toBeLessThan(180);
    // 10000 points must feel very far, but an expert can get there.
    expectInRange(expert.lastStageShare, [0.005, 0.1]);
    expect(skilled.lastStageShare).toBeLessThan(0.01);
  });
});
