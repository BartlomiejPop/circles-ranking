import { clamp } from './math';

const MAX_PIXEL_RATIO = 2;

/** Canvas pixels in one CSS pixel. More than 2 costs much and shows little. */
export function pixelRatio(): number {
  return clamp(window.devicePixelRatio || 1, 1, MAX_PIXEL_RATIO);
}
