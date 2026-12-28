// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from './app';
import type { Game } from './core/types';
import { installFakeHost, type FakeHost } from './host/fakeHost';
import { RUN_TIMEOUT_MS } from './host/hostLink';
import { replayRun } from './replay/replay';
import type { RunDriver } from './replay/runDriver';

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
  run: RunDriver;
  root: HTMLElement;
  destroy: () => void;
}

function startApp(): TestApp {
  const canvas = document.createElement('canvas');
  const root = document.createElement('div');
  document.body.append(canvas, root);
  const app = createApp(canvas, root);
  const { game, run } = (
    window as unknown as { __circles: { game: Game; run: RunDriver } }
  ).__circles;
  return {
    game,
    run,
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

function prepareBrowser(): void {
  window.localStorage.clear();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
    function getContext(this: HTMLCanvasElement) {
      return fakeContext(this);
    } as unknown as HTMLCanvasElement['getContext']
  );
  // The DOM of the tests says that a program controls it.
  vi.spyOn(navigator, 'webdriver', 'get').mockReturnValue(false);
}

describe('the app', () => {
  let app: TestApp;

  beforeEach(() => {
    prepareBrowser();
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

it('offers the login of the site that serves the page', () => {
  prepareBrowser();
  const meta = document.createElement('meta');
  meta.name = 'circles-login';
  meta.content = '/circles';
  Object.assign(meta.dataset, { note: 'Log in to climb.', button: 'Log in' });
  document.head.append(meta);
  const assign = vi.spyOn(window.location, 'assign').mockReturnValue(undefined);
  const app = startApp();
  expect(app.root.querySelector('.c-hero .c-login')?.textContent).toBe(
    'Log in to climb.Log in'
  );
  press(app.root, 'Log in');
  expect(assign.mock.calls).toEqual([[`${window.location.origin}/circles`]]);
  app.destroy();
  vi.restoreAllMocks();
  meta.remove();
});

describe('the app in a frame of a host', () => {
  let app: TestApp;
  let host: FakeHost;

  beforeEach(() => {
    vi.useFakeTimers();
    prepareBrowser();
    host = installFakeHost();
    app = startApp();
  });

  afterEach(() => {
    app.destroy();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  function giveRun(runId: string, seed = 77): void {
    const requestId = host.last('runRequest')?.requestId;
    host.say({ circles: 1, type: 'run', requestId, runId, seed });
  }

  /** Hits through the run driver, as a real press does. */
  function pressTargets(count: number): void {
    for (let i = 0; i < count; i += 1) {
      const target = app.game.state.circles.find(
        ({ kind }) => kind === 'target'
      );
      if (!target) throw new Error('There is no target');
      const offset = target.radius * 0.3;
      vi.advanceTimersByTime(200 + ((i * 37) % 120));
      app.run.press(target.x + offset, target.y - offset, performance.now());
    }
  }

  function letTimeRunOut(): void {
    for (let i = 0; i < 100 && app.game.state.phase !== 'over'; i += 1) {
      vi.advanceTimersByTime(100);
      app.run.advanceTo(performance.now());
    }
    expect(app.game.state.phase).toBe('over');
  }

  const sentRuns = () =>
    host.sent.filter(({ message }) => message.type === 'runFinished');
  const rankingText = () =>
    app.root.querySelector<HTMLElement>('.c-over__ranking:not([hidden])')
      ?.textContent;

  it('plays the run of the host, sends it and shows the result', () => {
    pressKey(' ');
    expect(app.game.state.phase).toBe('idle');
    giveRun('run-1');
    expect(app.game.state.phase).toBe('ready');
    pressTargets(12);
    letTimeRunOut();

    const sent = host.last('runFinished');
    expect(sent).toMatchObject({ runId: 'run-1', rulesVersion: 1 });
    const { score } = app.game.state;
    expect(replayRun(77, sent?.log)).toMatchObject({
      ok: true,
      ended: true,
      summary: { score },
    });
    vi.advanceTimersByTime(2000);
    expect(rankingText()).toContain('Checking');
    host.say({
      circles: 1,
      type: 'runResult',
      runId: 'run-1',
      accepted: true,
      score,
      place: 4,
    });
    expect(rankingText()).toBe(`Place 4 in the ranking with ${score} points.`);
  });

  it('sends the result to a page that can share it', async () => {
    const page = { circles: 1, type: 'host', name: 'Example' };
    const cardTexts = { score: 'Score', level: 'Level', streak: 'Streak' };
    const shareButton = () =>
      [...app.root.querySelectorAll<HTMLButtonElement>('.c-over button')].find(
        item => item.textContent === 'Share'
      );
    host.say({ ...page, hasRanking: false });
    expect(shareButton()?.hidden).toBe(true);
    host.say({ ...page, hasRanking: false, cardTexts });
    expect(shareButton()?.hidden).toBe(false);

    pressKey(' ');
    giveRun('run-1');
    pressTargets(3);
    letTimeRunOut();
    vi.advanceTimersByTime(2000);
    shareButton()?.click();
    shareButton()?.click();
    await vi.advanceTimersByTimeAsync(100);
    const shared = host.sent.filter(({ message }) => message.type === 'share');
    expect(shared.map(({ message }) => message)).toEqual([
      expect.objectContaining({
        score: app.game.state.score,
        level: 1,
        levelName: 'Bunny Meadow',
        streak: 3,
      }),
    ]);
  });

  it('shows why a run is not in the ranking, as text', () => {
    pressKey(' ');
    giveRun('run-1');
    pressTargets(3);
    letTimeRunOut();
    const reason = '<img src=x> too late';
    host.say({
      circles: 1,
      type: 'runResult',
      runId: 'run-1',
      accepted: false,
      reason,
    });
    vi.advanceTimersByTime(2000);
    expect(rankingText()).toBe(`Not in the ranking: ${reason}`);
  });

  it('plays without a ranking when the host is silent', () => {
    pressKey(' ');
    vi.advanceTimersByTime(RUN_TIMEOUT_MS);
    expect(app.game.state.phase).toBe('ready');
    // The late answer must not change the run.
    const [target] = app.game.state.circles;
    giveRun('late');
    expect(app.game.state.circles[0]).toEqual(target);
    pressTargets(12);
    letTimeRunOut();
    vi.advanceTimersByTime(2000);
    expect(rankingText()).toBeUndefined();
    expect(sentRuns()).toEqual([]);
    expect(savedBestScore()).toBeGreaterThan(0);
  });

  it('sends a run that the player quits', () => {
    pressKey(' ');
    giveRun('run-1');
    pressTargets(5);
    pressKey('Escape');
    press(app.root, 'Quit to menu');
    expect(sentRuns()).toHaveLength(1);
    expect(replayRun(77, host.last('runFinished')?.log)).toMatchObject({
      ok: true,
      ended: false,
    });
  });

  const isHidden = (text: string): boolean | undefined => {
    const found = [...app.root.querySelectorAll('button')].filter(
      ({ textContent }) => textContent === text
    );
    return found.length === 0 || found.every(({ hidden }) => hidden);
  };

  it('shows the way back and the ranking only when the page says who it is', () => {
    expect(isHidden('Ranking')).toBe(true);
    expect(app.root.querySelector<HTMLElement>('.c-hero__host')?.hidden).toBe(
      true
    );
    host.say({ circles: 1, type: 'host', name: 'Example', hasRanking: false });
    expect(app.root.querySelector('.c-hero__host')?.textContent).toBe(
      'Example'
    );
    expect(isHidden('Return to Example')).toBe(false);
    expect(isHidden('Ranking')).toBe(true);
    const note = app.root.querySelector<HTMLElement>('.c-hero__note');
    expect(note?.hidden).toBe(true);
    host.say({
      ...{ circles: 1, type: 'host', name: 'Example', hasRanking: false },
      note: 'Just a <b>game</b>.',
    });
    expect(note?.hidden).toBe(false);
    expect(note?.textContent).toBe('Just a <b>game</b>.');
    host.say({ circles: 1, type: 'host', name: 'Example', hasRanking: true });
    expect(isHidden('Ranking')).toBe(false);
    press(app.root, 'Ranking');
    expect(host.last('openRanking')).toBeDefined();
  });

  it('offers a login on the menu and on the result, without a ranking', () => {
    const offers = () =>
      [...app.root.querySelectorAll<HTMLElement>('.c-login')].map(
        ({ hidden, textContent }) => (hidden ? '' : textContent)
      );
    expect(offers()).toEqual(['']);
    const info = { circles: 1, type: 'host', name: 'Example' } as const;
    const login = { note: 'Log in to climb.', button: 'Log in' };
    host.say({ ...info, hasRanking: false, login });
    expect(offers()).toEqual(['Log in to climb.Log in']);
    press(app.root, 'Log in');
    expect(host.last('login')).toEqual({ circles: 1, type: 'login' });

    pressKey(' ');
    const { requestId } = host.last('runRequest')!;
    host.say({ circles: 1, type: 'noRun', requestId });
    pressTargets(5);
    letTimeRunOut();
    vi.advanceTimersByTime(2000);
    expect(offers()).toEqual([
      'Log in to climb.Log in',
      'Log in to climb.Log in',
    ]);
    expect(host.last('runFinished')).toBeUndefined();
    host.say({ ...info, hasRanking: false });
    expect(offers()).toEqual(['', '']);
  });

  it('leaves room on the result for a ranking that the page draws', () => {
    const info = { circles: 1, type: 'host', name: 'Example' } as const;
    host.say({ ...info, hasRanking: true, drawsRanking: true });
    expect(host.last('rankingArea')).toBeUndefined();
    pressKey(' ');
    giveRun('run-1');
    pressTargets(5);
    letTimeRunOut();
    vi.advanceTimersByTime(2000);
    expect(host.last('rankingArea')?.area).toMatchObject({ left: 0, top: 0 });
    const over = app.root.querySelector('.c-over');
    expect(over?.classList.contains('has-list')).toBe(true);
    expect(over?.querySelector('.c-over__brief')?.textContent).toMatch(
      /^Level 1 · Best streak 5 · \+\d+ XP/
    );
    const ranking = [...(over?.querySelectorAll('button') ?? [])].find(
      ({ textContent }) => textContent === 'Ranking'
    );
    expect(ranking?.hidden).toBe(true);

    // The page switched its ranking off.
    host.say({ ...info, hasRanking: false, drawsRanking: true });
    expect(host.last('rankingArea')?.area).toBeNull();
    host.say({ ...info, hasRanking: true, drawsRanking: true });
    vi.advanceTimersByTime(1000);
    press(app.root, 'Menu');
    expect(host.last('rankingArea')?.area).toBeNull();
  });

  it('sends the paused run before it asks to leave', () => {
    host.say({ circles: 1, type: 'host', name: 'Example', hasRanking: true });
    pressKey(' ');
    giveRun('run-1');
    pressTargets(5);
    pressKey('Escape');
    press(app.root, 'Return to Example');
    expect(app.game.state.phase).toBe('idle');
    const types = host.sent.map(({ message }) => message.type);
    expect(types.slice(-2)).toEqual(['runFinished', 'leave']);
  });

  it('sends a run that the player restarts, and starts the next one', () => {
    pressKey(' ');
    giveRun('run-1');
    pressTargets(5);
    pressKey('Escape');
    press(app.root, 'Restart');
    expect(app.game.state.phase).toBe('paused');
    giveRun('run-2', 78);
    expect(host.last('runFinished')?.runId).toBe('run-1');
    expect(app.game.state).toMatchObject({ phase: 'ready', score: 0 });
    expect(app.run.record()?.seed).toBe(78);
    // The result of the last run must not show on the next one.
    host.say({
      circles: 1,
      type: 'runResult',
      runId: 'run-1',
      accepted: true,
      score: 1,
      place: 1,
    });
    expect(rankingText()).toBeUndefined();
  });

  it('goes on with a run when the player resumes before the answer', () => {
    pressKey(' ');
    giveRun('run-1');
    pressTargets(5);
    pressKey('Escape');
    press(app.root, 'Restart');
    press(app.root, 'Resume');
    giveRun('run-2');
    vi.advanceTimersByTime(RUN_TIMEOUT_MS);
    expect(app.game.state.hits).toBe(5);
    expect(sentRuns()).toEqual([]);
  });

  it('does not start a run after the player went to the menu', () => {
    pressKey(' ');
    giveRun('run-1');
    pressKey('Escape');
    press(app.root, 'Restart');
    press(app.root, 'Quit to menu');
    giveRun('run-2');
    vi.advanceTimersByTime(RUN_TIMEOUT_MS);
    expect(app.game.state.phase).toBe('idle');
  });

  it('does not send a run that looks like a program', () => {
    pressKey(' ');
    giveRun('run-1');
    for (let i = 0; i < 40; i += 1) {
      const [target] = app.game.state.circles.filter(
        ({ kind }) => kind === 'target'
      );
      vi.advanceTimersByTime(300);
      app.run.press(target?.x ?? 0, target?.y ?? 0, performance.now());
    }
    letTimeRunOut();
    vi.advanceTimersByTime(2000);
    expect(sentRuns()).toEqual([]);
    expect(rankingText()).toBeUndefined();
  });
});
