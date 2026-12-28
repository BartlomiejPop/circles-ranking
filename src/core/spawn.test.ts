import { describe, expect, it } from 'vitest';
import { CONFIG } from './config';
import { mulberry32 } from './rng';
import {
  distance,
  pickBonusKind,
  placeBonus,
  placeTarget,
  playArea,
  targetRadiusFor,
  type Area,
} from './spawn';

const NO_INSETS = { top: 0, right: 0, bottom: 0, left: 0 };
const area: Area = { left: 50, right: 950, top: 50, bottom: 650 };

describe('playArea', () => {
  it('takes the insets and the padding from the playfield', () => {
    const insets = { top: 80, right: 10, bottom: 20, left: 5 };
    expect(playArea({ width: 800, height: 600, insets }, 50)).toEqual({
      left: 55,
      right: 740,
      top: 130,
      bottom: 530,
    });
  });

  it('becomes the centre of the playfield when there is no room', () => {
    const field = { width: 60, height: 40, insets: NO_INSETS };
    expect(playArea(field, 50)).toEqual({
      left: 30,
      right: 30,
      top: 20,
      bottom: 20,
    });
  });
});

it('keeps the target radius within the limits of the config', () => {
  const { circle } = CONFIG;
  expect(targetRadiusFor(200, 900, circle)).toBe(circle.minRadius);
  expect(targetRadiusFor(1200, 600, circle)).toBe(
    600 * circle.radiusViewportFactor
  );
  expect(targetRadiusFor(3000, 2000, circle)).toBe(circle.maxRadius);
});

describe('placeTarget', () => {
  const options = {
    area,
    radius: 40,
    obstacles: [{ x: 500, y: 350, radius: 30 }],
    from: { x: 420, y: 350 },
    minDistance: 104,
    maxDistance: 260,
  };

  it('keeps the distance to the last target and avoids other circles', () => {
    const random = mulberry32(3);
    for (let i = 0; i < 500; i += 1) {
      const point = placeTarget(random, options);
      const travel = distance(point, options.from);
      expect(travel).toBeGreaterThanOrEqual(104);
      expect(travel).toBeLessThanOrEqual(260);
      expect(distance(point, { x: 500, y: 350 })).toBeGreaterThanOrEqual(82);
    }
  });

  it('gives the best point when no point fits', () => {
    const point = { left: 30, right: 30, top: 20, bottom: 20 };
    expect(placeTarget(mulberry32(1), { ...options, area: point })).toEqual({
      x: 30,
      y: 20,
    });
  });
});

describe('placeBonus', () => {
  it('leaves a gap to all other circles', () => {
    const random = mulberry32(4);
    const others = [
      { x: 300, y: 300, radius: 60 },
      { x: 600, y: 300, radius: 40 },
    ];
    for (let i = 0; i < 500; i += 1) {
      const point = placeBonus(random, area, 40, others);
      for (const other of others) {
        expect(point && distance(point, other)).toBeGreaterThanOrEqual(
          40 + other.radius + 12
        );
      }
    }
  });

  it('gives null when there is no free spot', () => {
    const small: Area = { left: 100, right: 110, top: 100, bottom: 110 };
    const others = [{ x: 105, y: 105, radius: 40 }];
    expect(placeBonus(mulberry32(1), small, 30, others)).toBeNull();
  });
});

describe('pickBonusKind', () => {
  const { time, gold, freeze, shield } = CONFIG.bonus.kinds;
  const kinds = {
    time,
    gold,
    freeze: { ...freeze, minStage: 1 },
    shield: { ...shield, minStage: 2 },
  };
  const kindsSeen = (stageIndex: number, canHoldShield: boolean) => {
    const random = mulberry32(5);
    const seen = Array.from({ length: 2000 }, () =>
      pickBonusKind(random, kinds, stageIndex, canHoldShield)
    );
    return [...new Set(seen)].sort();
  };

  it('uses only the kinds of the stage, and no shield when full', () => {
    expect(kindsSeen(0, true)).toEqual(['gold', 'time']);
    expect(kindsSeen(1, true)).toEqual(['freeze', 'gold', 'time']);
    expect(kindsSeen(2, true)).toEqual(['freeze', 'gold', 'shield', 'time']);
    expect(kindsSeen(2, false)).toEqual(['freeze', 'gold', 'time']);
  });

  it('follows the weights', () => {
    // At stage 0 there are only time and gold, in this order.
    const timeShare = time.weight / (time.weight + gold.weight);
    expect(pickBonusKind(() => timeShare - 0.01, kinds, 0, true)).toBe('time');
    expect(pickBonusKind(() => timeShare + 0.01, kinds, 0, true)).toBe('gold');
  });

  it('gives null when no kind can appear', () => {
    expect(pickBonusKind(() => 0, kinds, -1, true)).toBeNull();
  });
});
