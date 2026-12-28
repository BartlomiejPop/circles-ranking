/**
 * Joins the modules: the game core, the canvas, the sound, the UI and the
 * saved progress. Each module knows only its own contract; this file is the
 * one place that knows them all.
 */
import { createAudio } from './audio/audio';
import { createGame } from './core/game';
import { getStage } from './core/stages';
import type { GameEvent, GameEventType } from './core/types';
import {
  applyRun,
  createSaveStore,
  defaultSave,
  defaultSettings,
  findNewAchievements,
  getRank,
  listAchievements,
  unlockAchievements,
} from './meta';
import {
  cancelFrame,
  clockNow,
  createFairSeed,
  requestFrame,
} from './fairplay/natives';
import { createRunJudge } from './fairplay/runJudge';
import type {
  AchievementView,
  RankInfo,
  SaveData,
  Settings,
} from './meta/types';
import { connectHost } from './host/hostLink';
import type { HostRun } from './host/messages';
import { readSiteLogin } from './host/siteLogin';
import { createBackground } from './render/background';
import { createRenderer } from './render/renderer';
import type { RenderOptions } from './render/types';
import { createRunDriver, MAX_STEP_MS } from './replay/runDriver';
import type { GameOverData, MenuData, UiHandlers } from './ui/types';
import { createUi } from './ui/ui';

/** Time for the end of the run on the canvas, before the result shows. */
const GAME_OVER_DELAY_MS = 1100;
/** After these events an achievement can be new. */
const ACHIEVEMENT_CHECK_EVENTS: ReadonlySet<GameEventType> = new Set([
  'circleHit',
  'stageUp',
  'feverStarted',
  'shieldBroken',
]);

export interface App {
  destroy(): void;
}

export function createApp(canvas: HTMLCanvasElement, uiRoot: HTMLElement): App {
  const store = createSaveStore();
  let save = withBrowserDefaults(store.load());

  const game = createGame();
  // Only the browser of a test or a bot sets this.
  const judge = createRunJudge({ automated: navigator.webdriver === true });
  const run = createRunDriver(game, judge);
  // The answer of the page comes later, when the UI is there.
  const host = connectHost(info => ui.setHost(info));
  const siteLogin = host ? null : readSiteLogin();
  /** The run ID of the host. `null` for a run without the ranking. */
  let rankedRunId: string | null = null;
  const background = createBackground(renderOptions(save.settings));
  const renderer = createRenderer(
    canvas,
    background,
    renderOptions(save.settings)
  );
  const audio = createAudio(save.settings);

  /** The state of the player at the start of the run, for the result screen. */
  let rankAtRunStart: RankInfo = getRank(save.totalXp);
  let xpAtRunStart = save.totalXp;
  let runAchievements: AchievementView[] = [];
  let gameOverTimer: ReturnType<typeof setTimeout> | undefined;

  const handlers: UiHandlers = {
    onPlay: startRun,
    onPause: pauseRun,
    onResume: resumeRun,
    onQuitToMenu: quitToMenu,
    onLeave() {
      // First, so that the page gets the run before the request to leave.
      quitToMenu();
      host?.leave();
    },
    onOpenRanking: () => host?.openRanking(),
    onLogin() {
      if (host) host.login();
      else if (siteLogin) window.location.assign(siteLogin.address);
    },
    onRankingArea: area => host?.showRankingArea(area),
    onShare: result => host?.share(result),
    onSettingsChange: applySettings,
    onResetProgress: resetProgress,
    onUiSound: sound => audio.playUi(sound),
  };
  const ui = createUi(uiRoot, handlers, save.settings);

  // ---- Runs ---------------------------------------------------------------

  /** The screen stays as it is until the host answers. */
  function startRun(): void {
    // The browser allows sound only in the press itself.
    audio.unlock();
    if (host) host.requestRun(beginRun);
    else beginRun(null);
  }

  function beginRun(hostRun: HostRun | null): void {
    clearTimeout(gameOverTimer);
    keepLiveRun();
    rankedRunId = hostRun?.runId ?? null;
    ui.showRanking(null);
    rankAtRunStart = getRank(save.totalXp);
    xpAtRunStart = save.totalXp;
    runAchievements = [];
    ui.showGame();
    layout();
    const seed = hostRun?.seed ?? createFairSeed();
    run.start({ seed, bestScore: save.bestScore }, clockNow());
  }

  function pauseRun(): void {
    const { phase } = game.state;
    if (phase !== 'ready' && phase !== 'playing') return;
    run.pause();
    ui.showPaused();
  }

  function resumeRun(): void {
    if (game.state.phase !== 'paused') return;
    host?.cancelRequest();
    audio.unlock();
    ui.showGame();
    layout();
    run.resume(clockNow());
  }

  function quitToMenu(): void {
    endRunNow();
    ui.showMenu(menuData());
  }

  /** Ends a run without the result screen. */
  function endRunNow(): void {
    host?.cancelRequest();
    clearTimeout(gameOverTimer);
    keepLiveRun();
    if (game.state.phase !== 'idle') game.abort();
  }

  /**
   * Saves a run that the player leaves before its end (Quit or Restart).
   * Its achievements are saved in the run, so its best score and XP must
   * count too.
   */
  function keepLiveRun(): void {
    const { phase } = game.state;
    if (phase === 'idle' || phase === 'over') return;
    const summary = game.summary();
    if (summary.hits === 0 || judge.suspicion) return;
    save = applyRun(save, summary).save;
    store.save(save);
    sendRankedRun();
  }

  /** The host checks the run. The result shows only on its own result screen. */
  function sendRankedRun(): void {
    const runId = rankedRunId;
    if (!host || runId === null) return;
    const record = run.record();
    if (!record) {
      ui.showRanking({ accepted: false, reason: 'The run is too long.' });
      return;
    }
    ui.showRanking('checking');
    host.sendRun(runId, record, result => {
      if (runId === rankedRunId) ui.showRanking(result ?? 'silent');
    });
  }

  function finishRun(event: Extract<GameEvent, { type: 'gameOver' }>): void {
    const { suspicion } = judge;
    const result = suspicion
      ? {
          save,
          isNewBest: false,
          previousBest: save.bestScore,
          newAchievements: [],
        }
      : applyRun(save, event.summary);
    save = result.save;
    store.save(save);
    if (!suspicion) sendRankedRun();

    const data: GameOverData = {
      summary: event.summary,
      stage: getStage(event.summary.stageIndex),
      isNewBest: result.isNewBest,
      previousBest: result.previousBest,
      bestScore: save.bestScore,
      xpGained: save.totalXp - xpAtRunStart,
      rankBefore: rankAtRunStart,
      rankAfter: getRank(save.totalXp),
      newAchievements: uniqueById([
        ...runAchievements,
        ...result.newAchievements,
      ]),
      suspicion,
    };
    clearTimeout(gameOverTimer);
    gameOverTimer = setTimeout(() => ui.showGameOver(data), GAME_OVER_DELAY_MS);
  }

  /**
   * Saves at once what the run earned so far, so that a closed page does not
   * lose it. The player sees it on the result screen: during the run it would
   * cover the playfield of a phone.
   */
  function checkAchievements(): void {
    if (judge.suspicion) return;
    const earned = findNewAchievements(save, game.summary());
    if (earned.length === 0) return;
    save = unlockAchievements(
      save,
      earned.map(achievement => achievement.id)
    );
    store.save(save);
    runAchievements.push(...earned);
  }

  // ---- Events -------------------------------------------------------------

  const stopListening = game.on(event => {
    judge.handleEvent(event);
    guard(() => renderer.handleEvent(event));
    guard(() => audio.handleEvent(event));
    guard(() => ui.handleEvent(event));
    if (ACHIEVEMENT_CHECK_EVENTS.has(event.type)) guard(checkAchievements);
    if (event.type === 'gameOver') finishRun(event);
  });

  // ---- Settings and progress ---------------------------------------------

  function applySettings(settings: Settings): void {
    save = { ...save, settings };
    store.save(save);
    audio.setSettings(settings);
    renderer.setOptions(renderOptions(settings));
  }

  function resetProgress(): void {
    // The Settings of a pause can call this: the run must end without a save.
    clearTimeout(gameOverTimer);
    host?.cancelRequest();
    if (game.state.phase !== 'idle') game.abort();
    store.clear();
    save = { ...defaultSave(), settings: save.settings };
    store.save(save);
    ui.showMenu(menuData());
  }

  function menuData(): MenuData {
    return {
      bestScore: save.bestScore,
      rank: getRank(save.totalXp),
      achievements: listAchievements(save),
      lifetime: save.lifetime,
      settings: save.settings,
    };
  }

  // ---- Size ---------------------------------------------------------------

  function layout(): void {
    const { width, height } = renderer.resize();
    const insets = ui.getPlayfieldInsets();
    renderer.setInsets(insets);
    run.resize({ width, height, insets });
  }

  // ---- Clock --------------------------------------------------------------

  let lastFrameAt = clockNow();
  let frameId = 0;

  function frame(now: number): void {
    frameId = requestFrame(frame);
    const frameDt = Math.min(Math.max(now - lastFrameAt, 0), MAX_STEP_MS);
    lastFrameAt = now;
    run.advanceTo(now);
    const { state } = game;
    guard(() => renderer.render(state, frameDt));
    guard(() => ui.update(state, frameDt));
    guard(() => audio.update(state, frameDt));
  }

  // ---- Input --------------------------------------------------------------

  function onPointerDown(event: PointerEvent): void {
    // Code in the console makes events too, but it cannot make a real press.
    if (!event.isTrusted) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    event.preventDefault();
    audio.unlock();
    const { phase } = game.state;
    if (phase !== 'ready' && phase !== 'playing') return;
    const rect = canvas.getBoundingClientRect();
    // The step before the press gives the hit its exact time.
    run.press(event.clientX - rect.left, event.clientY - rect.top, clockNow());
  }

  function onFirstGesture(): void {
    audio.unlock();
  }

  function onVisibilityChange(): void {
    if (document.hidden) {
      pauseRun();
      audio.suspend();
    } else {
      audio.resume();
    }
  }

  function onWindowBlur(): void {
    if (game.state.phase === 'playing') pauseRun();
  }

  function preventDefault(event: Event): void {
    event.preventDefault();
  }

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('contextmenu', preventDefault);
  window.addEventListener('pointerdown', onFirstGesture, { capture: true });
  // A touch counts as a user action for audio only when the finger lifts.
  window.addEventListener('pointerup', onFirstGesture, { capture: true });
  window.addEventListener('keydown', onFirstGesture, { capture: true });
  window.addEventListener('resize', layout);
  window.addEventListener('blur', onWindowBlur);
  document.addEventListener('visibilitychange', onVisibilityChange);

  // ---- Start --------------------------------------------------------------

  layout();
  ui.setLogin(siteLogin);
  ui.showMenu(menuData());
  layout();
  frameId = requestFrame(frame);

  if (import.meta.env.DEV) {
    // For tests by hand in the browser console.
    Object.assign(window, { __circles: { game, run, ui, audio, renderer } });
  }

  return {
    destroy() {
      cancelFrame(frameId);
      clearTimeout(gameOverTimer);
      stopListening();
      host?.destroy();
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('contextmenu', preventDefault);
      window.removeEventListener('pointerdown', onFirstGesture, {
        capture: true,
      });
      window.removeEventListener('pointerup', onFirstGesture, {
        capture: true,
      });
      window.removeEventListener('keydown', onFirstGesture, { capture: true });
      window.removeEventListener('resize', layout);
      window.removeEventListener('blur', onWindowBlur);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      ui.destroy();
      renderer.destroy();
      audio.destroy();
    },
  };
}

function renderOptions(settings: Settings): RenderOptions {
  return {
    reducedMotion: settings.reducedMotion,
    screenShake: settings.screenShake,
  };
}

/**
 * A player who never played and never changed a setting gets "reduced
 * motion" from the browser.
 */
function withBrowserDefaults(save: SaveData): SaveData {
  const untouched =
    save.lifetime.runs === 0 &&
    JSON.stringify(save.settings) === JSON.stringify(defaultSettings());
  const prefersReducedMotion =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!untouched || !prefersReducedMotion) return save;
  return { ...save, settings: { ...save.settings, reducedMotion: true } };
}

function uniqueById(achievements: AchievementView[]): AchievementView[] {
  const seen = new Set<string>();
  return achievements.filter(achievement => {
    if (seen.has(achievement.id)) return false;
    seen.add(achievement.id);
    return true;
  });
}

/** One failing module must not stop the frame or the other modules. */
function guard(action: () => void): void {
  try {
    action();
  } catch (error) {
    console.error(error);
  }
}
