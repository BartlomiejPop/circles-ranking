import type { HostInfo } from '../host/messages';
import { button, el } from './dom';

export interface LoginOfferView {
  /** Hidden until the page around the game offers a login. */
  element: HTMLElement;
  set(info: HostInfo): void;
}

export function createLoginOffer(onLogin: () => void): LoginOfferView {
  const note = el('p', '');
  const login = button('c-btn', onLogin);
  const element = el(
    'div',
    { class: 'c-login', attrs: { hidden: '' } },
    note,
    login
  );
  return {
    element,
    set({ login: offer }) {
      element.hidden = offer === null;
      note.textContent = offer?.note ?? '';
      login.textContent = offer?.button ?? '';
    },
  };
}
