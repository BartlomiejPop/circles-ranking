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

const whaleSong: AnimalCall = (pool, at, root) => {
  // A slow rise, then a fall: the long call, made short for the game.
  for (const [delay, from, to, side] of [
    [0, 0.75, 1.5, -0.4],
    [0.22, 1.5, 0.9, 0.4],
  ] as const) {
    pool.play(at + delay, {
      wave: 'triangle',
      freq: root * from,
      toFreq: root * to,
      peak: 0.13,
      attack: 0.09,
      hold: 0.06,
      release: 0.22,
      pan: side,
      wet: true,
    });
  }
};

const mammothTrumpet: AnimalCall = (pool, at, root) => {
  for (const detune of [-14, 14]) {
    pool.play(at, {
      wave: 'sawtooth',
      freq: root * 1.2,
      toFreq: root * 2.25,
      glide: 0.12,
      detune,
      peak: 0.1,
      attack: 0.03,
      hold: 0.2,
      release: 0.26,
      filter: { type: 'bandpass', from: 1100, to: 1800, q: 1.8 },
      wet: true,
    });
  }
};

const griffinCry: AnimalCall = (pool, at, root) => {
  // The scream of an eagle over the growl of a lion.
  pool.play(at, {
    wave: 'sawtooth',
    freq: root * 5,
    toFreq: root * 3.2,
    peak: 0.13,
    attack: 0.02,
    hold: 0.14,
    release: 0.3,
    filter: { type: 'bandpass', from: 2600, to: 1700, q: 2 },
    wet: true,
  });
  growl(pool, at + 0.1, root * 0.6, root * 0.42, 34, 0.09, {
    attack: 0.06,
    hold: 0.08,
    release: 0.3,
    filter: { type: 'bandpass', from: 800, to: 450, q: 0.9 },
  });
};

const turtleHum: AnimalCall = (pool, at, root) => {
  // Two deep notes, a fifth apart, like a wide old horn.
  for (const [pitch, side] of [
    [0.5, -0.2],
    [0.75, 0.2],
  ] as const) {
    pool.play(at, {
      wave: 'sawtooth',
      freq: root * pitch * 0.92,
      toFreq: root * pitch,
      glide: 0.16,
      peak: 0.13,
      attack: 0.12,
      hold: 0.14,
      release: 0.34,
      filter: { type: 'lowpass', from: 500, to: 1000, q: 1 },
      pan: side,
      wet: true,
    });
  }
};

const bearRumble: AnimalCall = (pool, at, root) => {
  for (const [delay, pitch] of [
    [0, 0.55],
    [0.2, 0.7],
  ] as const) {
    growl(pool, at + delay, root * pitch, root * pitch * 0.75, 22, 0.13, {
      attack: 0.04,
      hold: 0.06,
      release: 0.24,
      filter: { type: 'bandpass', from: 850, to: 420, q: 0.9 },
    });
  }
};

const pantherSnarl: AnimalCall = (pool, at, root) => {
  growl(pool, at, root * 0.45, root * 0.8, 52, 0.12, {
    attack: 0.03,
    hold: 0.12,
    release: 0.28,
    filter: { type: 'bandpass', from: 700, to: 1700, q: 1.4 },
  });
  // The hiss of a cat.
  pool.play(at + 0.1, {
    wave: 'noise',
    peak: 0.06,
    attack: 0.05,
    hold: 0.08,
    release: 0.24,
    filter: { type: 'highpass', from: 2200, to: 3400 },
    wet: true,
  });
};

const krakenCall: AnimalCall = (pool, at, root) => {
  growl(pool, at, root * 0.8, root * 0.3, 17, 0.19, {
    attack: 0.08,
    hold: 0.12,
    release: 0.38,
    filter: { type: 'bandpass', from: 1200, to: 380, q: 1.6 },
  });
  // Bubbles that rise from it.
  for (const [delay, pitch] of [
    [0.18, 2],
    [0.27, 2.7],
    [0.35, 3.4],
  ] as const) {
    pool.play(at + delay, {
      wave: 'sine',
      freq: root * pitch * 0.7,
      toFreq: root * pitch,
      glide: 0.05,
      peak: 0.08,
      attack: 0.006,
      release: 0.1,
      wet: true,
    });
  }
};

const phoenixSong: AnimalCall = (pool, at, root) => {
  // It climbs over two octaves: the end of the long way up.
  for (const [i, pitch] of [2, 3, 4, 6].entries()) {
    pool.play(at + i * 0.09, {
      wave: 'triangle',
      freq: root * pitch * 0.9,
      toFreq: root * pitch,
      glide: 0.04,
      peak: 0.12 - i * 0.012,
      attack: 0.01,
      hold: 0.05,
      release: 0.22,
      pan: (i % 2 === 0 ? -1 : 1) * 0.3,
      wet: true,
    });
  }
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
  whaleSong,
  mammothTrumpet,
  griffinCry,
  turtleHum,
  bearRumble,
  pantherSnarl,
  krakenCall,
  phoenixSong,
];

export const animalCallOf = (stageIndex: number): AnimalCall | null =>
  ANIMAL_CALLS[stageIndex] ?? null;
