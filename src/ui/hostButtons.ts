import type { HostInfo } from '../host/messages';
import { button } from './dom';

export interface HostButtons {
  /** Hidden until the page around the game says who it is. */
  ranking: HTMLButtonElement;
  leave: HTMLButtonElement;
  set(info: HostInfo): void;
}

export function createHostButtons(options: {
  onOpenRanking(): void;
  onLeave(): void;
}): HostButtons {
  const ranking = button('c-btn', options.onOpenRanking, 'Ranking');
  const leave = button('c-btn c-btn--quiet', options.onLeave);
  ranking.hidden = true;
  leave.hidden = true;
  return {
    ranking,
    leave,
    set({ name, hasRanking }) {
      ranking.hidden = !hasRanking;
      leave.hidden = false;
      leave.textContent = `Return to ${name}`;
    },
  };
}
