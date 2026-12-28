import { getStage } from '../core/stages';
import type { AchievementView, LifetimeStats } from '../meta/types';
import { createBar, el } from './dom';
import { formatDuration, formatNumber } from './format';
import { icon } from './icons';
import { createModal, type Modal } from './modal';
import { createStatGrid, type Stat } from './widgets';

export interface AchievementsPanel {
  modal: Modal;
  render(achievements: AchievementView[], lifetime: LifetimeStats): void;
}

export function countUnlocked(achievements: AchievementView[]): string {
  const unlocked = achievements.filter(item => item.unlocked).length;
  return `${unlocked} / ${achievements.length}`;
}

export function createAchievementsPanel(
  requestClose: () => void
): AchievementsPanel {
  const modal = createModal('Achievements', requestClose);
  modal.element.classList.add('c-modal--wide');
  return {
    modal,
    render(achievements, lifetime) {
      modal.body.replaceChildren(
        el(
          'p',
          'c-ach__count',
          el('strong', '', countUnlocked(achievements)),
          ' unlocked'
        ),
        el('ul', 'c-ach', ...achievements.map(achievementCard)),
        el('h3', 'c-heading', 'All your runs'),
        createStatGrid(lifetimeStats(lifetime))
      );
    },
  };
}

function achievementCard(item: AchievementView): HTMLElement {
  const { current, target } = item.progress;
  const text = el(
    'div',
    'c-ach__text',
    el('span', 'c-ach__title', item.title),
    el('span', 'c-ach__description', item.description)
  );
  if (!item.unlocked) {
    const bar = createBar('c-ach__bar');
    bar.set(target > 0 ? current / target : 0);
    text.append(
      el(
        'span',
        'c-ach__progress',
        bar.element,
        `${formatNumber(current)} / ${formatNumber(target)}`
      )
    );
  }
  const xp = el('span', 'c-ach__xp', `+${formatNumber(item.xp)} XP`);
  if (item.unlocked) xp.prepend(icon('check'));

  return el(
    'li',
    {
      class: `c-ach__item ${item.unlocked ? 'is-unlocked' : 'is-locked'}`,
      attrs: {
        'aria-label': `${item.title}, ${item.unlocked ? 'unlocked' : 'locked'}`,
      },
    },
    glyph(item),
    text,
    xp
  );
}

/** The round icon of an achievement. */
export function glyph(item: AchievementView): HTMLElement {
  return el(
    'span',
    { class: 'c-glyph', attrs: { 'aria-hidden': 'true' } },
    item.glyph
  );
}

function lifetimeStats(lifetime: LifetimeStats): Stat[] {
  const bonuses = Object.values(lifetime.bonusHits).reduce((a, b) => a + b, 0);
  return [
    ['Runs', formatNumber(lifetime.runs)],
    ['Total points', formatNumber(lifetime.totalScore)],
    ['Targets hit', formatNumber(lifetime.totalHits)],
    ['Time played', formatDuration(lifetime.totalPlayMs)],
    ['Best streak', formatNumber(lifetime.bestStreak)],
    ['Top multiplier', `x${Math.max(lifetime.bestMultiplier, 1)}`],
    ['Furthest stage', getStage(lifetime.bestStageIndex).name],
    ['Perfect hits', formatNumber(lifetime.perfects)],
    ['Last-moment hits', formatNumber(lifetime.clutches)],
    ['Bonus circles', formatNumber(bonuses)],
    ['Fevers', formatNumber(lifetime.fevers)],
    ['Shields used', formatNumber(lifetime.shieldsUsed)],
  ];
}
