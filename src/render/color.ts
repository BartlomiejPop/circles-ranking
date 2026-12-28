import { clamp, lerp } from './math';

type Rgb = readonly [number, number, number];

const parsed = new Map<string, Rgb>();

function toRgb(hex: string): Rgb {
  const known = parsed.get(hex);
  if (known) return known;
  const value = Number.parseInt(hex.slice(1), 16);
  const rgb: Rgb = Number.isNaN(value)
    ? [255, 255, 255]
    : [(value >> 16) & 255, (value >> 8) & 255, value & 255];
  parsed.set(hex, rgb);
  return rgb;
}

const toHexPair = (channel: number): string =>
  Math.round(channel).toString(16).padStart(2, '0');

/** A six-digit hex colour with an alpha, as a CSS colour. */
export function withAlpha(hex: string, alpha: number): string {
  const [r, g, b] = toRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${clamp(alpha, 0, 1).toFixed(3)})`;
}

/** Two hex colours to one hex colour. */
export function mix(from: string, to: string, t: number): string {
  const a = toRgb(from);
  const b = toRgb(to);
  const k = clamp(t, 0, 1);
  const channel = (i: 0 | 1 | 2) => toHexPair(lerp(a[i], b[i], k));
  return `#${channel(0)}${channel(1)}${channel(2)}`;
}

/** Saturation and lightness from 0 to 1. */
export function hslToHex(hue: number, sat: number, light: number): string {
  const h = ((hue % 360) + 360) % 360;
  const a = sat * Math.min(light, 1 - light);
  const channel = (n: number) => {
    const k = (n + h / 30) % 12;
    const value = light - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return toHexPair(value * 255);
  };
  return `#${channel(0)}${channel(8)}${channel(4)}`;
}

export const WHITE = '#ffffff';
export const GOLD = '#ffd447';
export const FIRE = '#ff8a2b';
export const ICE = '#8fd8ff';
export const VIOLET = '#c4a1ff';
export const GREY = '#a9b0c8';
export const WARNING = '#ffd23f';
export const DANGER = '#ff2e4d';
export const INK = '#060818';
