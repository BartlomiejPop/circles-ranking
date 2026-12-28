// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { readSiteLogin } from './siteLogin';

function addMeta(content: string, texts: Record<string, string>): void {
  const meta = document.createElement('meta');
  meta.name = 'circles-login';
  meta.content = content;
  Object.assign(meta.dataset, texts);
  document.head.append(meta);
}

const texts = { note: 'Log in to climb.', button: 'Log in' };

describe('the login of the site', () => {
  afterEach(() => document.head.replaceChildren());

  it('is not there without the tag of the site', () => {
    expect(readSiteLogin()).toBeNull();
  });

  it('has the texts and the address of the tag', () => {
    addMeta('/circles?login=1', texts);
    expect(readSiteLogin()).toEqual({
      ...texts,
      address: `${window.location.origin}/circles?login=1`,
    });
  });

  it.each([
    ['https://x.example/', texts],
    ['//x.example/', texts],
    ['javascript:alert(1)', texts],
    ['/circles', { note: 'Log in to climb.' }],
  ])('is not used with %s and %o', (content, attributes) => {
    addMeta(content, attributes);
    expect(readSiteLogin()).toBeNull();
  });
});
