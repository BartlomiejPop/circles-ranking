import { describe, expect, it, vi } from 'vitest';
import type { Sprite } from './canvas';
import { paintSoon, Preparation } from './paintQueue';

const picture = {} as Sprite;

function setUp() {
  const painted: string[] = [];
  const screen = { save: vi.fn(), restore: vi.fn(), drawImage: vi.fn() };
  const work = new Preparation(() => {
    paintSoon(picture, () => {
      painted.push('coat');
      paintSoon(picture, () => painted.push('part of the coat'));
    });
    paintSoon(picture, () => painted.push('animal'));
    return 'scene';
  });
  return {
    painted,
    screen,
    work,
    step: () => work.step(screen as unknown as CanvasRenderingContext2D),
  };
}

describe('paintSoon', () => {
  it('paints at once when nothing collects the work', () => {
    const paint = vi.fn();
    paintSoon(picture, paint);
    expect(paint).toHaveBeenCalledOnce();
  });
});

describe('Preparation', () => {
  it('paints one picture in each step, and uses it on the screen', () => {
    const { painted, screen, step } = setUp();
    expect(painted).toEqual([]);
    step();
    expect(painted).toEqual(['coat', 'part of the coat']);
    step();
    step();
    expect(painted).toEqual(['coat', 'part of the coat', 'animal']);
    expect(screen.drawImage).toHaveBeenCalledTimes(2);
  });

  it('paints only the rest when the result is needed early', () => {
    const { painted, step, work } = setUp();
    step();
    expect(work.finish()).toBe('scene');
    expect(work.finish()).toBe('scene');
    expect(painted).toEqual(['coat', 'part of the coat', 'animal']);
  });

  it('stops to collect work when it fails', () => {
    expect(
      () =>
        new Preparation(() => {
          throw new Error('no memory');
        })
    ).toThrow('no memory');
    const paint = vi.fn();
    paintSoon(picture, paint);
    expect(paint).toHaveBeenCalledOnce();
  });
});
