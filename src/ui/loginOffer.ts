import type { LoginOffer } from '../host/messages';
import { button, el } from './dom';

export interface LoginOfferView {
  /** Hidden until there is an offer. */
  element: HTMLElement;
  set(offer: LoginOffer | null): void;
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
    set(offer) {
      element.hidden = offer === null;
      note.textContent = offer?.note ?? '';
      login.textContent = offer?.button ?? '';
    },
  };
}
