import { CONFIG, type GameConfig } from './config';
import { createEventQueue } from './events';
import { mulberry32, type Random } from './rng';
import {
  gradeForFraction,
  milestonePassed,
  multiplierForStreak,
  multiplierProgressForStreak,
} from './scoring';
import {
  clampToArea,
  distance,
  pickBonusKind,
  placeBonus,
  placeTarget,
  playArea,
  targetRadiusFor,
  type Area,
  type Point,
} from './spawn';
import { getStage, stageIndexForScore, stageProgressForScore } from './stages';
import { createStats, recordReaction, summarise } from './stats';
import type {
  BonusKind,
  CircleKind,
  CircleState,
  FeverState,
  Game,
  GameState,
  HitGrade,
  Insets,
  StartOptions,
} from './types';

export interface GameOptions {
  config?: GameConfig;
  /** Gives a number from 0 up to, but not including, 1. */
  random?: Random;
}

type Mutable<T> = { -readonly [K in keyof T]: T[K] };
type LiveCircle = Mutable<CircleState>;
type LiveState = Mutable<Omit<GameState, 'fever' | 'circles'>> & {
  readonly fever: Mutable<FeverState>;
  readonly circles: LiveCircle[];
};

/** What a hit is worth, before the multipliers. */
interface Verdict {
  grade: HitGrade | null;
  clutch: boolean;
  reactionMs: number;
  basePoints: number;
  charge: number;
}

const NO_INSETS: Insets = { top: 0, right: 0, bottom: 0, left: 0 };
/** Sums such as ten times 0.1 end a little under 1. */
const FULL_CHARGE = 1 - 1e-9;

const usableSize = (value: number): number =>
  Number.isFinite(value) ? Math.max(value, 0) : 0;

export function createGame(options: GameOptions = {}): Game {
  const { config = CONFIG } = options;
  const { timer, scoring, spawn } = config;
  const events = createEventQueue();
  const { emit } = events;

  const state: LiveState = {
    phase: 'idle',
    width: 800,
    height: 600,
    elapsedMs: 0,
    score: 0,
    hits: 0,
    streak: 0,
    multiplier: 1,
    multiplierProgress: 0,
    limitMs: timer.startLimitMs,
    timeLeftMs: timer.startLimitMs,
    stageIndex: 0,
    stageProgress: 0,
    fever: { charge: 0, active: false, remainingMs: 0 },
    freezeMs: 0,
    shields: 0,
    bestScore: 0,
    beatBest: false,
    circles: [],
  };
  const { kinds, lowLimit, highLimit } = config.bonus;
  const withTimeWeight = (weight: number): typeof kinds => ({
    ...kinds,
    time: { ...kinds.time, weight },
  });
  const kindsAtLowLimit = withTimeWeight(lowLimit.timeWeight);
  const kindsAtHighLimit = withTimeWeight(highLimit.timeWeight);
  let stats = createStats(timer.startLimitMs);
  let insets = NO_INSETS;
  let targetRadius = 0;
  let nextId = 1;
  let hitsSinceBonus = 0;
  let random = options.random ?? Math.random;

  // --- Derived state ---

  function setStreak(streak: number): void {
    const thresholds = scoring.multiplierThresholds;
    state.streak = streak;
    state.multiplier = multiplierForStreak(streak, thresholds);
    state.multiplierProgress = multiplierProgressForStreak(streak, thresholds);
    stats.maxStreak = Math.max(stats.maxStreak, streak);
    stats.maxMultiplier = Math.max(stats.maxMultiplier, state.multiplier);
  }

  function setScore(score: number): void {
    state.score = score;
    state.stageIndex = stageIndexForScore(score);
    state.stageProgress = stageProgressForScore(score);
  }

  /** Gives the amount that the limit really grew. */
  function growLimit(amountMs: number): number {
    const grown = Math.min(amountMs, timer.maxLimitMs - state.limitMs);
    state.limitMs = Math.min(state.limitMs + grown, timer.maxLimitMs);
    return grown;
  }

  /** Gives true when this charge started the fever. */
  function addFeverCharge(amount: number): boolean {
    const { fever } = state;
    if (fever.active) return false;
    fever.charge += amount;
    if (fever.charge < FULL_CHARGE) return false;
    fever.charge = 1;
    fever.active = true;
    fever.remainingMs = config.fever.durationMs;
    stats.fevers += 1;
    return true;
  }

  function emitMultiplierChange(from: number): void {
    const to = state.multiplier;
    if (from !== to) emit({ type: 'multiplierChanged', from, to });
  }

  // --- Circles ---

  const areaFor = (radius: number): Area =>
    playArea(
      { width: state.width, height: state.height, insets },
      spawn.edgePaddingRadii * radius
    );

  const radiusOf = (kind: CircleKind): number =>
    kind === 'target' ? targetRadius : targetRadius * config.bonus.radiusFactor;

  const findTarget = (): LiveCircle | undefined =>
    state.circles.find(circle => circle.kind === 'target');

  function updateTargetRadius(): void {
    targetRadius = targetRadiusFor(state.width, state.height, config.circle);
  }

  function addCircle(kind: CircleKind, { x, y }: Point): void {
    const circle: LiveCircle = {
      id: nextId,
      kind,
      x,
      y,
      radius: radiusOf(kind),
      ageMs: 0,
      lifeMs: kind === 'target' ? null : config.bonus.kinds[kind].lifeMs,
    };
    nextId += 1;
    state.circles.push(circle);
    emit({ type: 'circleSpawned', circle: { ...circle } });
  }

  function removeCircle(circle: LiveCircle): void {
    state.circles.splice(state.circles.indexOf(circle), 1);
  }

  function spawnTarget(from: Point | null): void {
    const point = placeTarget(random, {
      area: areaFor(targetRadius),
      radius: targetRadius,
      obstacles: state.circles,
      from,
      minDistance: spawn.minDistanceRadii * targetRadius,
      maxDistance: Math.max(
        state.limitMs * spawn.maxTravelPxPerMs,
        spawn.minMaxTravelRadii * targetRadius
      ),
    });
    addCircle('target', point);
  }

  function rollBonus(): void {
    const { bonus, fever, shield } = config;
    hitsSinceBonus += 1;
    const alive = state.circles.filter(({ kind }) => kind !== 'target').length;
    if (alive >= bonus.maxAlive) return;

    const help = state.limitMs < lowLimit.belowMs ? lowLimit : null;
    const chance =
      (bonus.chancePerHit + (help?.extraChance ?? 0)) *
      (state.fever.active ? fever.bonusChanceMultiplier : 1);
    const pityHits = help?.pityHits ?? bonus.pityHits;
    if (hitsSinceBonus < pityHits && random() >= chance) return;

    let kindsNow = kinds;
    if (help) kindsNow = kindsAtLowLimit;
    else if (state.limitMs > highLimit.aboveMs) kindsNow = kindsAtHighLimit;
    const canHoldShield = state.shields < shield.max;
    const kind = pickBonusKind(
      random,
      kindsNow,
      state.stageIndex,
      canHoldShield
    );
    if (kind === null) return;
    const radius = radiusOf(kind);
    const point = placeBonus(random, areaFor(radius), radius, state.circles);
    // With no free spot, the pity count stays, so the next hit tries again.
    if (point === null) return;
    addCircle(kind, point);
    hitsSinceBonus = 0;
  }

  function findCircleAt(point: Point): LiveCircle | null {
    const { hitSlopFactor, hitSlopPx } = config.circle;
    let nearest: LiveCircle | null = null;
    let nearestDistance = Infinity;
    for (const circle of state.circles) {
      const gap = distance(circle, point);
      const reach = circle.radius * hitSlopFactor + hitSlopPx;
      if (gap <= reach && gap < nearestDistance) {
        nearest = circle;
        nearestDistance = gap;
      }
    }
    return nearest;
  }

  // --- Hits ---

  /**
   * `opening`: the hit that starts the clock. It has no time to judge.
   * After a pause it is worth nothing: a program could pause after each hit
   * and take all the time that it needs.
   */
  function judgeTarget(target: LiveCircle, opening: boolean): Verdict {
    const { limitMs, timeLeftMs } = state;
    const resumed = opening && state.hits > 0;
    const referenceMs = Math.max(limitMs, config.grade.referenceFloorMs);
    const grade = opening
      ? 'good'
      : gradeForFraction((limitMs - timeLeftMs) / referenceMs, config.grade);
    const clutch =
      !opening && timeLeftMs / limitMs < config.grade.clutchFraction;
    return {
      grade,
      clutch,
      reactionMs: opening ? 0 : target.ageMs,
      basePoints: resumed
        ? 0
        : scoring.targetBase[grade] + (clutch ? scoring.clutchBonus : 0),
      charge: resumed ? 0 : config.fever.chargePerGrade[grade],
    };
  }

  function judgeBonus(kind: BonusKind, circle: LiveCircle): Verdict {
    return {
      grade: null,
      clutch: false,
      reactionMs: circle.ageMs,
      basePoints: kind === 'gold' ? scoring.goldBase : 0,
      charge: config.fever.chargePerBonus,
    };
  }

  function recordTargetHit(verdict: Verdict, opening: boolean): void {
    const { grade, clutch, reactionMs } = verdict;
    state.hits += 1;
    if (grade) stats.grades[grade] += 1;
    if (clutch) stats.clutches += 1;
    // The hit that starts the clock (also after a pause) has no grade to
    // judge, so it must not end a row of perfect hits.
    if (!opening) {
      stats.perfectChain = grade === 'perfect' ? stats.perfectChain + 1 : 0;
    }
    stats.bestPerfectChain = Math.max(
      stats.bestPerfectChain,
      stats.perfectChain
    );
    stats.lowestLimitMs = Math.min(stats.lowestLimitMs, state.limitMs);
    if (!opening) recordReaction(stats, reactionMs);
  }

  function applyBonus(kind: BonusKind): void {
    switch (kind) {
      case 'time': {
        const amountMs = growLimit(timer.timeBonusMs);
        const { limitMs } = state;
        state.timeLeftMs = Math.min(
          state.timeLeftMs + timer.timeBonusMs,
          limitMs
        );
        emit({ type: 'timeBonus', amountMs, limitMs, source: 'circle' });
        break;
      }
      case 'freeze': {
        const { durationMs } = config.freeze;
        state.freezeMs = durationMs;
        emit({ type: 'freezeStarted', durationMs });
        break;
      }
      case 'shield':
        state.shields = Math.min(state.shields + 1, config.shield.max);
        emit({ type: 'shieldGained', shields: state.shields });
        break;
      case 'gold':
        break;
    }
  }

  /** Stages, milestone and best score that the new score passed. */
  function applyScoreProgress(
    previousScore: number,
    previousStage: number
  ): void {
    const { score, bestScore } = state;
    for (let i = previousStage + 1; i <= state.stageIndex; i += 1) {
      emit({ type: 'stageUp', stageIndex: i, stage: getStage(i) });
      const amountMs = growLimit(timer.stageUpBonusMs);
      const { limitMs } = state;
      emit({ type: 'timeBonus', amountMs, limitMs, source: 'stage' });
    }

    const milestone = milestonePassed(
      previousScore,
      score,
      scoring.milestoneEvery
    );
    if (milestone !== null) emit({ type: 'milestone', score: milestone });

    if (!state.beatBest && bestScore > 0 && score > bestScore) {
      state.beatBest = true;
      emit({ type: 'newBest', score, previousBest: bestScore });
    }
  }

  function hitCircle(circle: LiveCircle, { x, y }: Point): void {
    const { kind } = circle;
    const opening = state.phase === 'ready';
    if (opening) {
      state.phase = 'playing';
      emit({ type: 'clockStarted' });
    }

    const previous = {
      score: state.score,
      stageIndex: state.stageIndex,
      multiplier: state.multiplier,
    };
    const feverActive = state.fever.active;
    const verdict =
      kind === 'target'
        ? judgeTarget(circle, opening)
        : judgeBonus(kind, circle);

    removeCircle(circle);
    const resumed = opening && state.hits > 0;
    if (!resumed) setStreak(state.streak + 1);
    if (kind === 'target') recordTargetHit(verdict, opening);
    else stats.bonusHits[kind] += 1;
    const points =
      verdict.basePoints *
      state.multiplier *
      (feverActive ? scoring.feverMultiplier : 1);
    setScore(state.score + points);

    emit({
      type: 'circleHit',
      circle: { ...circle },
      x,
      y,
      grade: verdict.grade,
      clutch: verdict.clutch,
      points,
      reactionMs: verdict.reactionMs,
      streak: state.streak,
      multiplier: state.multiplier,
      perfectChain: stats.perfectChain,
      score: state.score,
      fever: feverActive,
    });
    emitMultiplierChange(previous.multiplier);
    if (kind !== 'target') applyBonus(kind);
    applyScoreProgress(previous.score, previous.stageIndex);
    if (addFeverCharge(verdict.charge)) {
      const { durationMs } = config.fever;
      emit({ type: 'feverStarted', durationMs });
    }

    if (kind === 'target') {
      // After the stage bonus, so that the new target has the full limit.
      state.timeLeftMs = state.limitMs;
      spawnTarget(circle);
      rollBonus();
    }
  }

  function misclick({ x, y }: Point): void {
    const { streak: lostStreak, multiplier, fever } = state;
    setStreak(0);
    stats.perfectChain = 0;
    stats.misclicks += 1;
    if (!fever.active) {
      fever.charge = Math.max(fever.charge - config.fever.misclickPenalty, 0);
    }
    emit({ type: 'misclick', x, y, lostStreak });
    emitMultiplierChange(multiplier);
  }

  // --- Time ---

  /** Moves the clock by a step in which neither freeze nor fever ends early. */
  function advanceClock(dtMs: number): void {
    const { fever } = state;
    const frozen = state.freezeMs > 0;
    const decays = !frozen && !(fever.active && config.fever.pausesDecay);

    if (decays) {
      const decayPerSecond =
        timer.decayMsPerSecond +
        timer.extraDecayPerStage *
          Math.min(state.stageIndex, timer.extraDecayLastStage);
      const decayMs = (decayPerSecond * dtMs) / 1000;
      state.limitMs = Math.max(state.limitMs - decayMs, timer.minLimitMs);
    }
    if (frozen) {
      state.freezeMs -= dtMs;
      if (state.freezeMs <= 0) {
        state.freezeMs = 0;
        emit({ type: 'freezeEnded' });
      }
    } else {
      state.timeLeftMs -= dtMs;
    }
    if (fever.active) {
      fever.remainingMs -= dtMs;
      if (fever.remainingMs <= 0) {
        fever.remainingMs = 0;
        fever.active = false;
        fever.charge = 0;
        emit({ type: 'feverEnded' });
      }
    }
  }

  function expireBonusCircles(): void {
    const expired = state.circles.filter(
      ({ ageMs, lifeMs }) => lifeMs !== null && ageMs >= lifeMs
    );
    for (const circle of expired) {
      removeCircle(circle);
      emit({ type: 'circleExpired', circle: { ...circle } });
    }
  }

  function runOutOfTime(): void {
    const target = findTarget();
    if (!target) return;
    const circle = { ...target };

    if (state.shields > 0) {
      state.shields -= 1;
      stats.shieldsUsed += 1;
      state.timeLeftMs = state.limitMs;
      emit({ type: 'shieldBroken', shields: state.shields, circle });
      return;
    }
    state.timeLeftMs = 0;
    state.phase = 'over';
    state.circles.length = 0;
    emit({ type: 'gameOver', summary: summarise(state, stats), circle });
  }

  // --- Public calls ---

  function resize(
    width: number,
    height: number,
    newInsets: Insets = NO_INSETS
  ): void {
    state.width = usableSize(width);
    state.height = usableSize(height);
    insets = { ...newInsets };
    updateTargetRadius();
    for (const circle of state.circles) {
      circle.radius = radiusOf(circle.kind);
      Object.assign(circle, clampToArea(circle, areaFor(circle.radius)));
    }
  }

  function start({ bestScore, seed }: StartOptions): void {
    if (seed !== undefined) random = mulberry32(seed);
    stats = createStats(timer.startLimitMs);
    hitsSinceBonus = 0;
    setStreak(0);
    setScore(0);
    Object.assign(state.fever, { charge: 0, active: false, remainingMs: 0 });
    state.phase = 'ready';
    state.elapsedMs = 0;
    state.hits = 0;
    state.limitMs = timer.startLimitMs;
    state.timeLeftMs = timer.startLimitMs;
    state.freezeMs = 0;
    state.shields = 0;
    state.bestScore = bestScore;
    state.beatBest = false;
    state.circles.length = 0;
    updateTargetRadius();
    emit({ type: 'runStarted', bestScore });
    spawnTarget(null);
  }

  function update(dtMs: number): void {
    if (state.phase !== 'playing' || !Number.isFinite(dtMs) || dtMs <= 0) {
      return;
    }
    state.elapsedMs += dtMs;
    for (const circle of state.circles) circle.ageMs += dtMs;

    // Split the step where a freeze or a fever ends, because the rest of the
    // step has other rules.
    for (let restMs = dtMs; restMs > 0;) {
      const stepMs = Math.min(
        restMs,
        state.freezeMs > 0 ? state.freezeMs : Infinity,
        state.fever.active ? state.fever.remainingMs : Infinity
      );
      advanceClock(stepMs);
      restMs -= stepMs;
    }

    expireBonusCircles();
    if (state.timeLeftMs <= 0) runOutOfTime();
  }

  function pointerDown(x: number, y: number): void {
    if (state.phase !== 'ready' && state.phase !== 'playing') return;
    const point = { x, y };
    const circle = findCircleAt(point);
    if (circle) hitCircle(circle, point);
    else if (state.phase === 'playing') misclick(point);
  }

  function pause(): void {
    if (state.phase !== 'ready' && state.phase !== 'playing') return;
    state.phase = 'paused';
    emit({ type: 'paused' });
  }

  function resume(): void {
    if (state.phase !== 'paused') return;
    const lastTarget = findTarget() ?? null;
    state.circles.length = 0;
    state.timeLeftMs = state.limitMs;
    state.phase = 'ready';
    emit({ type: 'resumed' });
    spawnTarget(lastTarget);
  }

  function abort(): void {
    if (state.phase === 'idle') return;
    state.phase = 'idle';
    state.circles.length = 0;
    emit({ type: 'runAborted' });
  }

  /** The listeners get the events when the whole call is done. */
  const thenFlush =
    <Args extends unknown[]>(action: (...args: Args) => void) =>
    (...args: Args): void => {
      action(...args);
      events.flush();
    };

  updateTargetRadius();

  return {
    state,
    on: events.on,
    resize: thenFlush(resize),
    start: thenFlush(start),
    update: thenFlush(update),
    pointerDown: thenFlush(pointerDown),
    pause: thenFlush(pause),
    resume: thenFlush(resume),
    abort: thenFlush(abort),
    summary: () => summarise(state, stats),
  };
}
