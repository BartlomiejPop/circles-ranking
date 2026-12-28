/** Set on the UI root when the player or the system asks for less movement. */
export const REDUCED_CLASS = 'c-ui--reduced';

export function isMotionReduced(node: Element): boolean {
  return node.closest(`.${REDUCED_CLASS}`) !== null;
}

/** A short scale pop. The Web Animations API restarts it with no reflow. */
export function pop(node: HTMLElement, scale: number, durationMs = 180): void {
  if (typeof node.animate !== 'function' || isMotionReduced(node)) return;
  node.animate([{ transform: `scale(${scale})` }, { transform: 'scale(1)' }], {
    duration: durationMs,
    easing: 'cubic-bezier(0.2, 0.9, 0.3, 1)',
  });
}

const easeOut = (t: number): number => 1 - (1 - t) ** 3;

/**
 * Runs `onFrame` with 0 to 1. With reduced motion it goes to the end at once.
 * Returns the function that stops it.
 */
export function tween(
  node: Element,
  durationMs: number,
  onFrame: (progress: number) => void,
  onDone: () => void = () => {}
): () => void {
  if (isMotionReduced(node)) {
    onFrame(1);
    onDone();
    return () => {};
  }
  const start = performance.now();
  let handle = requestAnimationFrame(function step() {
    const t = Math.min((performance.now() - start) / durationMs, 1);
    if (t < 1) handle = requestAnimationFrame(step);
    onFrame(easeOut(t));
    if (t === 1) onDone();
  });
  return () => cancelAnimationFrame(handle);
}
