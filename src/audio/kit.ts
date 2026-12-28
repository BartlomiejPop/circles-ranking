/** The drum machine and the synths of the music. */
import { midiToFreq } from './scales';
import type { VoicePool } from './voices';

// ---- Drums ----------------------------------------------------------------

/** A sine that falls fast, and a short click so that small speakers show it. */
export function kick(pool: VoicePool, at: number, loud: number): void {
  pool.play(at, {
    wave: 'sine',
    freq: 180,
    toFreq: 46,
    glide: 0.09,
    peak: 0.38 * loud,
    attack: 0.002,
    hold: 0.03,
    release: 0.18,
    priority: 'key',
  });
  pool.play(at, {
    wave: 'triangle',
    freq: 1800,
    toFreq: 300,
    glide: 0.015,
    peak: 0.076 * loud,
    attack: 0.001,
    release: 0.025,
  });
}

/** Noise for the wires and a short tone for the skin. */
export function snare(pool: VoicePool, at: number, loud: number): void {
  pool.play(at, {
    wave: 'noise',
    peak: 0.26 * loud,
    attack: 0.001,
    release: 0.1,
    filter: { type: 'highpass', from: 1500 },
    wet: true,
  });
  pool.play(at, {
    wave: 'triangle',
    freq: 235,
    toFreq: 150,
    glide: 0.05,
    peak: 0.12 * loud,
    attack: 0.001,
    release: 0.06,
  });
}

/** Three short bursts: many hands never clap at the same time. */
export function clap(pool: VoicePool, at: number, loud: number): void {
  const burst = (delay: number, peak: number, release: number): void =>
    pool.play(at + delay, {
      wave: 'noise',
      peak: peak * loud,
      attack: 0.001,
      release,
      filter: { type: 'bandpass', from: 1900, q: 0.9 },
      wet: true,
    });
  burst(0, 0.17, 0.02);
  burst(0.011, 0.17, 0.02);
  burst(0.022, 0.3, 0.14);
}

export function hat(
  pool: VoicePool,
  at: number,
  loud: number,
  open: boolean
): void {
  pool.play(at, {
    wave: 'noise',
    peak: 0.17 * loud * (open ? 0.9 : 1),
    attack: 0.001,
    release: open ? 0.15 : 0.03,
    filter: { type: 'highpass', from: open ? 7000 : 8500 },
    pan: open ? -0.2 : 0.25,
  });
}

/** A cymbal on the first beat of a new stage. */
export function crash(pool: VoicePool, at: number): void {
  pool.play(at, {
    wave: 'noise',
    peak: 0.09,
    release: 1.6,
    filter: { type: 'highpass', from: 4500 },
    wet: true,
    priority: 'key',
  });
}

/** A noise that climbs for `seconds`, and stops on the next beat. */
export function riser(pool: VoicePool, at: number, seconds: number): void {
  pool.play(at, {
    wave: 'noise',
    peak: 0.06,
    attack: seconds * 0.98,
    release: 0.04,
    filter: { type: 'bandpass', from: 500, to: 9000, q: 1.4 },
    wet: true,
    priority: 'extra',
  });
}

// ---- Bass, chords and melody ----------------------------------------------

/**
 * A short saw note whose filter closes, with a sine under it. The overtones
 * make it clear on a phone, which cannot play the low note itself.
 */
export function bass(
  pool: VoicePool,
  at: number,
  note: number,
  seconds: number
): void {
  const freq = midiToFreq(note);
  const hold = seconds * 0.7;
  pool.play(at, {
    wave: 'sawtooth',
    freq,
    peak: 0.15,
    attack: 0.004,
    hold,
    release: 0.07,
    filter: { type: 'lowpass', from: 1800, to: 420, q: 2.5 },
  });
  pool.play(at, {
    wave: 'sine',
    freq,
    peak: 0.07,
    attack: 0.004,
    hold,
    release: 0.07,
  });
}

/** A plucked note: the filter opens with the pitch and closes fast. */
export function arp(
  pool: VoicePool,
  at: number,
  note: number,
  pan: number
): void {
  const freq = midiToFreq(note);
  pool.play(at, {
    wave: 'sawtooth',
    freq,
    peak: 0.08,
    attack: 0.003,
    release: 0.17,
    filter: {
      type: 'lowpass',
      from: Math.min(freq * 7, 9000),
      to: freq * 1.5,
      q: 1.8,
    },
    pan,
    wet: true,
  });
}

/** A short chord. Each note is two saws, a little out of tune. */
export function stab(
  pool: VoicePool,
  at: number,
  chord: readonly number[],
  loud: number
): void {
  for (const note of chord) {
    for (const detune of [-11, 11]) {
      pool.play(at, {
        wave: 'sawtooth',
        freq: midiToFreq(note),
        detune,
        peak: 0.075 * loud,
        attack: 0.004,
        hold: 0.07,
        release: 0.18,
        filter: { type: 'lowpass', from: 8000, to: 1760, q: 0.8 },
        pan: detune > 0 ? 0.5 : -0.5,
        wet: true,
      });
    }
  }
}

/** Short and bright, for a melody of fast notes. */
export function lead(
  pool: VoicePool,
  at: number,
  note: number,
  seconds: number,
  level: number
): void {
  for (const detune of [-10, 10]) {
    pool.play(at, {
      wave: 'sawtooth',
      freq: midiToFreq(note),
      detune,
      peak: 0.1 * level,
      attack: 0.004,
      hold: Math.min(seconds, 0.12) * 0.6,
      release: 0.11,
      filter: { type: 'lowpass', from: 6500, to: 2500, q: 1.2 },
      pan: detune > 0 ? 0.35 : -0.35,
      wet: true,
    });
  }
}

/** The chord of the bar, held for `seconds`. */
export function pad(
  pool: VoicePool,
  at: number,
  chord: readonly number[],
  seconds: number
): void {
  const attack = 0.12;
  chord.forEach((note, index) => {
    const side = index % 2 === 0 ? -1 : 1;
    pool.play(at, {
      wave: 'sawtooth',
      freq: midiToFreq(note),
      detune: side * 7,
      peak: 0.035,
      attack,
      hold: Math.max(seconds - attack, 0),
      release: 0.4,
      filter: { type: 'lowpass', from: 1800 },
      pan: side * 0.5,
      wet: true,
      priority: 'key',
    });
  });
}
