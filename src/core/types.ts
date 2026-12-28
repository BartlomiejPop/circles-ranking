/**
 * The contract between the game core and the other modules.
 * The core has no DOM, canvas or audio code: it only keeps the rules.
 */
import type { StageDef } from './stages';

export type GamePhase =
  /** No run. The menu shows. */
  | 'idle'
  /** A run with the clock stopped. The clock starts with the next target hit. */
  | 'ready'
  | 'playing'
  | 'paused'
  /** The run ended. The state keeps its last values. */
  | 'over';

/** `target` is the circle that the player must hit. The others are bonus circles. */
export type CircleKind = 'target' | 'time' | 'gold' | 'freeze' | 'shield';
export type BonusKind = Exclude<CircleKind, 'target'>;

/** How fast the player hit a target, as a part of the time limit. */
export type HitGrade = 'perfect' | 'great' | 'good';

export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface CircleState {
  readonly id: number;
  readonly kind: CircleKind;
  /** Centre, in CSS pixels from the top-left corner of the playfield. */
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  /** Time since the circle appeared, in ms. */
  readonly ageMs: number;
  /** Bonus circles only: the circle goes when `ageMs` reaches it. `null` for the target. */
  readonly lifeMs: number | null;
}

export interface FeverState {
  /** 0 to 1. The fever starts at 1. It stays 1 while the fever is active. */
  readonly charge: number;
  readonly active: boolean;
  /** Time left of the active fever, in ms. 0 when not active. */
  readonly remainingMs: number;
}

/**
 * The live state of the game. The core keeps ONE object and changes it in
 * place, so do not keep a reference to its parts between frames.
 */
export interface GameState {
  readonly phase: GamePhase;
  /** Playfield size, in CSS pixels. */
  readonly width: number;
  readonly height: number;
  /** Time played in this run, in ms. It runs only in the phase `playing`. */
  readonly elapsedMs: number;
  readonly score: number;
  /** Targets hit in this run. */
  readonly hits: number;
  /** Circles hit in a row without a click that hit nothing. */
  readonly streak: number;
  /** 1 to 5. It comes from `streak`. */
  readonly multiplier: number;
  /** 0 to 1: progress of `streak` to the next multiplier. 1 at the top multiplier. */
  readonly multiplierProgress: number;
  /** The time limit for one target now, in ms. */
  readonly limitMs: number;
  /** Time left to hit the target, in ms. A hit sets it back to `limitMs`. */
  readonly timeLeftMs: number;
  readonly stageIndex: number;
  /** 0 to 1: progress of `score` to the next stage. 1 on the last stage. */
  readonly stageProgress: number;
  readonly fever: FeverState;
  /** Time left of the freeze, in ms. 0 when there is none. */
  readonly freezeMs: number;
  readonly shields: number;
  /** The best score before this run. */
  readonly bestScore: number;
  /** True after `score` passed a `bestScore` above 0 in this run. */
  readonly beatBest: boolean;
  /** All live circles. In `ready` and `playing` there is always one target. */
  readonly circles: readonly CircleState[];
}

/** The numbers of one run. `Game.summary()` gives them at any time. */
export interface RunSummary {
  score: number;
  /** Targets hit. */
  hits: number;
  durationMs: number;
  maxStreak: number;
  maxMultiplier: number;
  /** The highest stage that the run reached (index into `STAGES`). */
  stageIndex: number;
  perfects: number;
  greats: number;
  goods: number;
  /** Hits with almost no time left. */
  clutches: number;
  /** The longest row of perfect hits. */
  bestPerfectChain: number;
  misclicks: number;
  bonusHits: Record<BonusKind, number>;
  fevers: number;
  shieldsUsed: number;
  /** Mean time from the appearance of a target to its hit. 0 with no hits. */
  avgReactionMs: number;
  /** 0 with no hits. */
  fastestReactionMs: number;
  /** The lowest time limit that the player still hit a target with. */
  lowestLimitMs: number;
  /** 0 to 1: circles hit / (circles hit + misclicks). 1 with no clicks. */
  accuracy: number;
}

export type GameEvent =
  /** A run begins. The phase is `ready` and the first target is there. */
  | { type: 'runStarted'; bestScore: number }
  /** The phase went from `ready` to `playing`. */
  | { type: 'clockStarted' }
  | { type: 'circleSpawned'; circle: CircleState }
  | {
      type: 'circleHit';
      circle: CircleState;
      /** Where the pointer was. */
      x: number;
      y: number;
      /** `null` for a bonus circle. */
      grade: HitGrade | null;
      /** A target hit with almost no time left. */
      clutch: boolean;
      /** Points that this hit gave, with all multipliers. */
      points: number;
      reactionMs: number;
      /** The values after the hit. */
      streak: number;
      multiplier: number;
      perfectChain: number;
      score: number;
      /** The fever was active for this hit. */
      fever: boolean;
    }
  /** A bonus circle went away, because nobody hit it. */
  | { type: 'circleExpired'; circle: CircleState }
  /** A click in the phase `playing` that hit nothing. */
  | { type: 'misclick'; x: number; y: number; lostStreak: number }
  | { type: 'multiplierChanged'; from: number; to: number }
  | { type: 'stageUp'; stageIndex: number; stage: StageDef }
  /** The score passed a round number, for example 50, 100, 150. */
  | { type: 'milestone'; score: number }
  /** Once in a run: the score passed the best score from before the run. */
  | { type: 'newBest'; score: number; previousBest: number }
  /** The time limit grew. */
  | {
      type: 'timeBonus';
      amountMs: number;
      limitMs: number;
      source: 'circle' | 'stage';
    }
  | { type: 'feverStarted'; durationMs: number }
  | { type: 'feverEnded' }
  | { type: 'freezeStarted'; durationMs: number }
  | { type: 'freezeEnded' }
  | { type: 'shieldGained'; shields: number }
  /** The time ran out, and a shield saved the run. */
  | { type: 'shieldBroken'; shields: number; circle: CircleState }
  | { type: 'paused' }
  /** The phase is `ready` again, with a new target. */
  | { type: 'resumed' }
  /** The player left the run. The phase is `idle`. */
  | { type: 'runAborted' }
  /** The time ran out. `circle` is the target that the player did not hit. */
  | { type: 'gameOver'; summary: RunSummary; circle: CircleState };

export type GameEventType = GameEvent['type'];
export type GameListener = (event: GameEvent) => void;

export interface StartOptions {
  /** The best score before this run. 0 for none. */
  bestScore: number;
  /**
   * Decides all circles of the run: a whole number from 0 to 2^32 - 1. With no
   * seed, the run goes on with the random numbers of `createGame`.
   */
  seed?: number;
}

export interface Game {
  readonly state: GameState;
  /** Adds a listener for all events. Returns the function that removes it. */
  on(listener: GameListener): () => void;
  /**
   * Sets the playfield size, in CSS pixels. `insets` is the border that the
   * HUD covers: circles appear only inside it.
   */
  resize(width: number, height: number, insets?: Insets): void;
  /** Starts a new run from any phase. The phase becomes `ready`. */
  start(options: StartOptions): void;
  /** Moves the game clock. Does nothing outside the phase `playing`. */
  update(dtMs: number): void;
  /** A press on the playfield, in CSS pixels. */
  pointerDown(x: number, y: number): void;
  /** `ready` or `playing` to `paused`. */
  pause(): void;
  /** `paused` to `ready`, with a new target and a full timer. */
  resume(): void;
  /** Leaves the run without a result. The phase becomes `idle`. */
  abort(): void;
  /** The numbers of the run so far. */
  summary(): RunSummary;
}
