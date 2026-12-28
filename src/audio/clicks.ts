/** The sound of a target hit: one instrument for each stage. */
import { mallet } from './instruments';
import type { VoicePool } from './voices';

/** Plays one short note. The hit melody gives `freq`. */
export type Click = (
  pool: VoicePool,
  at: number,
  freq: number,
  peak: number
) => void;

/** The melody goes up to 1760 Hz. Sounds above this hurt when they repeat. */
const TOP_HZ = 4200;
const cutoff = (hz: number): number => Math.min(hz, TOP_HZ);
/** Goes down by octaves, so that a high overtone still fits its note. */
const overtone = (hz: number): number => (hz > TOP_HZ ? overtone(hz / 2) : hz);

const marimba: Click = (pool, at, freq, peak) =>
  mallet(pool, at, freq, peak, 'key');

const pluckedString: Click = (pool, at, freq, peak) => {
  pool.play(at, {
    wave: 'sawtooth',
    freq,
    peak: peak * 1.14,
    attack: 0.002,
    release: 0.3,
    filter: { type: 'lowpass', from: cutoff(freq * 7), to: freq * 0.8, q: 2 },
    wet: true,
    priority: 'key',
  });
};

const woodBlock: Click = (pool, at, freq, peak) => {
  // The fast drop is the knock. After it the ear still gets the note.
  pool.play(at, {
    wave: 'sine',
    freq: freq * 1.4,
    toFreq: freq,
    glide: 0.012,
    peak: peak * 1.2,
    attack: 0.001,
    release: 0.16,
    priority: 'key',
  });
  pool.play(at, {
    wave: 'triangle',
    freq: overtone(freq * 2.6),
    peak: peak * 0.6,
    attack: 0.001,
    release: 0.06,
    priority: 'extra',
  });
  pool.play(at, {
    wave: 'noise',
    peak: peak * 0.5,
    attack: 0.001,
    release: 0.025,
    filter: { type: 'bandpass', from: 1800, q: 1.5 },
    priority: 'extra',
  });
};

const bambooTube: Click = (pool, at, freq, peak) => {
  // A closed tube has only odd overtones, like a square wave.
  pool.play(at, {
    wave: 'square',
    freq: freq * 0.94,
    toFreq: freq,
    glide: 0.03,
    peak: peak * 0.5,
    attack: 0.004,
    hold: 0.03,
    release: 0.24,
    filter: { type: 'lowpass', from: freq * 3, to: freq },
    wet: true,
    priority: 'key',
  });
  pool.play(at, {
    wave: 'noise',
    peak: peak * 0.8,
    attack: 0.004,
    release: 0.12,
    filter: { type: 'bandpass', from: freq * 3, to: freq * 2, q: 4 },
    wet: true,
    priority: 'extra',
  });
};

const frozenBell: Click = (pool, at, freq, peak) => {
  pool.play(at, {
    wave: 'sine',
    freq,
    peak: peak * 0.67,
    attack: 0.002,
    release: 0.45,
    wet: true,
    priority: 'key',
  });
  // Overtones that are not in tune make it cold.
  for (const [ratio, level, release] of [
    [2.76, 0.36, 0.4],
    [5.4, 0.13, 0.2],
  ] as const) {
    pool.play(at, {
      wave: 'sine',
      freq: overtone(freq * ratio),
      peak: peak * level,
      attack: 0.002,
      release,
      wet: true,
      priority: 'extra',
    });
  }
};

const handDrum: Click = (pool, at, freq, peak) => {
  pool.play(at, {
    wave: 'triangle',
    freq: freq * 1.7,
    toFreq: freq,
    glide: 0.045,
    peak: peak * 0.92,
    attack: 0.002,
    release: 0.22,
    filter: { type: 'lowpass', from: freq * 4, to: freq },
    priority: 'key',
  });
  pool.play(at, {
    wave: 'sine',
    freq: freq * 0.9,
    toFreq: freq * 0.5,
    glide: 0.06,
    peak: peak * 0.67,
    attack: 0.003,
    release: 0.24,
    priority: 'extra',
  });
  // The slap of the hand. A phone speaker plays it when it loses the low part.
  pool.play(at, {
    wave: 'noise',
    peak: peak * 0.59,
    attack: 0.002,
    release: 0.06,
    filter: { type: 'bandpass', from: 1100, to: 500, q: 0.8 },
    priority: 'extra',
  });
};

const thumbPiano: Click = (pool, at, freq, peak) => {
  pool.play(at, {
    wave: 'sine',
    freq,
    peak: peak * 0.88,
    attack: 0.002,
    release: 0.36,
    wet: true,
    priority: 'key',
  });
  pool.play(at, {
    wave: 'triangle',
    freq: freq * 2,
    peak: peak * 0.21,
    attack: 0.002,
    release: 0.18,
    priority: 'extra',
  });
  pool.play(at, {
    wave: 'sine',
    freq: overtone(freq * 5.8),
    peak: peak * 0.25,
    attack: 0.001,
    release: 0.05,
    priority: 'extra',
  });
};

const glassHarp: Click = (pool, at, freq, peak) => {
  // The flat top sounds like a rubbed glass, but the start is still at once.
  pool.play(at, {
    wave: 'sine',
    freq,
    peak: peak * 0.36,
    attack: 0.0045,
    hold: 0.1,
    release: 0.32,
    wet: true,
    priority: 'key',
  });
  pool.play(at, {
    wave: 'sine',
    freq: freq * 2,
    detune: 9,
    peak: peak * 0.17,
    attack: 0.0045,
    hold: 0.1,
    release: 0.3,
    pan: 0.3,
    wet: true,
    priority: 'extra',
  });
  pool.play(at, {
    wave: 'sine',
    freq: overtone(freq * 3),
    detune: -7,
    peak: peak * 0.07,
    attack: 0.0045,
    hold: 0.08,
    release: 0.24,
    pan: -0.3,
    wet: true,
    priority: 'extra',
  });
};

const koto: Click = (pool, at, freq, peak) => {
  // The string starts sharp, because the finger pulls it.
  pool.play(at, {
    wave: 'sawtooth',
    freq: freq * 1.05,
    toFreq: freq,
    glide: 0.06,
    peak: peak * 1.98,
    attack: 0.001,
    release: 0.32,
    filter: { type: 'bandpass', from: cutoff(freq * 5), to: freq, q: 1.2 },
    wet: true,
    priority: 'key',
  });
  pool.play(at, {
    wave: 'triangle',
    freq,
    peak: peak * 0.81,
    attack: 0.002,
    release: 0.3,
    wet: true,
    priority: 'extra',
  });
};

const electricBell: Click = (pool, at, freq, peak) => {
  pool.play(at, {
    wave: 'square',
    freq,
    peak: peak * 0.57,
    attack: 0.002,
    release: 0.42,
    filter: { type: 'lowpass', from: cutoff(freq * 3), to: freq },
    wet: true,
    priority: 'key',
  });
  // Two overtones a little out of tune with the note: they shine and move.
  for (const side of [-1, 1]) {
    pool.play(at, {
      wave: 'sine',
      freq: overtone(freq * 4),
      detune: side * 10,
      peak: peak * 0.24,
      attack: 0.002,
      release: 0.35,
      pan: side * 0.6,
      wet: true,
      priority: 'extra',
    });
  }
};

const spaceBell: Click = (pool, at, freq, peak) => {
  pool.play(at, {
    wave: 'triangle',
    freq,
    peak: peak * 0.95,
    attack: 0.002,
    release: 0.45,
    pan: -0.35,
    wet: true,
    priority: 'key',
  });
  // The low octave is a triangle: its overtones reach a phone speaker.
  pool.play(at, {
    wave: 'triangle',
    freq: freq / 2,
    peak: peak * 0.76,
    attack: 0.003,
    release: 0.5,
    wet: true,
    priority: 'extra',
  });
  pool.play(at, {
    wave: 'sine',
    freq: freq * 1.5,
    detune: 6,
    peak: peak * 0.44,
    attack: 0.002,
    release: 0.5,
    pan: 0.6,
    wet: true,
    priority: 'extra',
  });
};

/** In the order of `STAGES`. */
export const CLICKS: readonly Click[] = [
  marimba,
  pluckedString,
  woodBlock,
  bambooTube,
  frozenBell,
  handDrum,
  thumbPiano,
  glassHarp,
  koto,
  electricBell,
  spaceBell,
];

export const clickOf = (stageIndex: number): Click =>
  CLICKS[stageIndex] ?? marimba;
