import { BONUS_COLORS, BONUS_LABELS, CONFIG } from '../core/config';
import { getStage } from '../core/stages';
import type { BonusKind } from '../core/types';
import type { HostInfo, LoginOffer } from '../host/messages';
import { countUnlocked } from './achievementsPanel';
import { button, el, pressWord } from './dom';
import { formatNumber, plural } from './format';
import { createHostButtons } from './hostButtons';
import { icon } from './icons';
import { createLoginOffer } from './loginOffer';
import { mobileHint } from './mobileHint';
import type { MenuData } from './types';
import { createRankCard, createStageTrack } from './widgets';

interface MenuOptions {
  onPlay(): void;
  onOpenAchievements(): void;
  onOpenSettings(): void;
  onOpenRanking(): void;
  onLogin(): void;
  onLeave(): void;
}

export interface Menu {
  element: HTMLElement;
  render(data: MenuData): void;
  setHost(info: HostInfo): void;
  setLogin(offer: LoginOffer | null): void;
}

const LEGEND_ORDER: readonly BonusKind[] = ['time', 'gold', 'freeze', 'shield'];

export function createMenu(options: MenuOptions): Menu {
  const press = pressWord();
  const best = el('div', 'c-best');
  const rank = createRankCard();
  const achievementCount = el('span', 'c-btn__count');
  const hostName = el('p', { class: 'c-hero__host', attrs: { hidden: '' } });
  const hostNote = el('p', { class: 'c-hero__note', attrs: { hidden: '' } });
  const hostButtons = createHostButtons(options);
  const loginOffer = createLoginOffer(options.onLogin);

  const hero = el(
    'header',
    'c-hero',
    el('div', 'c-hero__names', hostName, title()),
    el(
      'p',
      'c-hero__tagline',
      `${press} each circle before its time runs out.`
    ),
    button('c-play', options.onPlay, el('span', 'c-play__label', 'Play')),
    best,
    loginOffer.element,
    hostNote,
    ...mobileHint()
  );
  if (press === 'Click') {
    hero.append(
      el('p', 'c-hero__keys', 'Or press ', el('kbd', 'c-key', 'Space'))
    );
  }

  const side = el(
    'div',
    'c-menu__side',
    el('section', 'c-card', rank.element),
    el(
      'div',
      'c-menu__actions',
      button(
        'c-btn',
        options.onOpenAchievements,
        icon('trophy'),
        'Achievements',
        achievementCount
      ),
      button('c-btn', options.onOpenSettings, icon('settings'), 'Settings'),
      hostButtons.ranking,
      hostButtons.leave
    ),
    howToPlay(press)
  );

  return {
    element: el(
      'section',
      {
        class: 'c-screen c-menu',
        attrs: { 'aria-label': 'Menu', tabindex: '-1' },
      },
      el('div', 'c-screen__inner c-split', hero, side)
    ),
    render(data) {
      rank.set(data.rank);
      achievementCount.textContent = countUnlocked(data.achievements);
      renderBest(best, data);
    },
    setLogin: loginOffer.set,
    setHost(info) {
      hostName.hidden = false;
      hostName.textContent = info.name;
      hostNote.hidden = info.note === '';
      hostNote.textContent = info.note;
      hostButtons.set(info);
      loginOffer.set(info.login);
    },
  };
}

function renderBest(host: HTMLElement, data: MenuData): void {
  if (data.bestScore <= 0) {
    host.replaceChildren(
      el('span', 'c-best__label', 'Set your first best score')
    );
    return;
  }
  const reached = data.lifetime.bestStageIndex;
  host.replaceChildren(
    el('span', 'c-best__label', icon('crown'), 'Best score'),
    el('strong', 'c-best__value', formatNumber(data.bestScore)),
    createStageTrack(reached),
    el(
      'span',
      'c-best__stage',
      `Furthest level: ${reached + 1}, ${getStage(reached).name}`
    )
  );
}

/** Each letter is its own element, so that they can move one after another. */
function title(): HTMLElement {
  const letters = [...'CIRCLES'].map((letter, index) => {
    const span = el(
      'span',
      { class: 'c-title__letter', attrs: { 'aria-hidden': 'true' } },
      letter
    );
    span.style.setProperty('--i', String(index));
    return span;
  });
  return el(
    'h1',
    { class: 'c-title', attrs: { 'aria-label': 'CIRCLES' } },
    ...letters
  );
}

function howToPlay(press: 'Tap' | 'Click'): HTMLElement {
  const rules = [
    `${press} the glowing circle before its ring runs out.`,
    `You start with ${plural(CONFIG.timer.startLimitMs / 1000, 'second')}. The time gets shorter as you play.`,
    'Fast hits and long streaks give more points.',
    `A ${press.toLowerCase()} on empty space ends your streak.`,
  ];
  const legend = LEGEND_ORDER.map(kind => {
    const disc = el('span', {
      class: 'c-legend__disc',
      attrs: { 'aria-hidden': 'true' },
    });
    disc.style.setProperty('--disc', BONUS_COLORS[kind]);
    const { name, effect } = BONUS_LABELS[kind];
    return el(
      'li',
      'c-legend__item',
      disc,
      el(
        'span',
        'c-legend__text',
        el('strong', 'c-legend__name', name),
        ' ',
        effect
      )
    );
  });
  return el(
    'section',
    'c-card',
    el('h2', 'c-heading', 'How to play'),
    el('ul', 'c-rules', ...rules.map(rule => el('li', '', rule))),
    el('h3', 'c-heading c-heading--small', 'Bonus circles'),
    el('ul', 'c-legend', ...legend)
  );
}
