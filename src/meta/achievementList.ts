/**
 * The achievements as data, in display order: easy to hard. The ids are in the
 * saves of the players, so they stay the same when a target changes.
 */
import { getStage } from '../core/stages';
import type { RunSummary } from '../core/types';
import type { LifetimeStats } from './types';

/** What a goal can measure. */
export interface Standing {
  /** With the run in progress, when there is one. */
  lifetime: LifetimeStats;
  /** With the run in progress, when there is one. */
  bestScore: number;
  run: RunSummary | undefined;
}

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
  glyph: string;
  xp: number;
  target: number;
  /** How far the player is. It can be above `target`. */
  measure: (standing: Standing) => number;
}

type Goal = Pick<AchievementDef, 'description' | 'target' | 'measure'>;

const achievement = (
  id: string,
  title: string,
  glyph: string,
  xp: number,
  goal: Goal
): AchievementDef => ({ id, title, glyph, xp, ...goal });

/** A goal that only one run can reach, because the save keeps no best for it. */
const inOneRun = (
  description: string,
  target: number,
  value: (run: RunSummary) => number
): Goal => ({
  description,
  target,
  measure: ({ run }) => (run ? value(run) : 0),
});

const goal = (
  description: string,
  target: number,
  measure: Goal['measure']
): Goal => ({ description, target, measure });

const score = (points: number): Goal =>
  goal(`Score ${points} points in one run.`, points, s => s.bestScore);

const streak = (circles: number): Goal =>
  goal(
    `Hit ${circles} circles in a row without a misclick.`,
    circles,
    s => s.lifetime.bestStreak
  );

/** `stage` is the number that the player sees: the index plus 1. */
const reachStage = (stage: number): Goal =>
  goal(
    `Reach level ${stage} (${getStage(stage - 1).name}) in one run.`,
    stage,
    s => s.lifetime.bestStageIndex + 1
  );

const perfectChain = (hits: number): Goal =>
  inOneRun(
    `Get ${hits} perfect hits in a row.`,
    hits,
    run => run.bestPerfectChain
  );

const surviveSeconds = (seconds: number): Goal =>
  inOneRun(`Keep one run going for ${seconds} seconds.`, seconds, run =>
    Math.floor(run.durationMs / 1000)
  );

const hitUnderLimit = (ms: number): Goal =>
  inOneRun(`Hit a circle when the time limit is under ${ms} ms.`, 1, run =>
    // `lowestLimitMs` has no meaning before the first hit.
    run.hits > 0 && run.lowestLimitMs < ms ? 1 : 0
  );

const playRuns = (runs: number): Goal =>
  goal(`Play ${runs} runs.`, runs, s => s.lifetime.runs);

export const ACHIEVEMENTS: readonly AchievementDef[] = [
  achievement('score-50', 'First Steps', '★', 10, score(200)),
  achievement(
    'first-gold',
    'Golden Touch',
    '◆',
    10,
    goal('Hit a gold circle.', 1, s => s.lifetime.bonusHits.gold)
  ),
  achievement(
    'first-fever',
    'Feeling the Heat',
    '▲',
    15,
    goal('Start a fever.', 1, s => s.lifetime.fevers)
  ),
  achievement('streak-25', 'On a Roll', '●', 20, streak(25)),
  achievement(
    'first-freeze',
    'Cold Snap',
    '✱',
    20,
    goal('Hit a freeze circle.', 1, s => s.lifetime.bonusHits.freeze)
  ),
  achievement('score-150', 'Warming Up', '★', 25, score(600)),
  achievement('perfect-chain-5', 'Clean Five', '♦', 25, perfectChain(5)),
  achievement(
    'shield-save',
    'Close Call',
    '✚',
    30,
    goal(
      'Let a shield save you when the time runs out.',
      1,
      s => s.lifetime.shieldsUsed
    )
  ),
  achievement('runs-10', 'Regular', '∞', 30, playRuns(10)),
  achievement(
    'time-circles-5',
    'Time Keeper',
    '✚',
    40,
    inOneRun('Hit 5 time circles in one run.', 5, run => run.bonusHits.time)
  ),
  achievement('run-60s', 'One Full Minute', '■', 50, surviveSeconds(60)),
  achievement(
    'clutch-5',
    'Last Second',
    '↯',
    50,
    inOneRun(
      'Get 5 clutch hits (almost no time left) in one run.',
      5,
      run => run.clutches
    )
  ),
  achievement('stage-6', 'Fox Trail', '▲', 50, reachStage(3)),
  achievement('streak-60', 'Unstoppable', '●', 60, streak(60)),
  achievement('score-400', 'Big Score', '★', 60, score(1500)),
  achievement(
    'gold-25',
    'Treasure Chest',
    '◆',
    60,
    goal('Hit 25 gold circles in total.', 25, s => s.lifetime.bonusHits.gold)
  ),
  achievement(
    'multiplier-5',
    'Top Gear',
    '✦',
    70,
    goal('Reach the x5 multiplier.', 5, s => s.lifetime.bestMultiplier)
  ),
  achievement('limit-500', 'Quick Draw', '↯', 70, hitUnderLimit(500)),
  achievement(
    'fever-3',
    'On Fire',
    '▲',
    80,
    inOneRun('Start 3 fevers in one run.', 3, run => run.fevers)
  ),
  achievement(
    'perfect-30',
    'Sharpshooter',
    '✦',
    90,
    inOneRun('Get 30 perfect hits in one run.', 30, run => run.perfects)
  ),
  achievement(
    'clean-40',
    'Flawless',
    '♦',
    90,
    inOneRun('Hit 40 targets in one run with no misclick.', 40, run =>
      run.misclicks === 0 ? run.hits : 0
    )
  ),
  achievement(
    'total-5000',
    'Point Collector',
    '∞',
    100,
    goal('Score 20000 points in total.', 20000, s => s.lifetime.totalScore)
  ),
  achievement('perfect-chain-10', 'Perfect Ten', '♦', 100, perfectChain(10)),
  achievement('streak-100', 'Hundred Club', '●', 120, streak(100)),
  achievement('stage-9', 'Eye of the Tiger', '▲', 130, reachStage(6)),
  achievement('run-90s', 'Marathon', '■', 130, surviveSeconds(90)),
  achievement('limit-400', 'Lightning Reflexes', '↯', 150, hitUnderLimit(400)),
  achievement('runs-50', 'Dedicated', '∞', 150, playRuns(50)),
  achievement('stage-12', 'Dragon Rider', '♛', 250, reachStage(11)),
  achievement('stage-50000', 'Bear Friend', '♛', 250, reachStage(16)),
  achievement('stage-100000', 'Reborn', '♛', 250, reachStage(19)),
];

export const ACHIEVEMENTS_BY_ID: ReadonlyMap<string, AchievementDef> = new Map(
  ACHIEVEMENTS.map(def => [def.id, def])
);
