/** Small synthesis recipes. The effects and the music build their sounds from them. */
import type { VoicePool, VoicePriority } from './voices';

/** A soft marimba: a warm body, and a short overtone for the stick. */
export function mallet(
  pool: VoicePool,
  at: number,
  freq: number,
  peak: number,
  priority: VoicePriority = 'normal',
  release = 0.38
): void {
  pool.play(at, {
    wave: 'triangle',
    freq,
    peak,
    release,
    filter: { type: 'lowpass', from: freq * 5, to: freq * 1.5 },
    wet: true,
    priority,
  });
  pool.play(at, {
    wave: 'sine',
    freq: freq * 4,
    peak: peak * 0.22,
    attack: 0.002,
    release: 0.07,
    priority: 'extra',
  });
}

/** A clear, thin bell. */
export function chime(
  pool: VoicePool,
  at: number,
  freq: number,
  peak: number,
  release = 0.45,
  priority: VoicePriority = 'normal'
): void {
  pool.play(at, { wave: 'sine', freq, peak, release, wet: true, priority });
}

/** A real bell: the overtones are not in tune with the note. */
export function bell(
  pool: VoicePool,
  at: number,
  freq: number,
  peak: number
): void {
  chime(pool, at, freq, peak, 1.1);
  chime(pool, at, freq * 2.76, peak * 0.3, 0.5, 'extra');
  chime(pool, at, freq * 5.4, peak * 0.12, 0.2, 'extra');
}

/** One note of a soft synth brass chord. */
export function brass(
  pool: VoicePool,
  at: number,
  freq: number,
  peak: number,
  hold: number,
  release: number
): void {
  pool.play(at, {
    wave: 'sawtooth',
    freq,
    peak,
    attack: 0.015,
    hold,
    release,
    filter: { type: 'lowpass', from: freq * 6, to: freq * 2 },
    wet: true,
  });
}

/** Air that moves up or down, for risers and falls. */
export function whoosh(
  pool: VoicePool,
  at: number,
  from: number,
  to: number,
  duration: number,
  peak: number
): void {
  pool.play(at, {
    wave: 'noise',
    peak,
    attack: duration * 0.6,
    release: duration * 0.4,
    filter: { type: 'bandpass', from, to, q: 1.2 },
    wet: true,
  });
}

/** A sine that slides, for drops, thuds and booms. */
export function slide(
  pool: VoicePool,
  at: number,
  from: number,
  to: number,
  duration: number,
  peak: number
): void {
  pool.play(at, {
    wave: 'sine',
    freq: from,
    toFreq: to,
    peak,
    attack: 0.006,
    release: duration,
  });
}
