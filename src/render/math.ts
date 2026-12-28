export const TAU = Math.PI * 2;

export const clamp = (value: number, min: number, max: number): number =>
  Math.min(Math.max(value, min), max);

export const lerp = (from: number, to: number, t: number): number =>
  from + (to - from) * t;

export const randomBetween = (min: number, max: number): number =>
  lerp(min, max, Math.random());

/** `part / whole` within 0 to 1. A bad or zero `whole` gives the fallback. */
export function ratio(part: number, whole: number, fallback = 0): number {
  const value = part / whole;
  return Number.isFinite(value) ? clamp(value, 0, 1) : fallback;
}

export const easeOutCubic = (t: number): number => 1 - (1 - t) ** 3;

/** Goes past 1 before it settles on 1. */
export function easeOutBack(t: number): number {
  const overshoot = 2.2;
  const u = t - 1;
  return 1 + (overshoot + 1) * u ** 3 + overshoot * u ** 2;
}

/** Moves a value to a goal at a speed that does not depend on the frame rate. */
export const approach = (
  value: number,
  goal: number,
  dtMs: number,
  tauMs: number
): number => goal + (value - goal) * Math.exp(-dtMs / tauMs);
