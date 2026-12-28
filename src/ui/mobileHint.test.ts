// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mobileHint } from './mobileHint';

function device(mouse: boolean, width: number, height: number): void {
  vi.stubGlobal('matchMedia', () => ({ matches: mouse }));
  vi.stubGlobal('screen', { width, height });
}

describe('the hint to play on mobile', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('shows on a computer, also in a narrow window', () => {
    vi.stubGlobal('innerWidth', 340);
    device(true, 1440, 900);
    expect(mobileHint().map(({ textContent }) => textContent)).toEqual([
      'Play Circles on mobile for best experience!',
    ]);
  });

  it.each([
    ['a phone', false, 390, 844],
    ['a phone on its side', false, 844, 390],
    ['a tablet', false, 1366, 1024],
    ['a phone that says it has a mouse', true, 412, 915],
  ])('does not show on %s', (_, mouse, width, height) => {
    device(mouse, width, height);
    expect(mobileHint()).toEqual([]);
  });
});
