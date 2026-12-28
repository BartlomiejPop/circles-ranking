import { describe, expect, it } from 'vitest';
import { CONFIG } from './config';
import { getStage, LAST_STAGE_INDEX, STAGES } from './stages';
import {
  alwaysBonus,
  circleOf,
  createRun,
  eventOf,
  eventsOf,
  hit,
  miss,
  playRun,
  quietConfig,
  startRun,
  typesOf,
} from './test-helpers';

const { timer, bonus } = CONFIG;
const { radiusViewportFactor, minRadius } = CONFIG.circle;

describe('start and ready', () => {
  it('starts a run with one target and full time', () => {
    const { game, events } = startRun(undefined, { bestScore: 12 });
    expect(game.state).toMatchObject({
      phase: 'ready',
      limitMs: timer.startLimitMs,
      timeLeftMs: timer.startLimitMs,
      score: 0,
      multiplier: 1,
      bestScore: 12,
    });
    expect(game.state.circles).toHaveLength(1);
    expect(typesOf(events)).toEqual(['runStarted', 'circleSpawned']);
  });

  it('stands still until the first target hit', () => {
    const { game, events } = startRun();
    events.length = 0;
    game.update(5000);
    miss(game);
    expect(events).toEqual([]);
    expect(game.state).toMatchObject({
      phase: 'ready',
      elapsedMs: 0,
      timeLeftMs: timer.startLimitMs,
    });
    expect(game.summary().misclicks).toBe(0);
  });

  it('starts the clock with a good hit that has no reaction time', () => {
    const { game, events } = startRun();
    events.length = 0;
    hit(game);
    expect(typesOf(events)).toEqual([
      'clockStarted',
      'circleHit',
      'circleSpawned',
    ]);
    expect(eventOf(events, 'circleHit')).toMatchObject({
      grade: 'good',
      clutch: false,
      reactionMs: 0,
      points: 1,
      streak: 1,
      score: 1,
    });
    expect(game.state.phase).toBe('playing');
    expect(game.summary()).toMatchObject({
      hits: 1,
      goods: 1,
      avgReactionMs: 0,
      fastestReactionMs: 0,
    });
  });

  it('resets all run values from any phase', () => {
    const { game } = playRun(alwaysBonus('shield'));
    hit(game, 'shield');
    game.update(300);
    hit(game);
    miss(game);
    game.start({ bestScore: 3 });
    expect(game.state).toMatchObject({
      phase: 'ready',
      elapsedMs: 0,
      score: 0,
      hits: 0,
      streak: 0,
      shields: 0,
      limitMs: timer.startLimitMs,
      timeLeftMs: timer.startLimitMs,
      fever: { charge: 0, active: false, remainingMs: 0 },
    });
    expect(game.state.circles).toHaveLength(1);
    expect(game.summary()).toMatchObject({ misclicks: 0, accuracy: 1 });
  });
});

describe('update', () => {
  it('takes time and lowers the limit', () => {
    const { game } = playRun();
    game.update(500);
    expect(game.state.timeLeftMs).toBe(500);
    expect(game.state.limitMs).toBeCloseTo(995);
    expect(game.state.elapsedMs).toBe(500);
    expect(circleOf(game).ageMs).toBe(500);
  });

  it.each([0, -5, NaN, Infinity])('ignores a step of %s', dt => {
    const { game } = playRun();
    game.update(dt);
    expect(game.state.elapsedMs).toBe(0);
    expect(game.state.timeLeftMs).toBe(timer.startLimitMs);
  });

  it('never lowers the limit under the minimum', () => {
    const { game } = playRun(quietConfig(c => (c.timer.minLimitMs = 998)));
    game.update(900);
    expect(game.state.limitMs).toBe(998);
  });

  it('ends the run when the time runs out', () => {
    const { game, events } = playRun();
    const target = { ...circleOf(game) };
    game.update(1000);
    expect(game.state).toMatchObject({ phase: 'over', timeLeftMs: 0 });
    expect(game.state.circles).toEqual([]);
    expect(typesOf(events)).toEqual(['gameOver']);
    const over = eventOf(events, 'gameOver');
    expect(over.circle).toEqual({ ...target, ageMs: 1000 });
    expect(over.summary).toEqual(game.summary());
  });

  it('uses a shield before it ends the run', () => {
    const { game, events } = playRun(alwaysBonus('shield'));
    hit(game, 'shield');
    const target = circleOf(game).id;
    events.length = 0;
    game.update(1200);
    expect(game.state).toMatchObject({ phase: 'playing', shields: 0 });
    expect(game.state.timeLeftMs).toBe(game.state.limitMs);
    expect(circleOf(game).id).toBe(target);
    expect(eventOf(events, 'shieldBroken')).toMatchObject({
      shields: 0,
      circle: { id: target },
    });
    expect(game.summary().shieldsUsed).toBe(1);
    game.update(1200);
    expect(game.state.phase).toBe('over');
  });

  it('removes a bonus circle at the end of its life', () => {
    const config = alwaysBonus('gold', c => (c.bonus.kinds.gold.lifeMs = 400));
    const { game, events } = playRun(config);
    const { id } = circleOf(game, 'gold');
    game.update(399);
    expect(game.state.circles).toHaveLength(2);
    game.update(1);
    expect(game.state.circles).toHaveLength(1);
    expect(eventOf(events, 'circleExpired').circle).toMatchObject({
      id,
      ageMs: 400,
    });
  });
});

describe('freeze', () => {
  it('stops the time and the limit, but not the age of the circles', () => {
    const { game, events } = playRun(alwaysBonus('freeze'));
    hit(game, 'freeze');
    expect(eventOf(events, 'freezeStarted').durationMs).toBe(3000);
    game.update(1000);
    expect(game.state).toMatchObject({
      freezeMs: 2000,
      timeLeftMs: 1000,
      limitMs: 1000,
      elapsedMs: 1000,
    });
    expect(circleOf(game).ageMs).toBe(1000);
  });

  it('splits a step that crosses the end', () => {
    const { game, events } = playRun(alwaysBonus('freeze'));
    hit(game, 'freeze');
    events.length = 0;
    game.update(3200);
    expect(game.state.freezeMs).toBe(0);
    expect(game.state.timeLeftMs).toBeCloseTo(800);
    expect(game.state.limitMs).toBeCloseTo(998);
    expect(typesOf(events)).toEqual(['freezeEnded']);
  });
});

describe('fever', () => {
  const quickFever = () =>
    quietConfig(c => {
      c.fever.chargePerGrade = { perfect: 0.5, great: 0.5, good: 0.5 };
    });

  it('starts at full charge and doubles the points of the next hits', () => {
    const { game, events } = playRun(quickFever());
    expect(game.state.fever.charge).toBe(0.5);
    hit(game);
    expect(game.state.fever).toEqual({
      charge: 1,
      active: true,
      remainingMs: 6000,
    });
    expect(typesOf(events)).toEqual([
      'circleHit',
      'feverStarted',
      'circleSpawned',
    ]);
    expect(eventOf(events, 'circleHit')).toMatchObject({
      points: 2,
      fever: false,
    });
    events.length = 0;
    hit(game);
    expect(eventOf(events, 'circleHit')).toMatchObject({
      points: 4,
      fever: true,
    });
    expect(game.summary().fevers).toBe(1);
  });

  it('is full after ten times 0.1, in spite of rounding', () => {
    const config = quietConfig(c => {
      c.fever.chargePerGrade = { perfect: 0.1, great: 0.1, good: 0.1 };
    });
    const { game } = playRun(config);
    for (let i = 0; i < 9; i += 1) hit(game);
    expect(game.state.fever.active).toBe(true);
  });

  it('lets the limit decay with the real config', () => {
    const { game } = playRun(quickFever());
    hit(game);
    game.update(500);
    expect(game.state.fever.active).toBe(true);
    expect(game.state.limitMs).toBeCloseTo(995);
  });

  it('can stop the decay, ends in the middle of a step and clears the charge', () => {
    const config = quickFever();
    config.fever.pausesDecay = true;
    config.fever.durationMs = 500;
    const { game, events } = playRun(config);
    hit(game);
    events.length = 0;
    game.update(400);
    expect(game.state.limitMs).toBe(1000);
    game.update(200);
    expect(game.state.limitMs).toBeCloseTo(999);
    expect(game.state.fever).toEqual({
      charge: 0,
      active: false,
      remainingMs: 0,
    });
    expect(typesOf(events)).toEqual(['feverEnded']);
  });

  it('loses charge with a misclick, but not while it is active', () => {
    const { game } = playRun(quickFever());
    miss(game);
    expect(game.state.fever.charge).toBeCloseTo(0.35);
    for (let i = 0; i < 5; i += 1) miss(game);
    expect(game.state.fever.charge).toBe(0);
    hit(game);
    hit(game);
    miss(game);
    expect(game.state.fever).toMatchObject({ charge: 1, active: true });
  });
});

describe('target hits', () => {
  it.each([
    { waitMs: 300, grade: 'perfect', clutch: false, points: 2 },
    { waitMs: 600, grade: 'great', clutch: false, points: 1 },
    { waitMs: 850, grade: 'good', clutch: false, points: 1 },
    { waitMs: 950, grade: 'good', clutch: true, points: 2 },
  ])('gives $grade after $waitMs ms', ({ waitMs, ...expected }) => {
    const { game, events } = playRun();
    game.update(waitMs);
    hit(game);
    expect(eventOf(events, 'circleHit')).toMatchObject({
      ...expected,
      reactionMs: waitMs,
    });
    expect(game.state.timeLeftMs).toBe(game.state.limitMs);
  });

  it('grades against the reference floor when the limit is short', () => {
    const config = quietConfig(c => {
      c.timer.startLimitMs = 500;
      c.grade.referenceFloorMs = 1000;
    });
    const { game, events } = playRun(config);
    // 80% of the limit, but only 40% of the reference.
    game.update(400);
    hit(game);
    // The clutch rule still uses the real limit.
    game.update(460);
    hit(game);
    expect(eventsOf(events, 'circleHit')).toMatchObject([
      { grade: 'perfect', clutch: false },
      { grade: 'perfect', clutch: true },
    ]);
  });

  it('raises the multiplier before it counts the points', () => {
    const { game, events } = playRun();
    for (let i = 0; i < 7; i += 1) hit(game);
    const last = eventsOf(events, 'circleHit').at(-1);
    expect(last).toMatchObject({ streak: 8, multiplier: 2, points: 4 });
    expect(eventsOf(events, 'multiplierChanged')).toEqual([
      { type: 'multiplierChanged', from: 1, to: 2 },
    ]);
  });

  it('counts a press in the slop around a circle', () => {
    const { game } = playRun();
    const { x, y, radius } = circleOf(game);
    const reach = radius * 1.1 + 6;
    game.pointerDown(x + reach + 0.1, y);
    expect(game.summary().misclicks).toBe(1);
    game.pointerDown(x + reach - 0.1, y);
    expect(game.state.hits).toBe(2);
  });

  it('hits the nearest of two circles', () => {
    const config = alwaysBonus('gold', c => (c.circle.hitSlopPx = 5000));
    const { game } = playRun(config);
    hit(game, 'gold');
    expect(game.summary().bonusHits.gold).toBe(1);
    expect(game.state.hits).toBe(1);
  });

  it('keeps the numbers of the run', () => {
    const { game } = playRun();
    for (const waitMs of [200, 300, 600, 950]) {
      game.update(waitMs);
      hit(game);
    }
    miss(game);
    const summary = game.summary();
    expect(summary).toMatchObject({
      hits: 5,
      perfects: 2,
      greats: 1,
      goods: 2,
      clutches: 1,
      bestPerfectChain: 2,
      misclicks: 1,
      maxStreak: 5,
      maxMultiplier: 1,
      durationMs: 2050,
      avgReactionMs: 512.5,
      fastestReactionMs: 200,
    });
    expect(summary.accuracy).toBeCloseTo(5 / 6);
    expect(summary.lowestLimitMs).toBeCloseTo(979.5);
  });
});

describe('misclick', () => {
  it('ends the streak, the multiplier and the perfect chain', () => {
    const { game, events } = playRun();
    for (let i = 0; i < 8; i += 1) hit(game);
    events.length = 0;
    miss(game);
    expect(events).toEqual([
      { type: 'misclick', x: -5000, y: -5000, lostStreak: 9 },
      { type: 'multiplierChanged', from: 2, to: 1 },
    ]);
    expect(game.state).toMatchObject({ streak: 0, multiplierProgress: 0 });
    hit(game);
    expect(eventOf(events, 'circleHit').perfectChain).toBe(1);
  });

  it('does nothing in idle, paused and over', () => {
    const { game, events } = createRun();
    miss(game);
    game.start({ bestScore: 0 });
    game.pause();
    events.length = 0;
    hit(game);
    miss(game);
    game.resume();
    hit(game);
    game.update(2000);
    events.length = 0;
    miss(game);
    expect(events).toEqual([]);
    expect(game.summary().misclicks).toBe(0);
  });
});

describe('bonus circles', () => {
  it('a time circle adds time, but does not set it back', () => {
    const { game, events } = playRun(alwaysBonus('time'));
    game.update(500);
    hit(game, 'time');
    expect(game.state.limitMs).toBeCloseTo(1095);
    expect(game.state.timeLeftMs).toBe(600);
    expect(typesOf(events)).toEqual(['circleHit', 'timeBonus']);
    expect(eventOf(events, 'circleHit')).toMatchObject({
      grade: null,
      clutch: false,
      points: 0,
      streak: 2,
    });
    expect(eventOf(events, 'timeBonus')).toMatchObject({
      amountMs: 100,
      source: 'circle',
    });
  });

  it('a time circle never goes over the maximum limit', () => {
    const config = alwaysBonus('time', c => (c.timer.maxLimitMs = 1030));
    const { game, events } = playRun(config);
    hit(game, 'time');
    expect(game.state).toMatchObject({ limitMs: 1030, timeLeftMs: 1030 });
    expect(eventOf(events, 'timeBonus').amountMs).toBe(30);
    hit(game);
    hit(game, 'time');
    expect(eventsOf(events, 'timeBonus').at(-1)?.amountMs).toBe(0);
  });

  it('a gold circle gives points and keeps the perfect chain', () => {
    const { game, events } = playRun(alwaysBonus('gold'));
    hit(game);
    events.length = 0;
    hit(game, 'gold');
    expect(eventOf(events, 'circleHit')).toMatchObject({
      points: 5,
      perfectChain: 1,
      score: 8,
    });
  });

  it('a shield circle gives no more shields than the maximum', () => {
    const { game, events } = playRun(alwaysBonus('shield'));
    hit(game);
    expect(game.state.circles).toHaveLength(3);
    hit(game, 'shield');
    hit(game, 'shield');
    expect(game.state.shields).toBe(1);
    expect(eventsOf(events, 'shieldGained')).toHaveLength(2);
    hit(game);
    expect(game.state.circles).toHaveLength(1);
  });

  it('adds to the fever charge and can start the fever', () => {
    const config = alwaysBonus('freeze', c => (c.fever.chargePerBonus = 1));
    const { game, events } = playRun(config);
    hit(game, 'freeze');
    expect(typesOf(events)).toEqual([
      'circleHit',
      'freezeStarted',
      'feverStarted',
    ]);
  });

  it('never has more than the maximum on the playfield', () => {
    const { game } = playRun(alwaysBonus('gold'));
    for (let i = 0; i < 10; i += 1) hit(game);
    expect(game.state.circles).toHaveLength(1 + CONFIG.bonus.maxAlive);
  });

  it('gives a smaller circle with a life', () => {
    const { game } = playRun(alwaysBonus('gold'));
    const gold = circleOf(game, 'gold');
    expect(gold.radius).toBeCloseTo(circleOf(game).radius * bonus.radiusFactor);
    expect(gold.lifeMs).toBe(bonus.kinds.gold.lifeMs);
    expect(circleOf(game).lifeMs).toBeNull();
  });

  it('comes for sure after enough hits without one', () => {
    const config = quietConfig(c => (c.bonus.pityHits = 5));
    const { game, events } = startRun(config);
    const spawnsAfter = (hits: number) => {
      events.length = 0;
      for (let i = 0; i < hits; i += 1) hit(game);
      return eventsOf(events, 'circleSpawned').filter(
        ({ circle }) => circle.kind !== 'target'
      ).length;
    };
    expect(spawnsAfter(4)).toBe(0);
    expect(spawnsAfter(1)).toBe(1);
    expect(spawnsAfter(4)).toBe(0);
    expect(spawnsAfter(1)).toBe(1);
  });

  describe('time circles and the limit', () => {
    const timeCircles = (startLimitMs: number) => {
      const config = structuredClone(CONFIG);
      Object.assign(config.timer, { startLimitMs, decayMsPerSecond: 0 });
      config.timer.timeBonusMs = 0;
      const { game, events } = startRun(config);
      for (let i = 0; i < 400; i += 1) {
        hit(game);
        game.update(100);
      }
      return eventsOf(events, 'circleSpawned').filter(
        ({ circle }) => circle.kind === 'time'
      ).length;
    };
    const { belowMs } = bonus.lowLimit;
    const { aboveMs } = bonus.highLimit;
    const normal = timeCircles(belowMs + 100);

    it('gives more while the limit is short', () => {
      // The stage bonus moves the limit up a little, so start well below it.
      expect(timeCircles(belowMs - 300)).toBeGreaterThan(2 * normal);
    });

    it('gives fewer while the limit is long', () => {
      expect(timer.maxLimitMs).toBeGreaterThan(aboveMs);
      expect(timeCircles(aboveMs + 50)).toBeLessThan(normal);
    });
  });

  it('takes more of the limit in a later stage', () => {
    const config = quietConfig(c => {
      c.scoring.targetBase.good = getStage(4).minScore;
      c.timer.stageUpBonusMs = 0;
    });
    const { game } = playRun(config);
    expect(game.state.stageIndex).toBe(4);
    game.update(100);
    const perSecond = timer.decayMsPerSecond + 4 * timer.extraDecayPerStage;
    expect(game.state.limitMs).toBeCloseTo(timer.startLimitMs - perSecond / 10);
  });

  it('takes the same from the last harder stage on', () => {
    const lossIn = (stageIndex: number): number => {
      const { game } = playRun(
        quietConfig(c => {
          c.scoring.targetBase.good = getStage(stageIndex).minScore;
          c.timer.stageUpBonusMs = 0;
        })
      );
      expect(game.state.stageIndex).toBe(stageIndex);
      game.update(100);
      return timer.startLimitMs - game.state.limitMs;
    };
    const last = timer.extraDecayLastStage;
    expect(lossIn(last)).toBeGreaterThan(lossIn(last - 1));
    expect(lossIn(LAST_STAGE_INDEX)).toBeCloseTo(lossIn(last));
  });

  it('comes more often in the fever', () => {
    const config = quietConfig(c => {
      c.bonus.chancePerHit = 0.01;
      c.fever.bonusChanceMultiplier = 100;
      c.fever.chargePerGrade = { perfect: 0.5, great: 0.5, good: 0.5 };
    });
    const { game } = playRun(config);
    expect(game.state.fever.active).toBe(false);
    expect(game.state.circles).toHaveLength(1);
    hit(game);
    expect(game.state.fever.active).toBe(true);
    expect(game.state.circles).toHaveLength(2);
  });
});

describe('score progress', () => {
  it('passes several stages, a milestone and the best score in one hit', () => {
    const score = getStage(3).minScore;
    const config = alwaysBonus('gold', c => {
      // The first hit gave 1 point.
      c.scoring.goldBase = score - 1;
      c.scoring.milestoneEvery = score - 10;
      c.fever.chargePerBonus = 1;
    });
    const { game, events } = playRun(config, { bestScore: 30 });
    game.update(200);
    hit(game, 'gold');
    expect(game.state).toMatchObject({ score, stageIndex: 3 });
    expect(typesOf(events)).toEqual([
      'circleHit',
      'stageUp',
      'timeBonus',
      'stageUp',
      'timeBonus',
      'stageUp',
      'timeBonus',
      'milestone',
      'newBest',
      'feverStarted',
    ]);
    expect(eventsOf(events, 'stageUp').map(e => e.stage)).toEqual(
      STAGES.slice(1, 4)
    );
    expect(game.state.limitMs).toBeCloseTo(998 + 3 * timer.stageUpBonusMs);
    expect(game.state.timeLeftMs).toBe(800);
    expect(eventOf(events, 'milestone').score).toBe(score - 10);
    expect(eventOf(events, 'newBest')).toMatchObject({
      score,
      previousBest: 30,
    });
  });

  it('gives the full event order for a target hit', () => {
    const config = alwaysBonus('gold', c => {
      c.scoring.targetBase.perfect = getStage(3).minScore / 2;
      c.scoring.multiplierThresholds = [0, 2];
      c.fever.chargePerGrade.perfect = 1;
      c.bonus.maxAlive = 9;
    });
    const { game, events } = playRun(config, { bestScore: 1 });
    hit(game);
    expect(typesOf(events)).toEqual([
      'circleHit',
      'multiplierChanged',
      'stageUp',
      'timeBonus',
      'stageUp',
      'timeBonus',
      'stageUp',
      'timeBonus',
      'milestone',
      'newBest',
      'feverStarted',
      'circleSpawned',
      'circleSpawned',
    ]);
    expect(
      eventsOf(events, 'circleSpawned').map(({ circle }) => circle.kind)
    ).toEqual(['target', 'gold']);
    // The new target has the full limit, with the stage bonuses.
    expect(game.state.timeLeftMs).toBe(game.state.limitMs);
    expect(game.state.limitMs).toBe(
      timer.startLimitMs + 3 * timer.stageUpBonusMs
    );
  });

  it('says once that the best score fell', () => {
    const { game, events } = playRun(undefined, { bestScore: 3 });
    hit(game);
    expect(game.state.beatBest).toBe(false);
    hit(game);
    expect(game.state.beatBest).toBe(true);
    hit(game);
    expect(eventsOf(events, 'newBest')).toHaveLength(1);
  });

  it('says nothing about the best score when there was none', () => {
    const { game, events } = playRun();
    for (let i = 0; i < 5; i += 1) hit(game);
    expect(eventsOf(events, 'newBest')).toEqual([]);
    expect(game.state.beatBest).toBe(false);
  });
});

describe('resize', () => {
  it('uses 800 x 600 before the first call', () => {
    const { game } = startRun();
    expect(game.state).toMatchObject({ width: 800, height: 600 });
    expect(circleOf(game).radius).toBe(600 * radiusViewportFactor);
  });

  it('moves the live circles inside and keeps their ids', () => {
    const { game } = playRun(alwaysBonus('gold'));
    const ids = game.state.circles.map(({ id }) => id);
    const insets = { top: 100, right: 10, bottom: 20, left: 30 };
    game.resize(400, 500, insets);
    expect(game.state.circles.map(({ id }) => id)).toEqual(ids);
    expect(circleOf(game).radius).toBe(minRadius);
    for (const { x, y, radius } of game.state.circles) {
      expect(x - radius).toBeGreaterThanOrEqual(insets.left);
      expect(x + radius).toBeLessThanOrEqual(400 - insets.right);
      expect(y - radius).toBeGreaterThanOrEqual(insets.top);
      expect(y + radius).toBeLessThanOrEqual(500 - insets.bottom);
    }
  });

  it.each([
    [0, 0],
    [10, 10],
    [90, 90],
    [NaN, -5],
  ])('still works on a playfield of %s x %s', (width, height) => {
    const { game } = createRun(alwaysBonus('gold'));
    game.resize(width, height);
    game.start({ bestScore: 0 });
    for (let i = 0; i < 20; i += 1) {
      hit(game);
      const { x, y } = circleOf(game);
      expect(Number.isFinite(x) && Number.isFinite(y)).toBe(true);
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThanOrEqual(game.state.width);
    }
    expect(game.state.hits).toBe(20);
  });
});

describe('pause, resume and abort', () => {
  it('stops the clock and comes back with a new target and full time', () => {
    const { game, events } = playRun(alwaysBonus('freeze'));
    hit(game, 'freeze');
    hit(game);
    game.update(100);
    const oldTarget = circleOf(game).id;
    events.length = 0;
    game.pause();
    game.update(1000);
    expect(game.state).toMatchObject({ phase: 'paused', freezeMs: 2900 });
    game.resume();
    expect(typesOf(events)).toEqual(['paused', 'resumed', 'circleSpawned']);
    expect(game.state).toMatchObject({ phase: 'ready', freezeMs: 2900 });
    expect(game.state.timeLeftMs).toBe(game.state.limitMs);
    expect(game.state.circles).toHaveLength(1);
    expect(circleOf(game).id).not.toBe(oldTarget);
  });

  it('keeps the perfect chain through a pause', () => {
    const { game } = playRun();
    for (let i = 0; i < 3; i += 1) hit(game);
    game.pause();
    game.resume();
    // This hit starts the clock again. It has no grade to judge.
    hit(game);
    hit(game);
    expect(game.summary().bestPerfectChain).toBe(4);
  });

  it('gives nothing for the first hit after a pause', () => {
    const { game, events } = playRun();
    for (let i = 0; i < 3; i += 1) hit(game);
    const { score, streak } = game.state;
    const { charge } = game.state.fever;
    for (let i = 0; i < 20; i += 1) {
      game.pause();
      game.resume();
      hit(game);
    }
    expect(game.state).toMatchObject({ score, streak, fever: { charge } });
    expect(events.at(-2)).toMatchObject({ type: 'circleHit', points: 0 });
    hit(game);
    expect(game.state.score).toBeGreaterThan(score);
  });

  it('does nothing in the other phases', () => {
    const { game, events } = createRun();
    game.pause();
    game.resume();
    game.abort();
    expect(events).toEqual([]);
    game.start({ bestScore: 0 });
    events.length = 0;
    game.resume();
    expect(events).toEqual([]);
  });

  it('aborts to idle without a result', () => {
    const { game, events } = playRun();
    game.abort();
    expect(typesOf(events)).toEqual(['runAborted']);
    expect(game.state.phase).toBe('idle');
    expect(game.state.circles).toEqual([]);
  });
});

describe('events', () => {
  it('come after the whole call, so that the state is consistent', () => {
    const { game } = startRun();
    const seen: number[] = [];
    game.on(event => {
      if (event.type === 'circleHit') seen.push(game.state.circles.length);
    });
    hit(game);
    expect(seen).toEqual([1]);
  });

  it('keep their order when a listener calls the game', () => {
    const { game } = playRun();
    const first: string[] = [];
    const second: string[] = [];
    game.on(event => {
      first.push(event.type);
      if (event.type === 'gameOver') game.start({ bestScore: 0 });
    });
    game.on(event => second.push(event.type));
    game.update(1000);
    expect(first).toEqual(['gameOver', 'runStarted', 'circleSpawned']);
    expect(second).toEqual(first);
    expect(game.state.phase).toBe('ready');
  });

  it('carry copies of the circles', () => {
    const { game, events } = startRun();
    hit(game);
    game.update(100);
    const spawned = eventsOf(events, 'circleSpawned').at(-1);
    expect(spawned?.circle.id).toBe(circleOf(game).id);
    expect(spawned?.circle.ageMs).toBe(0);
  });

  it('stop after the listener is removed', () => {
    const { game } = createRun();
    let count = 0;
    const off = game.on(() => (count += 1));
    off();
    game.start({ bestScore: 0 });
    expect(count).toBe(0);
  });
});
