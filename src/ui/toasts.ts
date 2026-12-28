import type { AchievementView } from '../meta/types';
import { glyph } from './achievementsPanel';
import { el } from './dom';

const MAX_SHOWN = 3;
const SHOW_MS = 3500;
const EXIT_MS = 220;

export interface Toasts {
  element: HTMLElement;
  push(achievement: AchievementView): void;
  /** Removes the shown and the waiting toasts, for a screen that lists them itself. */
  clear(): void;
  destroy(): void;
}

/** At most three at a time. The others wait for a free place. */
export function createToasts(): Toasts {
  const element = el('div', { class: 'c-toasts', attrs: { role: 'status' } });
  const waiting: AchievementView[] = [];
  const timers = new Set<number>();

  const later = (ms: number, action: () => void): void => {
    const id = window.setTimeout(() => {
      timers.delete(id);
      action();
    }, ms);
    timers.add(id);
  };

  const stopTimers = (): void => {
    timers.forEach(id => window.clearTimeout(id));
    timers.clear();
  };

  function fill(): void {
    while (element.childElementCount < MAX_SHOWN) {
      const item = waiting.shift();
      if (!item) return;
      const node = el(
        'div',
        'c-toast',
        glyph(item),
        el(
          'span',
          'c-toast__text',
          el('span', 'c-toast__label', 'Achievement unlocked'),
          el('strong', 'c-toast__title', item.title)
        )
      );
      element.append(node);
      later(SHOW_MS, () => {
        node.classList.add('is-leaving');
        later(EXIT_MS, () => {
          node.remove();
          fill();
        });
      });
    }
  }

  return {
    element,
    push(achievement) {
      waiting.push(achievement);
      fill();
    },
    clear() {
      stopTimers();
      waiting.length = 0;
      element.replaceChildren();
    },
    destroy: stopTimers,
  };
}
