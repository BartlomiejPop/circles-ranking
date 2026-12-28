import { FONTS } from '../core/config';
import { getStage, type StagePalette } from '../core/stages';
import type { GameEvent } from '../core/types';
import type { Settings } from '../meta/types';
import { createAchievementsPanel } from './achievementsPanel';
import { bannerFor, createBanners } from './banners';
import { matchesMedia } from './dom';
import { createGameOver } from './gameOver';
import { createHostButtons } from './hostButtons';
import { createHud } from './hud';
import { createMenu } from './menu';
import type { Modal } from './modal';
import { REDUCED_CLASS } from './motion';
import { createPause } from './pause';
import { createSettingsPanel } from './settingsPanel';
import type { CreateUi, UiScreen } from './types';
import './ui.css';
import './hud.css';
import './screens.css';
import './panels.css';
import './feedback.css';

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

export const createUi: CreateUi = (root, handlers, initialSettings) => {
  let settings: Settings = { ...initialSettings };
  let screen: UiScreen = 'menu';
  let hasShown = false;
  /** False between the end of a run and the game over screen. */
  let runIsLive = false;
  let openModal: Modal | null = null;

  const play = (): void => {
    handlers.onUiSound('click');
    handlers.onPlay();
  };
  const pause = (): void => {
    if (!runIsLive) return;
    handlers.onUiSound('click');
    handlers.onPause();
  };
  const resume = (): void => {
    handlers.onUiSound('click');
    handlers.onResume();
  };
  const quit = (): void => {
    handlers.onUiSound('click');
    handlers.onQuitToMenu();
  };
  const leave = (): void => {
    handlers.onUiSound('click');
    handlers.onLeave();
  };
  const openRanking = (): void => {
    handlers.onUiSound('open');
    handlers.onOpenRanking();
  };
  const login = (): void => {
    handlers.onUiSound('click');
    handlers.onLogin();
  };
  const toggleMute = (): void => {
    changeSettings({ muted: !settings.muted });
    handlers.onUiSound('toggle');
  };
  const requestCloseModal = (): void => {
    handlers.onUiSound('close');
    closeModal();
  };
  const openSettings = (): void => {
    handlers.onUiSound('open');
    showModal(settingsPanel.modal, settingsPanel.open);
  };

  const banners = createBanners();
  const hud = createHud(banners.element, {
    onPause: pause,
    onToggleMute: toggleMute,
  });
  const menu = createMenu({
    onPlay: play,
    onLeave: leave,
    onOpenRanking: openRanking,
    onLogin: login,
    onOpenSettings: openSettings,
    onOpenAchievements() {
      handlers.onUiSound('open');
      showModal(achievementsPanel.modal, achievementsPanel.modal.open);
    },
  });
  const pauseButtons = createHostButtons({
    onLeave: leave,
    onOpenRanking: openRanking,
  });
  const pauseScreen = createPause({
    onResume: resume,
    onRestart: play,
    onOpenSettings: openSettings,
    onQuit: quit,
    leave: pauseButtons.leave,
  });
  const gameOver = createGameOver({
    onPlayAgain: play,
    onMenu: quit,
    onLeave: leave,
    onOpenRanking: openRanking,
    onLogin: login,
    onSound: handlers.onUiSound,
    onRankingArea: handlers.onRankingArea,
    onShare: handlers.onShare,
  });
  const achievementsPanel = createAchievementsPanel(requestCloseModal);
  const settingsPanel = createSettingsPanel({
    onChange: changeSettings,
    onReset: handlers.onResetProgress,
    onSound: handlers.onUiSound,
    requestClose: requestCloseModal,
  });

  const overlays: Partial<Record<UiScreen, HTMLElement>> = {
    menu: menu.element,
    paused: pauseScreen,
    over: gameOver.element,
  };

  function syncScreens(): void {
    const hudShows = screen === 'game' || screen === 'paused';
    hud.element.classList.toggle('is-active', hudShows);
    hud.element.toggleAttribute('inert', screen !== 'game');
    for (const [name, element] of Object.entries(overlays)) {
      const active = name === screen;
      element.classList.toggle('is-active', active);
      element.toggleAttribute('inert', !active || openModal !== null);
    }
  }

  function setScreen(next: UiScreen): void {
    if (hasShown && next === screen) return;
    closeModal();
    if (screen === 'over') gameOver.hide();
    screen = next;
    syncScreens();

    const overlay = overlays[next];
    if (overlay) {
      overlay.scrollTop = 0;
      // The focus goes to the screen, not to a button: then Space and Enter
      // mean "the primary action", and Tab starts at the first control.
      if (hasShown) overlay.focus({ preventScroll: true });
    } else if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    hasShown = true;
  }

  function showModal(modal: Modal, open: () => void): void {
    openModal = modal;
    open();
    syncScreens();
  }

  function closeModal(): void {
    const modal = openModal;
    if (!modal) return;
    openModal = null;
    // The opener must not be inert when it gets the focus back.
    syncScreens();
    modal.close(overlays[screen]);
  }

  function setTheme(palette: StagePalette): void {
    root.style.setProperty('--accent', palette.accent);
    root.style.setProperty('--accent-alt', palette.accentAlt);
    root.style.setProperty('--bg-top', palette.bgTop);
    root.style.setProperty('--bg-bottom', palette.bgBottom);
  }

  function applySettings(): void {
    root.classList.toggle(
      REDUCED_CLASS,
      settings.reducedMotion || matchesMedia(REDUCED_MOTION_QUERY)
    );
    hud.setMuted(settings.muted);
    settingsPanel.sync(settings);
  }

  function changeSettings(patch: Partial<Settings>): void {
    settings = { ...settings, ...patch };
    applySettings();
    handlers.onSettingsChange({ ...settings });
  }

  function primaryAction(): void {
    if (screen === 'menu') play();
    else if (screen === 'paused') resume();
    else if (screen === 'over') gameOver.playAgain();
  }

  function onKeyDown(event: KeyboardEvent): void {
    if (event.repeat || event.defaultPrevented) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;

    const key = event.key.toLowerCase();
    if (key === 'm') {
      toggleMute();
    } else if (key === 'escape' && openModal) {
      requestCloseModal();
    } else if (openModal) {
      return;
    } else if (key === 'escape' || key === 'p') {
      if (screen === 'game') pause();
      else if (screen === 'paused') resume();
      else return;
    } else if (key === ' ' || key === 'enter') {
      // A focused control handles these keys itself.
      if (isControl(event.target)) return;
      primaryAction();
    } else {
      return;
    }
    event.preventDefault();
  }

  function handleEvent(event: GameEvent): void {
    if (event.type === 'runStarted') {
      runIsLive = true;
      setTheme(getStage(0).palette);
      banners.clear();
    } else if (event.type === 'stageUp') {
      setTheme(event.stage.palette);
    } else if (event.type === 'paused') {
      banners.clear();
    } else if (event.type === 'gameOver' || event.type === 'runAborted') {
      runIsLive = false;
      banners.clear();
    }
    const banner = bannerFor(event);
    if (banner) banners.push(banner);
  }

  const motionQuery =
    typeof window.matchMedia === 'function'
      ? window.matchMedia(REDUCED_MOTION_QUERY)
      : null;

  root.classList.add('c-ui');
  root.style.setProperty('--font-display', FONTS.display);
  root.style.setProperty('--font-body', FONTS.body);
  setTheme(getStage(0).palette);
  root.append(
    hud.element,
    menu.element,
    pauseScreen,
    gameOver.element,
    achievementsPanel.modal.element,
    settingsPanel.modal.element
  );
  applySettings();
  window.addEventListener('keydown', onKeyDown);
  motionQuery?.addEventListener('change', applySettings);

  return {
    get screen() {
      return screen;
    },
    showMenu(data) {
      settings = { ...data.settings };
      applySettings();
      menu.render(data);
      achievementsPanel.render(data.achievements, data.lifetime);
      setTheme(getStage(0).palette);
      setScreen('menu');
    },
    showGame() {
      runIsLive = true;
      setScreen('game');
    },
    showPaused() {
      setScreen('paused');
    },
    showGameOver(data) {
      runIsLive = false;
      setScreen('over');
      gameOver.show(data);
    },
    showRanking: gameOver.showRanking,
    setHost(info) {
      menu.setHost(info);
      pauseButtons.set(info);
      gameOver.setHost(info);
    },
    setLogin(offer) {
      menu.setLogin(offer);
      gameOver.setLogin(offer);
    },
    update(state) {
      if (screen === 'game') hud.update(state);
    },
    handleEvent,
    getPlayfieldInsets: hud.insets,
    destroy() {
      window.removeEventListener('keydown', onKeyDown);
      motionQuery?.removeEventListener('change', applySettings);
      banners.clear();
      gameOver.hide();
      root.replaceChildren();
      root.classList.remove('c-ui', REDUCED_CLASS);
      root.removeAttribute('style');
    },
  };
};

function isControl(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest('button, input') !== null;
}
