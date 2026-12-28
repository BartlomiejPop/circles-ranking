export const TAU = Math.PI * 2;

export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/** 0 for NaN, so that a bad number never reaches the canvas. */
export function clamp01(value: number): number {
  return value > 0 ? Math.min(value, 1) : 0;
}

export function lerp(from: number, to: number, t: number): number {
  return from + (to - from) * t;
}

export function smoothstep(t: number): number {
  const x = clamp01(t);
  return x * x * (3 - 2 * x);
}

/** Moves a value to its target at the same pace for every frame rate. */
export function approach(
  current: number,
  target: number,
  ratePerSecond: number,
  dt: number
): number {
  return lerp(current, target, 1 - Math.exp(-ratePerSecond * dt));
}

/** The part of a value after the decimal point, always 0 to 1. */
export function fract(value: number): number {
  return value - Math.floor(value);
}

export function random(min: number, max: number): number {
  return lerp(min, max, Math.random());
}

/** How many elements a canvas gets: one for each `areaPerItem` px². */
export function countForArea(
  width: number,
  height: number,
  areaPerItem: number,
  min: number,
  max: number
): number {
  return Math.round(clamp((width * height) / areaPerItem, min, max));
}

/** Makes a pool of `length` items. */
export function fill<T>(length: number, make: (index: number) => T): T[] {
  return Array.from({ length }, (_, index) => make(index));
}
