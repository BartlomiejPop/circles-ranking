/** Helpers for the tests of the core. The game does not import this file. */
import { CONFIG, type GameConfig } from './config';
import { createGame } from './game';
import { mulberry32 } from './rng';
import type {
  BonusKind,
  CircleKind,
  CircleState,
  Game,
  GameEvent,
  GameEventType,
} from './types';

/**
 * A copy of the real config without random bonus circles, and with small
 * points, so that the tests do not change with the balance.
 */
export function quietConfig(change?: (config: GameConfig) => void): GameConfig {
  const config = structuredClone(CONFIG);
  config.bonus.chancePerHit = 0;
  config.bonus.pityHits = Infinity;
  config.bonus.lowLimit.extraChance = 0;
  config.bonus.lowLimit.pityHits = Infinity;
  config.scoring.targetBase = { perfect: 2, great: 1, good: 1 };
  config.scoring.clutchBonus = 1;
  config.scoring.goldBase = 5;
  change?.(config);
  return config;
}

/** A bonus circle of this kind appears after each target hit. */
export function alwaysBonus(
  kind: BonusKind,
  change?: (config: GameConfig) => void
): GameConfig {
  return quietConfig(config => {
    config.bonus.chancePerHit = 1;
    for (const [name, values] of Object.entries(config.bonus.kinds)) {
      values.weight = name === kind ? 1 : 0;
      values.minStage = 0;
    }
    change?.(config);
  });
}

export interface TestRun {
  game: Game;
  config: GameConfig;
  events: GameEvent[];
}

export function createRun(config = quietConfig(), seed = 1): TestRun {
  const game = createGame({ config, random: mulberry32(seed) });
  const events: GameEvent[] = [];
  game.on(event => events.push(event));
  return { game, config, events };
}

/** A run in the phase `ready`. */
export function startRun(
  config = quietConfig(),
  { bestScore = 0, seed = 1 } = {}
): TestRun {
  const run = createRun(config, seed);
  run.game.start({ bestScore });
  return run;
}

/** A run in the phase `playing`, after the first hit, with an empty event list. */
export function playRun(
  config = quietConfig(),
  options: { bestScore?: number; seed?: number } = {}
): TestRun {
  const run = startRun(config, options);
  hit(run.game);
  run.events.length = 0;
  return run;
}

export function circleOf(game: Game, kind: CircleKind = 'target'): CircleState {
  const circle = game.state.circles.find(c => c.kind === kind);
  if (!circle) throw new Error(`There is no ${kind} circle`);
  return circle;
}

export function hit(game: Game, kind: CircleKind = 'target'): void {
  const { x, y } = circleOf(game, kind);
  game.pointerDown(x, y);
}

/** A press far outside the playfield. */
export function miss(game: Game): void {
  game.pointerDown(-5000, -5000);
}

export const typesOf = (events: readonly GameEvent[]): GameEventType[] =>
  events.map(event => event.type);

export function eventsOf<T extends GameEventType>(
  events: readonly GameEvent[],
  type: T
): Extract<GameEvent, { type: T }>[] {
  return events.filter(
    (event): event is Extract<GameEvent, { type: T }> => event.type === type
  );
}

export function eventOf<T extends GameEventType>(
  events: readonly GameEvent[],
  type: T
): Extract<GameEvent, { type: T }> {
  const event = eventsOf(events, type)[0];
  if (!event) throw new Error(`There is no ${type} event`);
  return event;
}
