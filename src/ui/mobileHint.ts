import { el, matchesMedia } from './dom';

/** The short side of the screen, in CSS pixels. Phones have less. */
const MIN_DESKTOP_SIDE = 600;

/**
 * The main pointer is a mouse or a trackpad. The size of the window says
 * nothing: it can be narrow on a computer. The size of the screen keeps out a
 * phone whose browser says that it has a mouse.
 */
export function isDesktop(): boolean {
  const { width, height } = window.screen;
  return (
    matchesMedia('(hover: hover) and (pointer: fine)') &&
    Math.min(width, height) >= MIN_DESKTOP_SIDE
  );
}

/** Nothing on a phone or a tablet. */
export function mobileHint(): HTMLElement[] {
  if (!isDesktop()) return [];
  return [
    el('p', 'c-mobile-hint', 'Play Circles on mobile for best experience!'),
  ];
}
