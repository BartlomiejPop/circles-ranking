/** The voice of the animal when its stage starts. Short, soft and cute. */
import { chime } from './instruments';
import type { VoicePool, VoiceSpec } from './voices';

/** `root` is the first melody note of the stage in Hz, so that the call fits. */
export type AnimalCall = (pool: VoicePool, at: number, root: number) => void;

type Throat = Pick<VoiceSpec, 'attack' | 'hold' | 'release' | 'filter' | 'pan'>;

/**
 * Two rough waves that are `rattle` Hz apart beat against each other.
 * The ear hears this as a growl. The filter keeps the part that a phone plays.
 */
function growl(
  pool: VoicePool,
  at: number,
  from: number,
  to: number,
  rattle: number,
  peak: number,
  throat: Throat
): void {
  for (const offset of [0, rattle]) {
    pool.play(at, {
      wave: 'sawtooth',
      freq: from + offset,
      toFreq: to + offset,
      peak,
      wet: true,
      ...throat,
    });
  }
}

const meow: AnimalCall = (pool, at, root) => {
  pool.play(at, {
    wave: 'sawtooth',
    freq: root * 1.8,
    toFreq: root * 2.6,
    glide: 0.14,
    peak: 0.09,
    attack: 0.05,
    hold: 0.05,
    release: 0.12,
    filter: { type: 'bandpass', from: 2400, to: 1500, q: 1.6 },
    wet: true,
  });
  // The mouth opens and closes again: "ow".
  pool.play(at + 0.11, {
    wave: 'sawtooth',
    freq: root * 2.6,
    toFreq: root * 1.6,
    peak: 0.12,
    attack: 0.04,
    hold: 0.12,
    release: 0.28,
    filter: { type: 'bandpass', from: 1500, to: 650, q: 1.6 },
    wet: true,
  });
};

const foxYip: AnimalCall = (pool, at, root) => {
  for (const [delay, pitch, peak] of [
    [0, 1, 0.16],
    [0.15, 1.12, 0.19],
  ] as const) {
    pool.play(at + delay, {
      wave: 'sawtooth',
      freq: root * 1.7 * pitch,
      toFreq: root * 3.4 * pitch,
      glide: 0.05,
      peak,
      attack: 0.008,
      hold: 0.03,
      release: 0.17,
      filter: { type: 'bandpass', from: 1300, to: 2000, q: 1.2 },
      wet: true,
    });
  }
};

const pandaSqueak: AnimalCall = (pool, at, root) => {
  for (const [delay, from, to] of [
    [0, 3, 3.8],
    [0.12, 3.2, 4],
    [0.24, 4.2, 2.7],
  ] as const) {
    pool.play(at + delay, {
      wave: 'triangle',
      freq: root * from,
      toFreq: root * to,
      glide: 0.09,
      peak: 0.09,
      attack: 0.015,
      hold: 0.02,
      release: 0.12,
      wet: true,
    });
  }
};

const wolfHowl: AnimalCall = (pool, at, root) => {
  pool.play(at, {
    wave: 'triangle',
    freq: root * 1.25,
    toFreq: root * 2,
    glide: 0.2,
    peak: 0.075,
    attack: 0.07,
    hold: 0.2,
    release: 0.15,
    wet: true,
  });
  pool.play(at + 0.26, {
    wave: 'triangle',
    freq: root * 2,
    toFreq: root * 1.6,
    peak: 0.07,
    attack: 0.08,
    hold: 0.05,
    release: 0.2,
    wet: true,
  });
  // A second wolf, far away.
  pool.play(at + 0.12, {
    wave: 'sine',
    freq: root * 1.9,
    toFreq: root * 3,
    glide: 0.18,
    peak: 0.03,
    attack: 0.1,
    hold: 0.12,
    release: 0.22,
    pan: 0.6,
    wet: true,
  });
};

const tigerGrowl: AnimalCall = (pool, at, root) =>
  growl(pool, at, root * 0.5, root * 0.38, 27, 0.2, {
    attack: 0.04,
    hold: 0.18,
    release: 0.36,
    filter: { type: 'bandpass', from: 1000, to: 480, q: 1.1 },
  });

const lionRoar: AnimalCall = (pool, at, root) => {
  growl(pool, at, root * 0.85, root * 0.42, 38, 0.105, {
    attack: 0.12,
    hold: 0.12,
    release: 0.34,
    filter: { type: 'bandpass', from: 750, to: 420, q: 0.8 },
  });
  pool.play(at, {
    wave: 'noise',
    peak: 0.07,
    attack: 0.14,
    hold: 0.08,
    release: 0.34,
    filter: { type: 'bandpass', from: 1300, to: 500, q: 1 },
    wet: true,
  });
};

const stagCall: AnimalCall = (pool, at, root) => {
  // It jumps a fifth like a hunting horn, not a slide like the wolf.
  for (const [delay, pitch, hold, release] of [
    [0, 1, 0.07, 0.08],
    [0.14, 1.5, 0.16, 0.27],
  ] as const) {
    pool.play(at + delay, {
      wave: 'sawtooth',
      freq: root * pitch * 0.94,
      toFreq: root * pitch,
      glide: 0.05,
      peak: 0.09,
      attack: 0.025,
      hold,
      release,
      filter: { type: 'lowpass', from: 1500, to: 700, q: 1 },
      wet: true,
    });
  }
};

const spiritYip: AnimalCall = (pool, at, root) => {
  for (const [delay, pitch, side] of [
    [0, 1, -1],
    [0.13, 1.5, 1],
  ] as const) {
    pool.play(at + delay, {
      wave: 'triangle',
      freq: root * 1.5 * pitch,
      toFreq: root * 3 * pitch,
      glide: 0.06,
      peak: 0.16,
      attack: 0.008,
      hold: 0.02,
      release: 0.16,
      pan: side * 0.5,
      wet: true,
    });
  }
  chime(pool, at + 0.2, root * 6, 0.035, 0.36);
};

const unicornWhinny: AnimalCall = (pool, at, root) => {
  // The shake of the voice: five short cries, each lower than the last.
  for (let i = 0; i < 5; i++) {
    const pitch = root * 4 * 0.88 ** i;
    pool.play(at + i * 0.075, {
      wave: 'sawtooth',
      freq: pitch,
      toFreq: pitch * 0.84,
      peak: 0.16 - i * 0.012,
      attack: 0.015,
      hold: 0.02,
      release: 0.09,
      filter: { type: 'bandpass', from: 2200 - i * 220, q: 1.3 },
      wet: true,
    });
  }
};

const dragonRoar: AnimalCall = (pool, at, root) => {
  growl(pool, at, root * 0.38, root * 0.6, 45, 0.15, {
    attack: 0.1,
    hold: 0.18,
    release: 0.32,
    filter: { type: 'bandpass', from: 420, to: 1000, q: 0.8 },
  });
  // Fire.
  pool.play(at + 0.08, {
    wave: 'noise',
    peak: 0.1,
    attack: 0.16,
    hold: 0.06,
    release: 0.3,
    filter: { type: 'bandpass', from: 700, to: 2600, q: 0.9 },
    wet: true,
  });
};

/** In the order of `STAGES`. A run starts in the first stage, without a call. */
export const ANIMAL_CALLS: readonly (AnimalCall | null)[] = [
  null,
  meow,
  foxYip,
  pandaSqueak,
  wolfHowl,
  tigerGrowl,
  lionRoar,
  stagCall,
  spiritYip,
  unicornWhinny,
  dragonRoar,
];

export const animalCallOf = (stageIndex: number): AnimalCall | null =>
  ANIMAL_CALLS[stageIndex] ?? null;
