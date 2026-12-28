/**
 * The achievements as data, in display order: easy to hard. Most of them are
 * for good players: a high score, a long streak or a late level. The ids are in
 * the saves of the players, so a harder goal gets a new id. With the old id,
 * players would own it without reaching it.
 */
import { getStage } from '../core/stages';
import type { LifetimeStats } from './types';

/** What a goal can measure. */
export interface Standing {
  /** With the run in progress, when there is one. */
  lifetime: LifetimeStats;
  /** With the run in progress, when there is one. */
  bestScore: number;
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

export const ACHIEVEMENTS: readonly AchievementDef[] = [
  achievement('score-50', 'First Steps', '★', 10, score(200)),
  achievement(
    'first-fever',
    'Feeling the Heat',
    '▲',
    15,
    goal('Start a fever.', 1, s => s.lifetime.fevers)
  ),
  achievement('streak-25', 'On a Roll', '●', 20, streak(25)),
  achievement('score-400', 'Good Start', '★', 30, score(1500)),
  achievement('streak-60', 'Steady Hand', '●', 40, streak(60)),
  achievement('streak-100', 'Hundred Club', '●', 80, streak(100)),
  achievement('stage-6', 'Fox Trail', '▲', 100, reachStage(3)),
  achievement('score-10000', 'Five Figures', '★', 150, score(10000)),
  achievement('streak-200', 'Locked In', '●', 200, streak(200)),
  achievement('stage-9', 'Eye of the Tiger', '▲', 250, reachStage(6)),
  achievement('stage-17500', 'Northern Lights', '▲', 350, reachStage(8)),
  achievement('streak-300', 'Unbroken', '●', 400, streak(300)),
  achievement('score-20000', 'High Flyer', '★', 450, score(20000)),
  achievement('stage-12', 'Dragon Rider', '♛', 600, reachStage(11)),
  achievement('streak-400', 'Iron Focus', '●', 700, streak(400)),
  achievement('score-30000', 'Elite', '★', 800, score(30000)),
  achievement('stage-35000', 'Ice Age', '♛', 900, reachStage(13)),
  achievement('streak-500', 'Machine', '●', 1000, streak(500)),
  achievement('score-40000', 'Master Class', '★', 1100, score(40000)),
  achievement('stage-50000', 'Bear Friend', '♛', 1300, reachStage(16)),
  achievement('score-60000', 'Legendary', '★', 1600, score(60000)),
  achievement('streak-750', 'Unstoppable', '●', 2000, streak(750)),
  achievement('stage-75000', 'Release the Kraken', '♛', 2200, reachStage(18)),
  achievement('stage-100000', 'Reborn', '♛', 3000, reachStage(19)),
  achievement('streak-1000', 'One Thousand', '●', 3000, streak(1000)),
];

export const ACHIEVEMENTS_BY_ID: ReadonlyMap<string, AchievementDef> = new Map(
  ACHIEVEMENTS.map(def => [def.id, def])
);
