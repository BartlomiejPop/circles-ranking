import { button, el } from './dom';
import { icon } from './icons';

export interface Modal {
  element: HTMLElement;
  body: HTMLElement;
  open(): void;
  /**
   * Also gives the focus back to the control that opened the modal, or to
   * `fallback`: Safari does not focus a button on a click.
   */
  close(fallback?: HTMLElement): void;
}

const FOCUSABLE = 'button:not([disabled]), input:not([disabled])';

let nextId = 0;

/** `requestClose` runs for the close button and for a press on the backdrop. */
export function createModal(title: string, requestClose: () => void): Modal {
  const headingId = `c-modal-title-${nextId++}`;
  const body = el('div', 'c-modal__body');
  const panel = el(
    'div',
    {
      class: 'c-modal__panel',
      attrs: {
        role: 'dialog',
        'aria-modal': 'true',
        'aria-labelledby': headingId,
        tabindex: '-1',
      },
    },
    el(
      'header',
      'c-modal__head',
      el('h2', { class: 'c-modal__title', attrs: { id: headingId } }, title),
      button(
        { class: 'c-icon-btn', attrs: { 'aria-label': 'Close' } },
        requestClose,
        icon('close')
      )
    ),
    body
  );
  const element = el('div', { class: 'c-modal', attrs: { inert: '' } }, panel);

  element.addEventListener('click', event => {
    if (event.target === element) requestClose();
  });

  // The rest of the UI is inert. This keeps Tab from leaving the page too.
  element.addEventListener('keydown', event => {
    if (event.key !== 'Tab') return;
    const items = [...panel.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
      item => item.closest('[hidden]') === null
    );
    const first = items[0];
    const last = items[items.length - 1];
    if (!first || !last) return;
    const active = document.activeElement;
    if (event.shiftKey && (active === first || active === panel)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  });

  let opener: Element | null = null;

  return {
    element,
    body,
    open() {
      opener = document.activeElement;
      element.removeAttribute('inert');
      element.classList.add('is-active');
      body.scrollTop = 0;
      panel.focus({ preventScroll: true });
    },
    close(fallback) {
      element.setAttribute('inert', '');
      element.classList.remove('is-active');
      const target =
        opener instanceof HTMLElement && opener !== document.body
          ? opener
          : fallback;
      target?.focus({ preventScroll: true });
      opener = null;
    },
  };
}
