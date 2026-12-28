import { describe, expect, it } from 'vitest';
import { createGame } from '../core/game';
import { mulberry32 } from '../core/rng';
import type { Game } from '../core/types';
import { createPlayer, type Profile, PROFILES } from '../sim/player';
import { FIELDS } from '../sim/runner';
import { createRunJudge, type RunJudge } from './runJudge';

interface Run {
  game: Game;
  judge: RunJudge;
}

function startRun(seed: number, field: keyof typeof FIELDS = 'phone'): Run {
  const game = createGame({ random: mulberry32(seed) });
  const judge = createRunJudge();
  game.on(event => judge.handleEvent(event));
  const { width, height } = FIELDS[field];
  game.resize(width, height);
  game.start({ bestScore: 0 });
  return { game, judge };
}

/** Faster and more exact than the best people. */
const CHAMPION: Profile = {
  ...PROFILES.expert,
  reactionMs: 165,
  reactionSdMs: 16,
  reactionTailMs: 10,
  fittsB: 70,
  movementSd: 0.08,
  aimSd: 0.12,
};

/** A bot that presses `delay()` ms after each new target. */
function playBot(delay: () => number, aim: () => number): RunJudge {
  const { game, judge } = startRun(5);
  for (let i = 0; i < 60; i += 1) {
    game.update(delay());
    const target = game.state.circles.find(({ kind }) => kind === 'target');
    if (!target) break;
    const { x, y, radius } = target;
    game.pointerDown(x + aim() * radius, y + aim() * radius);
  }
  return judge;
}

describe('people', () => {
  it.each([...Object.entries(PROFILES), ['champion', CHAMPION] as const])(
    'never blocks a %s',
    (_, profile) => {
      const blocked: unknown[] = [];
      for (const field of ['phone', 'desktop'] as const) {
        for (let seed = 1; seed <= 300; seed += 1) {
          const { game, judge } = startRun(seed, field);
          const player = createPlayer(game, profile, mulberry32(~seed));
          while (game.state.phase !== 'over' && game.state.elapsedMs < 6e5) {
            game.update(16);
            player.step(16);
          }
          if (judge.suspicion) blocked.push([field, seed, judge.suspicion]);
        }
      }
      expect(blocked).toEqual([]);
    },
    // 600 long runs: the build server is slower than a computer.
    60_000
  );

  it('accepts a slow device and one long stop', () => {
    const { judge } = startRun(1);
    judge.addStep(60_000, 100);
    for (let i = 0; i < 2000; i += 1) judge.addStep(125, 100);
    expect(judge.suspicion).toBeNull();
  });
});

describe('programs', () => {
  const random = mulberry32(9);
  const loose = (): number => (random() - 0.5) * 0.6;

  it('finds hits that are too fast', () => {
    const bot = playBot(() => 60 + 60 * random(), loose);
    expect(bot.suspicion).toBe('speed');
  });

  it('finds hits that take no time at all', () => {
    expect(playBot(() => 0, loose).suspicion).toBe('speed');
  });

  it('finds hits at a fixed pace', () => {
    expect(playBot(() => 300, loose).suspicion).toBe('precision');
  });

  it('finds hits on the exact centre', () => {
    const bot = playBot(
      () => 200 + 200 * random(),
      () => 0
    );
    expect(bot.suspicion).toBe('precision');
  });

  it('finds a slow clock', () => {
    const { judge } = startRun(1);
    for (let i = 0; i < 30; i += 1) judge.addStep(1000, 100);
    expect(judge.suspicion).toBe('clock');
  });

  it('finds a score that does not come from hits', () => {
    const { game, judge } = startRun(1);
    Object.assign(game.state, { score: 5000 });
    const [target] = game.state.circles;
    if (target) game.pointerDown(target.x, target.y);
    expect(judge.suspicion).toBe('score');
  });

  it('finds a browser that a program controls', () => {
    const judge = createRunJudge({ automated: true });
    expect(judge.suspicion).toBe('automation');
    judge.handleEvent({ type: 'runStarted', bestScore: 0 });
    expect(judge.suspicion).toBe('automation');
  });

  it('starts each run without a suspicion', () => {
    const judge = playBot(() => 300, loose);
    judge.handleEvent({ type: 'runStarted', bestScore: 0 });
    expect(judge.suspicion).toBeNull();
  });
});
