import { CONFIG } from '../core/config';
import type { GameEvent } from '../core/types';
import { el } from './dom';
import { plural } from './format';

type Tone = 'accent' | 'gold' | 'fever' | 'ice' | 'shield' | 'quiet';

export interface Banner {
  /** A waiting banner gives its place to a newer one with the same key. */
  key: string;
  title: string;
  text?: string;
  tone: Tone;
}

const HOLD_MS = 1000;
/** Used when more banners wait. */
const SHORT_HOLD_MS = 600;
const EXIT_MS = 150;
const MAX_WAITING = 3;
const LOST_STREAK_MIN = 10;
const TOP_MULTIPLIER = CONFIG.scoring.multiplierThresholds.length;
const FEVER_TEXT =
  CONFIG.scoring.feverMultiplier === 2
    ? 'Double points'
    : `Points x${CONFIG.scoring.feverMultiplier}`;

/** The banner for a game event, or `null` for no banner. */
export function bannerFor(event: GameEvent): Banner | null {
  switch (event.type) {
    case 'stageUp':
      return {
        key: 'stage',
        title: `STAGE ${event.stageIndex + 1}`,
        text: event.stage.name,
        tone: 'accent',
      };
    case 'multiplierChanged':
      if (event.to <= event.from) return null;
      return {
        key: 'multiplier',
        title: `x${event.to} MULTIPLIER`,
        tone: event.to >= TOP_MULTIPLIER ? 'gold' : 'accent',
      };
    case 'feverStarted':
      return {
        key: 'fever',
        title: 'FEVER!',
        text: FEVER_TEXT,
        tone: 'fever',
      };
    case 'newBest':
      return { key: 'best', title: 'NEW BEST!', tone: 'gold' };
    case 'milestone':
      return {
        key: 'milestone',
        title: `${event.score} POINTS`,
        tone: 'accent',
      };
    case 'freezeStarted':
      return { key: 'freeze', title: 'FREEZE', tone: 'ice' };
    case 'shieldGained':
      return { key: 'shield', title: 'SHIELD READY', tone: 'shield' };
    case 'shieldBroken':
      return { key: 'shield', title: 'SHIELD USED', tone: 'shield' };
    case 'misclick':
      if (event.lostStreak < LOST_STREAK_MIN) return null;
      return {
        key: 'streak',
        title: 'Streak lost',
        text: plural(event.lostStreak, 'hit'),
        tone: 'quiet',
      };
    default:
      return null;
  }
}

export interface Banners {
  element: HTMLElement;
  push(banner: Banner): void;
  clear(): void;
}

/** Shows one banner at a time. */
export function createBanners(): Banners {
  const element = el('div', {
    class: 'c-banners',
    attrs: { 'aria-live': 'polite' },
  });
  let waiting: Banner[] = [];
  let shownAt: number | null = null;
  let timer = 0;

  const holdFor = (ms: number): void => {
    window.clearTimeout(timer);
    timer = window.setTimeout(leave, Math.max(ms, 0));
  };

  function next(): void {
    element.replaceChildren();
    shownAt = null;
    const banner = waiting.shift();
    if (!banner) return;
    const node = el(
      'div',
      'c-banner',
      el('strong', 'c-banner__title', banner.title)
    );
    node.dataset.tone = banner.tone;
    if (banner.text) node.append(el('span', 'c-banner__text', banner.text));
    element.append(node);
    shownAt = performance.now();
    holdFor(waiting.length > 0 ? SHORT_HOLD_MS : HOLD_MS);
  }

  function leave(): void {
    element.firstElementChild?.classList.add('is-leaving');
    shownAt = null;
    timer = window.setTimeout(next, EXIT_MS);
  }

  return {
    element,
    push(banner) {
      waiting = waiting.filter(item => item.key !== banner.key);
      waiting.push(banner);
      if (waiting.length > MAX_WAITING) waiting.shift();
      if (!element.firstElementChild) {
        next();
      } else if (shownAt !== null) {
        holdFor(SHORT_HOLD_MS - (performance.now() - shownAt));
      }
    },
    clear() {
      window.clearTimeout(timer);
      waiting = [];
      shownAt = null;
      element.replaceChildren();
    },
  };
}
