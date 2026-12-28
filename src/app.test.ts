// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from './app';
import type { Game } from './core/types';

const SAVE_KEY = 'circles.save.v1';

/** Takes every canvas call. The drawing has its own tests. */
function fakeContext(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const values: Record<PropertyKey, unknown> = { canvas };
  const gradient = { addColorStop: () => undefined };
  return new Proxy(values, {
    get(target, key) {
      if (key in target) return target[key];
      if (key === 'measureText') return () => ({ width: 10 });
      if (typeof key === 'string' && key.startsWith('create')) {
        return () => gradient;
      }
      return () => undefined;
    },
    set(target, key, value) {
      target[key] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
}

interface TestApp {
  game: Game;
  root: HTMLElement;
  destroy: () => void;
}

function startApp(): TestApp {
  const canvas = document.createElement('canvas');
  const root = document.createElement('div');
  document.body.append(canvas, root);
  const app = createApp(canvas, root);
  const { game } = (window as unknown as { __circles: { game: Game } })
    .__circles;
  return {
    game,
    root,
    destroy() {
      app.destroy();
      canvas.remove();
      root.remove();
    },
  };
}

function press(root: HTMLElement, text: string): void {
  const button = [...root.querySelectorAll('button')].find(
    candidate => candidate.textContent?.trim() === text
  );
  if (!button) throw new Error(`There is no "${text}" button`);
  button.click();
}

function pressKey(key: string): void {
  window.dispatchEvent(
    new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })
  );
}

function hitTargets(game: Game, count: number): void {
  for (let i = 0; i < count; i += 1) {
    const target = game.state.circles.find(circle => circle.kind === 'target');
    if (!target) throw new Error('There is no target');
    game.pointerDown(target.x, target.y);
  }
}

/** Presses with the small differences that a person has. */
function playAsPerson(game: Game, hits: number): void {
  for (let i = 0; i < hits; i += 1) {
    const target = game.state.circles.find(circle => circle.kind === 'target');
    if (!target) throw new Error('There is no target');
    const offset = target.radius * 0.3;
    game.pointerDown(target.x + offset, target.y - offset);
    game.update(200 + ((i * 37) % 120));
  }
}

function savedBestScore(): number {
  const raw = window.localStorage.getItem(SAVE_KEY);
  return raw ? (JSON.parse(raw) as { bestScore: number }).bestScore : 0;
}

/** A paused run with some points. */
function pausedRun(app: TestApp): number {
  pressKey(' ');
  hitTargets(app.game, 12);
  pressKey('Escape');
  expect(app.game.state.phase).toBe('paused');
  expect(app.game.state.score).toBeGreaterThan(0);
  return app.game.state.score;
}

describe('the app', () => {
  let app: TestApp;

  beforeEach(() => {
    window.localStorage.clear();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
      function getContext(this: HTMLCanvasElement) {
        return fakeContext(this);
      } as unknown as HTMLCanvasElement['getContext']
    );
    // The DOM of the tests says that a program controls it.
    vi.spyOn(navigator, 'webdriver', 'get').mockReturnValue(false);
    app = startApp();
  });

  afterEach(() => {
    app.destroy();
    vi.restoreAllMocks();
  });

  it('starts a run from the menu', () => {
    expect(app.game.state.phase).toBe('idle');
    pressKey(' ');
    expect(app.game.state.phase).toBe('ready');
    hitTargets(app.game, 1);
    expect(app.game.state.phase).toBe('playing');
  });

  it('keeps the score of a run that the player quits', () => {
    const score = pausedRun(app);
    press(app.root, 'Quit to menu');
    expect(app.game.state.phase).toBe('idle');
    expect(savedBestScore()).toBe(score);
  });

  it('keeps the score of a run that the player restarts', () => {
    const score = pausedRun(app);
    press(app.root, 'Restart');
    expect(app.game.state).toMatchObject({ phase: 'ready', score: 0 });
    expect(savedBestScore()).toBe(score);
    expect(app.game.state.bestScore).toBe(score);
  });

  it('shows new achievements only on the result screen', () => {
    vi.useFakeTimers();
    pressKey(' ');
    playAsPerson(app.game, 60);
    // Unlocked and saved, but not on the screen.
    expect(window.localStorage.getItem(SAVE_KEY)).toContain('streak-25');
    expect(app.root.querySelector('.c-over__achievements')).toBeNull();
    app.game.update(5000);
    expect(app.game.state.phase).toBe('over');
    vi.advanceTimersByTime(2000);
    const list = app.root.querySelector('.c-over__achievements');
    expect(list?.textContent).toContain('On a Roll');
    vi.useRealTimers();
  });

  it('does not count a run that a program played', () => {
    vi.useFakeTimers();
    pressKey(' ');
    for (let i = 0; i < 60; i += 1) {
      hitTargets(app.game, 1);
      app.game.update(300);
    }
    app.game.update(5000);
    vi.advanceTimersByTime(2000);
    expect(app.root.querySelector('.c-over')?.textContent).toContain(
      'This run does not count.'
    );
    expect(savedBestScore()).toBe(0);
    vi.useRealTimers();
  });

  it('ignores a press that code made', () => {
    pressKey(' ');
    const [target] = app.game.state.circles;
    document.querySelector('canvas')?.dispatchEvent(
      new PointerEvent('pointerdown', {
        clientX: target?.x ?? 0,
        clientY: target?.y ?? 0,
      })
    );
    expect(app.game.state.phase).toBe('ready');
  });

  it('ends the run when the player deletes the progress in a pause', () => {
    pausedRun(app);
    press(app.root, 'Settings');
    press(app.root, 'Reset progress');
    press(app.root, 'Delete my progress');
    expect(app.game.state.phase).toBe('idle');
    expect(savedBestScore()).toBe(0);
  });
});
