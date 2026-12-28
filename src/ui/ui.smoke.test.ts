// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getStage, LAST_STAGE_INDEX } from '../core/stages';
import { formatNumber } from './format';
import type {
  CircleState,
  GameEvent,
  GamePhase,
  GameState,
  RunSummary,
} from '../core/types';
import type {
  AchievementView,
  LifetimeStats,
  RankInfo,
  Settings,
} from '../meta/types';
import type { GameOverData, MenuData, Ui, UiHandlers } from './types';
import { createUi } from './ui';

const settings: Settings = {
  sfxVolume: 0.8,
  musicVolume: 0.5,
  muted: false,
  reducedMotion: false,
  screenShake: true,
};
const bonusHits = { time: 3, gold: 2, freeze: 1, shield: 1 };
const lifetime: LifetimeStats = {
  runs: 12,
  totalScore: 3456,
  totalHits: 900,
  totalPlayMs: 725_000,
  bestStreak: 44,
  bestMultiplier: 4,
  bestStageIndex: 3,
  perfects: 210,
  clutches: 8,
  fevers: 5,
  shieldsUsed: 2,
  bonusHits,
};
const achievement = (id: string, unlocked: boolean): AchievementView => ({
  id,
  title: `Title ${id}`,
  description: `Description ${id}.`,
  glyph: '★',
  xp: 50,
  unlocked,
  progress: { current: unlocked ? 10 : 4, target: 10 },
});
const rank = (level: number, xpIntoLevel: number): RankInfo => ({
  level,
  title: `Rank ${level}`,
  totalXp: level * 100 + xpIntoLevel,
  xpIntoLevel,
  xpForLevel: 100,
  progress: xpIntoLevel / 100,
});
const menuData: MenuData = {
  bestScore: 120,
  rank: rank(2, 40),
  achievements: [achievement('a', true), achievement('b', false)],
  lifetime,
  settings,
};
const summary: RunSummary = {
  score: 112,
  hits: 60,
  durationMs: 65_000,
  maxStreak: 22,
  maxMultiplier: 3,
  stageIndex: 3,
  perfects: 20,
  greats: 25,
  goods: 15,
  clutches: 1,
  bestPerfectChain: 6,
  misclicks: 4,
  bonusHits,
  fevers: 1,
  shieldsUsed: 0,
  avgReactionMs: 412.4,
  fastestReactionMs: 230,
  lowestLimitMs: 740,
  accuracy: 0.94,
};
const overData: GameOverData = {
  summary,
  stage: getStage(3),
  isNewBest: false,
  previousBest: 120,
  bestScore: 120,
  xpGained: 162,
  rankBefore: rank(2, 40),
  rankAfter: rank(4, 2),
  newAchievements: [achievement('c', true)],
  suspicion: null,
};
const circle: CircleState = {
  id: 1,
  kind: 'target',
  x: 100,
  y: 200,
  radius: 40,
  ageMs: 10,
  lifeMs: null,
};
const state = (patch: Partial<GameState> = {}): GameState => ({
  phase: 'playing',
  width: 800,
  height: 600,
  elapsedMs: 5000,
  score: 30,
  hits: 20,
  streak: 9,
  multiplier: 2,
  multiplierProgress: 0.1,
  limitMs: 870,
  timeLeftMs: 500,
  stageIndex: 1,
  stageProgress: 0.14,
  fever: { charge: 0.4, active: false, remainingMs: 0 },
  freezeMs: 0,
  shields: 0,
  bestScore: 120,
  beatBest: false,
  circles: [circle],
  ...patch,
});
const events: GameEvent[] = [
  { type: 'runStarted', bestScore: 120 },
  { type: 'clockStarted' },
  { type: 'circleSpawned', circle },
  {
    type: 'circleHit',
    circle,
    x: 1,
    y: 1,
    grade: 'perfect',
    clutch: false,
    points: 2,
    reactionMs: 300,
    streak: 1,
    multiplier: 1,
    perfectChain: 1,
    score: 2,
    fever: false,
  },
  { type: 'circleExpired', circle },
  { type: 'misclick', x: 1, y: 1, lostStreak: 12 },
  { type: 'multiplierChanged', from: 2, to: 3 },
  { type: 'multiplierChanged', from: 3, to: 1 },
  { type: 'stageUp', stageIndex: 3, stage: getStage(3) },
  { type: 'milestone', score: 100 },
  { type: 'newBest', score: 121, previousBest: 120 },
  { type: 'timeBonus', amountMs: 100, limitMs: 900, source: 'circle' },
  { type: 'feverStarted', durationMs: 6000 },
  { type: 'feverEnded' },
  { type: 'freezeStarted', durationMs: 3000 },
  { type: 'freezeEnded' },
  { type: 'shieldGained', shields: 1 },
  { type: 'shieldBroken', shields: 0, circle },
  { type: 'paused' },
  { type: 'resumed' },
  { type: 'gameOver', summary, circle },
  { type: 'runAborted' },
];

function makeHandlers() {
  return {
    onPlay: vi.fn<UiHandlers['onPlay']>(),
    onPause: vi.fn<UiHandlers['onPause']>(),
    onResume: vi.fn<UiHandlers['onResume']>(),
    onQuitToMenu: vi.fn<UiHandlers['onQuitToMenu']>(),
    onLeave: vi.fn<UiHandlers['onLeave']>(),
    onOpenRanking: vi.fn<UiHandlers['onOpenRanking']>(),
    onLogin: vi.fn<UiHandlers['onLogin']>(),
    onRankingArea: vi.fn(),
    onShare: vi.fn(),
    onSettingsChange: vi.fn<UiHandlers['onSettingsChange']>(),
    onResetProgress: vi.fn<UiHandlers['onResetProgress']>(),
    onUiSound: vi.fn<UiHandlers['onUiSound']>(),
  };
}

let root: HTMLElement;
let handlers: ReturnType<typeof makeHandlers>;
let ui: Ui;

const text = (selector = '#ui'): string =>
  document.querySelector(selector)?.textContent ?? '';

/** A button that the player can reach: not in an inert or hidden part. */
function click(name: string): void {
  const found = [...root.querySelectorAll('button')].find(
    item =>
      !item.closest('[inert]') &&
      !item.closest('[hidden]') &&
      (item.getAttribute('aria-label') === name ||
        item.textContent?.startsWith(name))
  );
  if (!found) throw new Error(`No button "${name}"`);
  found.click();
}

function press(key: string, target: EventTarget = document.body): void {
  target.dispatchEvent(
    new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })
  );
}

beforeEach(() => {
  vi.useFakeTimers();
  document.body.innerHTML = '<div id="ui"></div>';
  root = document.querySelector<HTMLElement>('#ui')!;
  handlers = makeHandlers();
  ui = createUi(root, handlers, settings);
  ui.showMenu(menuData);
});

afterEach(() => {
  ui.destroy();
  vi.useRealTimers();
});

describe('menu', () => {
  it('shows the progress of the player', () => {
    expect(ui.screen).toBe('menu');
    for (const part of [
      '120',
      'Rank 2',
      '40 / 100 XP',
      '1 / 2',
      'Bamboo Panda',
    ]) {
      expect(text('.c-menu')).toContain(part);
    }
  });

  it('starts a run with a click, Space and Enter', () => {
    click('Play');
    press(' ');
    press('Enter');
    expect(handlers.onPlay).toHaveBeenCalledTimes(3);
  });

  it('leaves Space to a focused button', () => {
    press(' ', root.querySelector('.c-menu .c-btn')!);
    expect(handlers.onPlay).not.toHaveBeenCalled();
  });

  it('opens the achievements, and Escape closes them', () => {
    click('Achievements');
    expect(text('.c-modal.is-active')).toContain('Description b.');
    expect(text('.c-modal.is-active')).toContain('4 / 10');
    press(' ');
    expect(handlers.onPlay).not.toHaveBeenCalled();
    press('Escape');
    expect(root.querySelector('.c-modal.is-active')).toBeNull();
    expect(handlers.onUiSound.mock.calls).toEqual([['open'], ['close']]);
  });
});

describe('game', () => {
  beforeEach(() => ui.showGame());

  it('takes states of every phase', () => {
    const phases: GamePhase[] = ['idle', 'ready', 'playing', 'paused', 'over'];
    for (const phase of phases) ui.update(state({ phase }), 16);
    expect(text('.c-stage')).toContain('Level 2');
    expect(text('.c-stage')).toContain(`${getStage(2).minScore - 30} to go`);
    expect(text('.c-limit')).toBe('0.87 s');
    expect(text('.c-score')).toContain('BEST 120');
  });

  it('shows the special states', () => {
    ui.update(
      state({
        stageIndex: LAST_STAGE_INDEX,
        stageProgress: 1,
        multiplier: 5,
        beatBest: true,
        shields: 1,
        freezeMs: 2400,
        fever: { charge: 1, active: true, remainingMs: 5200 },
      }),
      16
    );
    expect(text('.c-score')).toContain('NEW BEST');
    expect(text('.c-fever')).toContain('5.2 s');
    expect(text('.c-combo')).toBe('x10');
    expect(text('.c-limit')).toBe('2.4 s');
    expect(text('.c-stage')).toContain('Last level');
    expect(root.querySelector('.c-shield.is-held')).not.toBeNull();
  });

  it('says why a run does not count', () => {
    ui.showGameOver({ ...overData, suspicion: 'speed' });
    expect(text('.c-over__verdict')).toBe('This run does not count.');
    expect(text('.c-over__cheer')).toContain('faster than a person');
  });

  it('shows the right hint', () => {
    ui.update(state({ phase: 'ready', elapsedMs: 0 }), 16);
    expect(text('.c-hint')).toBe('Click the circle to start');
    ui.update(state({ phase: 'ready' }), 16);
    expect(text('.c-hint')).toBe('Click the circle to continue');
    ui.update(state(), 16);
    expect(root.querySelector('.c-hint.is-shown')).toBeNull();
  });

  it('takes every event', () => {
    for (const event of events) {
      expect(() => ui.handleEvent(event)).not.toThrow();
    }
    expect(root.style.getPropertyValue('--accent')).toBe(
      getStage(3).palette.accent
    );
  });

  it('shows banners one after another', () => {
    ui.handleEvent({ type: 'stageUp', stageIndex: 3, stage: getStage(3) });
    ui.handleEvent({ type: 'feverStarted', durationMs: 6000 });
    expect(text('.c-banners')).toBe('LEVEL 4Bamboo Panda');
    vi.advanceTimersByTime(800);
    expect(text('.c-banners')).toBe('FEVER!Double points');
    vi.advanceTimersByTime(1200);
    expect(text('.c-banners')).toBe('');
  });

  it('pauses and mutes with buttons and keys', () => {
    click('Pause');
    press('Escape');
    press('p');
    expect(handlers.onPause).toHaveBeenCalledTimes(3);
    click('Mute');
    expect(handlers.onSettingsChange).toHaveBeenLastCalledWith({
      ...settings,
      muted: true,
    });
    press('m');
    expect(handlers.onSettingsChange).toHaveBeenLastCalledWith(settings);
  });

  it('does not pause a run that has ended', () => {
    ui.handleEvent({ type: 'gameOver', summary, circle });
    press('Escape');
    expect(handlers.onPause).not.toHaveBeenCalled();
  });

  it('gives sensible insets without a layout', () => {
    const { top, bottom, left, right } = ui.getPlayfieldInsets();
    expect(top).toBeGreaterThan(60);
    expect(bottom).toBeGreaterThan(20);
    expect([left, right]).toEqual([0, 0]);
  });
});

describe('pause', () => {
  beforeEach(() => {
    ui.showGame();
    ui.showPaused();
  });

  it('calls the handlers', () => {
    click('Resume');
    press(' ');
    press('Escape');
    expect(handlers.onResume).toHaveBeenCalledTimes(3);
    click('Restart');
    expect(handlers.onPlay).toHaveBeenCalledTimes(1);
    click('Quit to menu');
    expect(handlers.onQuitToMenu).toHaveBeenCalledTimes(1);
  });

  it('sends complete settings for each change', () => {
    click('Settings');
    const slider = root.querySelector<HTMLInputElement>('input[type=range]')!;
    slider.value = '25';
    slider.dispatchEvent(new Event('input', { bubbles: true }));
    click('Reduced motion');
    expect(handlers.onSettingsChange.mock.calls).toEqual([
      [{ ...settings, sfxVolume: 0.25 }],
      [{ ...settings, sfxVolume: 0.25, reducedMotion: true }],
    ]);
    expect(root.classList.contains('c-ui--reduced')).toBe(true);
  });

  it('asks before it deletes the progress', () => {
    click('Settings');
    click('Reset progress');
    expect(handlers.onResetProgress).not.toHaveBeenCalled();
    click('Delete my progress');
    expect(handlers.onResetProgress).toHaveBeenCalledTimes(1);
  });
});

describe('game over', () => {
  beforeEach(() => {
    ui.showGame();
    ui.showGameOver(overData);
  });

  it('ignores presses for 600 ms', () => {
    click('Play again');
    click('Menu');
    press(' ');
    press('Enter');
    vi.advanceTimersByTime(590);
    press(' ');
    expect(handlers.onPlay).not.toHaveBeenCalled();
    expect(handlers.onQuitToMenu).not.toHaveBeenCalled();

    vi.advanceTimersByTime(20);
    click('Play again');
    press(' ');
    expect(handlers.onPlay).toHaveBeenCalledTimes(2);
    click('Menu');
    expect(handlers.onQuitToMenu).toHaveBeenCalledTimes(1);
  });

  it('counts up, moves the rank and shows the result', () => {
    vi.advanceTimersByTime(4000);
    const shown = text('.c-over');
    for (const part of [
      '112',
      'You were only 8 points away.',
      'Level 4: Bamboo Panda',
      `${formatNumber(getStage(4).minScore - summary.score)} points more for Moon Wolf.`,
      '+162 XP',
      'RANK UP!',
      'Rank 4',
      '2 / 100 XP',
      'Title c',
      '94%',
      '412 ms',
      '1 min 5 s',
      '0.74 s',
    ]) {
      expect(shown).toContain(part);
    }
    const sounds = handlers.onUiSound.mock.calls.map(([sound]) => sound);
    expect(sounds).toContain('tick');
    expect(sounds.filter(sound => sound === 'rankUp')).toHaveLength(1);
  });

  it('shows all new achievements, because no other place does', () => {
    const newAchievements = ['1', '2', '3', '4', '5', '6', '7', '8'].map(id =>
      achievement(id, true)
    );
    ui.showGameOver({ ...overData, newAchievements });
    expect(root.querySelectorAll('.c-over__achievement')).toHaveLength(8);
  });

  it('celebrates a new best score', () => {
    ui.showGameOver({ ...overData, isNewBest: true, previousBest: 100 });
    expect(text('.c-over')).toContain('NEW BEST!');
    expect(text('.c-over')).toContain('by 12 points');
  });
});

describe('destroy', () => {
  it('removes the DOM and the listeners', () => {
    ui.destroy();
    expect(root.childElementCount).toBe(0);
    expect(root.className).toBe('');
    press(' ');
    press('m');
    expect(handlers.onPlay).not.toHaveBeenCalled();
    expect(handlers.onSettingsChange).not.toHaveBeenCalled();
  });
});
