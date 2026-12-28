import { getStage, LAST_STAGE_INDEX } from '../core/stages';
import { plural } from './format';
import type { GameOverData } from './types';

const GENERAL = [
  'Each run makes you faster. Go again.',
  'Good run. The next one can be better.',
  'You have the rhythm now. Try once more.',
] as const;

/** One line for the game over screen. The first rule that fits wins. */
export function encouragement(data: GameOverData): string {
  const { summary, isNewBest, previousBest, bestScore, stage } = data;
  const { score, hits, perfects, maxStreak, accuracy } = summary;

  if (isNewBest) {
    return previousBest > 0
      ? `You beat your old best by ${plural(score - previousBest, 'point')}. Great work!`
      : 'A strong first score. Now try to beat it.';
  }
  if (hits < 5) return 'A short run is a good warm-up. Go again.';
  if (score >= bestScore * 0.9) return 'So close! One more run can do it.';
  if (stage.index < LAST_STAGE_INDEX) {
    const next = getStage(stage.index + 1);
    const missing = next.minScore - score;
    // Later stages are longer, so "near" is a part of the stage.
    if (missing > 0 && missing <= (next.minScore - stage.minScore) * 0.15) {
      return `The ${next.name} stage was very near. You can reach it.`;
    }
  }
  if (accuracy < 0.8) return 'Aim first, then press. Clean hits build streaks.';
  if (perfects / hits >= 0.5) return 'Very fast hands! Keep that speed.';
  if (maxStreak >= 40) {
    return `A streak of ${maxStreak} is excellent. Do it again.`;
  }
  return GENERAL[hits % GENERAL.length] ?? GENERAL[0];
}
