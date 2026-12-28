/**
 * The browser functions that decide the fairness of a run. This takes them
 * when the page loads, so a later change in the console (a slow clock, fixed
 * random numbers) has no effect on the game.
 */
const { performance, crypto } = globalThis;
const readClock = performance.now;
const fillRandom = crypto.getRandomValues;
const request = window.requestAnimationFrame;
const cancel = window.cancelAnimationFrame;

export const clockNow = (): number => readClock.call(performance);

export const requestFrame = (callback: FrameRequestCallback): number =>
  request.call(window, callback);

export const cancelFrame = (id: number): void => cancel.call(window, id);

/**
 * Stops a change of the built-in functions that would show the circles to a
 * script, or change the numbers of the game. Call it before the app starts.
 */
export function lockBuiltIns(): void {
  for (const builtIn of [
    Math,
    JSON,
    Array.prototype,
    CanvasRenderingContext2D.prototype,
  ]) {
    Object.freeze(builtIn);
  }
}

/** New for each run, so nobody can predict the circles. */
export function createFairSeed(): number {
  const seed = new Uint32Array(1);
  fillRandom.call(crypto, seed);
  return seed[0] ?? 0;
}
