import { clamp01, lerp } from './math';

type Rgb = readonly [red: number, green: number, blue: number];

const parsed = new Map<string, Rgb>();

function parseHex(hex: string): Rgb {
  const known = parsed.get(hex);
  if (known) return known;
  const value = Number.parseInt(hex.slice(1), 16) || 0;
  const rgb: Rgb = [(value >> 16) & 255, (value >> 8) & 255, value & 255];
  parsed.set(hex, rgb);
  return rgb;
}

/** A `#rrggbb` colour with an alpha, as a CSS colour. */
export function withAlpha(hex: string, alpha: number): string {
  const [red, green, blue] = parseHex(hex);
  return `rgba(${red}, ${green}, ${blue}, ${clamp01(alpha)})`;
}

/** The colour between two `#rrggbb` colours, as a CSS colour. */
export function mixColors(from: string, to: string, t: number): string {
  const a = parseHex(from);
  const b = parseHex(to);
  const amount = clamp01(t);
  const red = Math.round(lerp(a[0], b[0], amount));
  const green = Math.round(lerp(a[1], b[1], amount));
  const blue = Math.round(lerp(a[2], b[2], amount));
  return `rgb(${red}, ${green}, ${blue})`;
}

/** Tints that are the same in every stage. */
export const TINTS = {
  /** Dark enough to warm the scene without more light. */
  fever: '#d96a14',
  freeze: '#8fd8ff',
  text: '#ffffff',
  shade: '#000000',
} as const;
