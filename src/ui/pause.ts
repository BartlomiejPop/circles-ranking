import { button, el } from './dom';

interface PauseOptions {
  onResume(): void;
  onRestart(): void;
  onOpenSettings(): void;
  onQuit(): void;
  leave: HTMLElement;
}

export function createPause(options: PauseOptions): HTMLElement {
  return el(
    'section',
    {
      class: 'c-screen c-pause',
      attrs: { 'aria-label': 'Paused', tabindex: '-1' },
    },
    el(
      'div',
      'c-screen__inner c-pause__panel c-card',
      el('h2', 'c-pause__title', 'Paused'),
      button('c-btn c-btn--primary', options.onResume, 'Resume'),
      button('c-btn', options.onRestart, 'Restart'),
      button('c-btn', options.onOpenSettings, 'Settings'),
      button('c-btn c-btn--quiet', options.onQuit, 'Quit to menu'),
      options.leave
    )
  );
}
