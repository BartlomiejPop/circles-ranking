import { readLogin, type LoginOffer } from './messages';

export interface SiteLogin extends LoginOffer {
  /** A path on the same site. */
  address: string;
}

/**
 * The login of the site that serves this page, for a game without a page around
 * it. The site adds `<meta name="circles-login">` to its copy. `null` without it.
 */
export function readSiteLogin(): SiteLogin | null {
  const meta = document.querySelector<HTMLMetaElement>(
    'meta[name="circles-login"]'
  );
  const login = meta && readLogin(meta.dataset);
  if (!login) return null;
  const { origin, href } = window.location;
  const address = new URL(meta.content, href);
  return address.origin === origin ? { ...login, address: address.href } : null;
}
