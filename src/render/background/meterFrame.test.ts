// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import type { GameState } from '../../core/types';
import { MeterFrame } from './meterFrame';

type Box = [x: number, y: number, width: number, height: number];

const WIDTH = 393;
const HEIGHT = 873;

/** Where the pictures go when the meter is this full, for each half. */
function boxesAt(level: number, active = false): Box[][] {
  const halves: Box[][] = [[]];
  const ctx = new Proxy({} as Record<string, unknown>, {
    get: (target, name) =>
      name in target
        ? target[String(name)]
        : (...args: number[]) => {
            if (name === 'drawImage') halves.at(-1)!.push(args.slice(5) as Box);
            // The second half is a mirror picture of the first.
            if (name === 'translate') halves.push([]);
          },
    set: (target, name, value) => {
      target[String(name)] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  const frame = new MeterFrame();
  frame.resize(WIDTH, HEIGHT, { top: 100, right: 0, bottom: 60, left: 0 });
  const state = {
    phase: 'playing',
    fever: { charge: level, active, remainingMs: active ? level * 6000 : 0 },
  } as unknown as GameState;
  for (let i = 0; i < 100; i++) frame.update(state, 0.1);
  frame.draw(ctx);
  return halves;
}

const LEVELS = Array.from({ length: 100 }, (_, i) => (i + 1) / 100);

describe('MeterFrame', () => {
  it('draws nothing before the fever charges', () => {
    expect(boxesAt(0).flat()).toEqual([]);
  });

  it('never covers a place twice, or it would be too bright there', () => {
    for (const level of LEVELS) {
      for (const boxes of boxesAt(level)) {
        boxes.forEach(([x, y, width, height], i) => {
          for (const [x2, y2, width2, height2] of boxes.slice(i + 1)) {
            const over =
              Math.min(x + width, x2 + width2) - Math.max(x, x2) > 0 &&
              Math.min(y + height, y2 + height2) - Math.max(y, y2) > 0;
            expect(over, `level ${level}`).toBe(false);
          }
        });
      }
    }
  });

  it('uses whole pixels, or lines would show between the parts', () => {
    for (const level of LEVELS) {
      const all = boxesAt(level, true).flat(2);
      expect(all.length).toBeGreaterThan(0);
      expect(all.every(Number.isInteger), `level ${level}`).toBe(true);
    }
  });

  it('keeps each half on its own side', () => {
    for (const level of LEVELS) {
      const [left = [], right = []] = boxesAt(level);
      const end = (boxes: Box[]) => Math.max(...boxes.map(b => b[0] + b[2]));
      expect(end(left) + end(right)).toBeLessThanOrEqual(WIDTH);
    }
  });
});
