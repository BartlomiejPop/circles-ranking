/**
 * A check number for the save, so that a changed score in the browser storage
 * shows. The code is public, so this stops a quick edit, not an expert.
 */
const SALT = 'circles/3/fair-play';

/** cyrb53: small, fast, and different for each small change. */
function hash(text: string): string {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    a = Math.imul(a ^ code, 2654435761);
    b = Math.imul(b ^ code, 1597334677);
  }
  a =
    Math.imul(a ^ (a >>> 16), 2246822507) ^
    Math.imul(b ^ (b >>> 13), 3266489909);
  b =
    Math.imul(b ^ (b >>> 16), 2246822507) ^
    Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

const sealOf = (data: object): string =>
  hash(SALT + JSON.stringify(data) + SALT);

/** The text for the storage: the data and its seal. */
export const sealed = (data: object): string =>
  JSON.stringify({ ...data, seal: sealOf(data) });

/**
 * `none`: a save from before the seal. The game must accept it, or all players
 * would lose their progress with the update.
 */
export function checkSeal(value: unknown): 'good' | 'none' | 'broken' {
  if (typeof value !== 'object' || value === null || !('seal' in value)) {
    return 'none';
  }
  const { seal, ...data } = value;
  return seal === sealOf(data) ? 'good' : 'broken';
}
