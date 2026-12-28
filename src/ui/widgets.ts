/** Parts that more than one screen uses. */
import { STAGES } from '../core/stages';
import type { RankInfo } from '../meta/types';
import { createBar, el } from './dom';
import { formatNumber } from './format';

export interface RankCard {
  element: HTMLElement;
  set(rank: RankInfo): void;
  /** Only the level and the bar, for the animation after a run. */
  setLevel(level: number, progress: number): void;
}

export function createRankCard(): RankCard {
  const level = el('span', 'c-rank__level');
  const title = el('span', 'c-rank__title');
  const xp = el('span', 'c-rank__xp');
  const bar = createBar('c-rank__bar');

  const setLevel = (value: number, progress: number): void => {
    level.textContent = String(value);
    bar.set(progress);
  };

  return {
    element: el(
      'div',
      'c-rank',
      el('div', 'c-rank__badge', el('span', 'c-rank__label', 'Level'), level),
      el('div', 'c-rank__body', title, bar.element, xp)
    ),
    setLevel,
    set(rank) {
      setLevel(rank.level, rank.progress);
      title.textContent = rank.title;
      xp.textContent = `${formatNumber(rank.xpIntoLevel)} / ${formatNumber(rank.xpForLevel)} XP`;
    },
  };
}

/** One dot for each stage, in the colour of the stage. Lit up to `reached`. */
export function createStageTrack(reached: number): HTMLElement {
  const track = el('div', {
    class: 'c-track',
    attrs: { 'aria-hidden': 'true' },
  });
  for (const stage of STAGES) {
    const dot = el('span', 'c-track__dot');
    dot.style.setProperty('--dot', stage.palette.accent);
    dot.classList.toggle('is-lit', stage.index <= reached);
    dot.classList.toggle('is-last', stage.index === reached);
    track.append(dot);
  }
  return track;
}

export type Stat = readonly [label: string, value: string];

export function createStatGrid(stats: readonly Stat[]): HTMLElement {
  return el(
    'dl',
    'c-stats',
    ...stats.map(([label, value]) =>
      el(
        'div',
        'c-stats__item',
        el('dt', 'c-stats__label', label),
        el('dd', 'c-stats__value', value)
      )
    )
  );
}
