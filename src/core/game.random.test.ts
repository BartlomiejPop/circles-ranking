import { expect, it } from 'vitest';
import { CONFIG } from './config';
import { createGame } from './game';
import { mulberry32 } from './rng';
import type { Game, GameEvent, Insets } from './types';

const SEEDS = 200;
const CALLS = 400;

/** Gives the first broken rule, or `null`. One `expect` per call is slow. */
function brokenRule(game: Game, insets: Insets): string | null {
  const { state } = game;
  const { timer, scoring } = CONFIG;
  const numbers = [
    ...Object.values(state),
    ...Object.values(state.fever),
    ...Object.values(game.summary()),
    ...state.circles.flatMap(circle => Object.values(circle)),
  ].filter(value => typeof value === 'number');
  if (!numbers.every(Number.isFinite)) return 'a number is not finite';

  if (state.timeLeftMs < 0) return 'timeLeftMs is under 0';
  if (state.timeLeftMs > state.limitMs) return 'timeLeftMs is over the limit';
  if (state.limitMs < timer.minLimitMs) return 'limitMs is under the minimum';
  if (state.limitMs > timer.maxLimitMs) return 'limitMs is over the maximum';
  const topMultiplier = scoring.multiplierThresholds.length;
  if (state.multiplier < 1 || state.multiplier > topMultiplier) {
    return 'the multiplier is outside 1 to 5';
  }
  if (state.fever.charge < 0 || state.fever.charge > 1) {
    return 'the fever charge is outside 0 to 1';
  }
  if (state.freezeMs < 0) return 'freezeMs is under 0';

  const targets = state.circles.filter(({ kind }) => kind === 'target').length;
  const live = ['ready', 'playing', 'paused'].includes(state.phase);
  if (targets !== (live ? 1 : 0)) return `${targets} targets in ${state.phase}`;
  if (state.circles.length - targets > CONFIG.bonus.maxAlive) {
    return 'too many bonus circles';
  }
  const inside = state.circles.every(
    ({ x, y, radius }) =>
      x - radius >= insets.left &&
      x + radius <= state.width - insets.right &&
      y - radius >= insets.top &&
      y + radius <= state.height - insets.bottom
  );
  return inside ? null : 'a circle is outside the play area';
}

it(`keeps its rules in ${SEEDS} random runs`, () => {
  const seen = new Set<GameEvent['type']>();

  for (let seed = 1; seed <= SEEDS; seed += 1) {
    const random = mulberry32(seed);
    const between = (min: number, max: number) => min + random() * (max - min);
    const game = createGame({ random: mulberry32(seed + 10_000) });
    game.on(event => seen.add(event.type));

    let insets: Insets = { top: 0, right: 0, bottom: 0, left: 0 };
    const resize = () => {
      insets = {
        top: between(0, 90),
        right: between(0, 20),
        bottom: between(0, 40),
        left: between(0, 20),
      };
      game.resize(between(320, 2000), between(480, 1400), insets);
    };
    /** Presses a random circle, a little off its centre. */
    const pressCircle = () => {
      const { circles } = game.state;
      const circle = circles[Math.floor(random() * circles.length)];
      if (!circle) return;
      const { x, y, radius } = circle;
      game.pointerDown(
        x + between(-0.6, 0.6) * radius,
        y + between(-0.6, 0.6) * radius
      );
    };

    // Good players reach the high stages, bad players make many misclicks.
    const skill = random();
    resize();
    game.start({ bestScore: Math.floor(between(0, 60)) });
    for (let call = 0; call < CALLS; call += 1) {
      const roll = random();
      if (roll < 0.5) pressCircle();
      else if (roll < 0.97) game.update(between(1, 900 - 700 * skill));
      else if (roll < 0.98) game.pointerDown(between(0, 2000), between(0, 900));
      else if (roll < 0.985) resize();
      else if (roll < 0.99) game.pause();
      else if (roll < 0.991) game.abort();

      const problem = brokenRule(game, insets);
      if (problem) {
        expect.fail(`Seed ${seed}, call ${call}: ${problem}`);
      }
      if (game.state.phase === 'paused') game.resume();
      if (game.state.phase === 'idle' || game.state.phase === 'over') {
        game.start({ bestScore: game.state.score });
      }
    }
  }

  // The bot must reach all parts of the game, or the test proves little.
  const allTypes: GameEvent['type'][] = [
    'runStarted',
    'clockStarted',
    'circleSpawned',
    'circleHit',
    'circleExpired',
    'misclick',
    'multiplierChanged',
    'stageUp',
    'milestone',
    'newBest',
    'timeBonus',
    'feverStarted',
    'feverEnded',
    'freezeStarted',
    'freezeEnded',
    'shieldGained',
    'shieldBroken',
    'paused',
    'resumed',
    'runAborted',
    'gameOver',
  ];
  expect(allTypes.filter(type => !seen.has(type))).toEqual([]);
});
