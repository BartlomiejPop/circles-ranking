import type { Report, Spread } from './runner';

const range = ({ p10, median, p90 }: Spread, digits = 0): string =>
  `${median.toFixed(digits)} (${p10.toFixed(digits)}-${p90.toFixed(digits)})`;

const percent = (share: number): string =>
  Number.isNaN(share) ? '-' : `${(share * 100).toFixed(1)}%`;

/** Rows for `console.table`. A spread shows as `median (p10-p90)`. */
export function tableRows(
  reports: readonly Report[]
): Record<string, Record<string, string>> {
  return Object.fromEntries(
    reports.map(report => [
      `${report.profile} ${report.field}`,
      {
        score: range(report.score),
        seconds: range(report.seconds),
        // From 1, as the player counts them.
        stage: range({
          ...report.stage,
          p10: report.stage.p10 + 1,
          median: report.stage.median + 1,
          p90: report.stage.p90 + 1,
        }),
        'top x': range(report.multiplier),
        fevers: range(report.fevers),
        bonus: range(report.bonusHits),
        'bonus seen': range(report.bonusSeen),
        'perfect/great/good': [
          report.grades.perfect,
          report.grades.great,
          report.grades.good,
        ]
          .map(percent)
          .join(' '),
      },
    ])
  );
}

/** The numbers that explain the rhythm of a run. */
export function rhythmRows(
  reports: readonly Report[]
): Record<string, Record<string, string>> {
  return Object.fromEntries(
    reports.map(report => [
      `${report.profile} ${report.field}`,
      {
        'fever runs': percent(report.feverShare),
        'levels 11 to 19': report.stageShares.slice(10).map(percent).join(' '),
        'late perfect': percent(report.latePerfectShare),
        misclicks: percent(report.misclickShare),
        'time circles': report.timeCirclesPerRun.toFixed(2),
        shields: report.shieldsPerRun.toFixed(2),
        'p95 s': report.seconds.p95.toFixed(0),
        'x2 at s': report.secondsToDouble.toFixed(1),
        'seconds in each stage': report.stageGaps
          .map(gap => (Number.isNaN(gap) ? '-' : gap.toFixed(1)))
          .join(' '),
      },
    ])
  );
}
