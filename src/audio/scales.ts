/**
 * The harmony of the game. Notes are MIDI numbers (69 is A4, 440 Hz).
 *
 * Each stage has a minor root. The hit melody uses the major pentatonic scale
 * on the relative major, which has the same five notes as the minor pentatonic
 * of the root. All pads and arpeggios use only these notes too, so every hit
 * fits every chord.
 */

const SEMITONES = 12;
const MAJOR_PENTATONIC = [0, 2, 4, 7, 9] as const;
const RELATIVE_MAJOR = 3;
const STAGE_0_ROOT = 9; // A
const FIFTH = 7;

/** Two octaves of the pentatonic scale, with the top note. */
const MELODY_STEPS = 11;
/** A long streak wraps to here, not to the start: it must not feel like a reset. */
const MELODY_WRAP_TO = 3;

export interface Chord {
  /** Bass note, in semitones above the root of the stage. */
  bass: number;
  /** Upper notes, in semitones above the root. */
  tones: readonly number[];
}

/** Each chord leaves out another note of the five, so the pad always moves. */
const MINOR: Chord = { bass: 0, tones: [0, 3, 7, 10] };
const THIRD: Chord = { bass: 3, tones: [3, 5, 7, 10] };
const FOURTH: Chord = { bass: 5, tones: [0, 3, 5, 10] };
const SIXTH: Chord = { bass: 8, tones: [0, 3, 5, 7] };
const SEVENTH: Chord = { bass: 10, tones: [0, 5, 7, 10] };

/** One chord for each bar. The stages take the sets in turn. */
const PROGRESSIONS: readonly (readonly Chord[])[] = [
  [MINOR, SIXTH, THIRD, SEVENTH],
  [SIXTH, SEVENTH, MINOR, THIRD],
  [MINOR, THIRD, SEVENTH, FOURTH],
  [SIXTH, THIRD, SEVENTH, MINOR],
];

export function midiToFreq(note: number): number {
  return 440 * 2 ** ((note - 69) / SEMITONES);
}

/** Moves a note by octaves into the octave that starts at `low`. */
export function foldInto(note: number, low: number): number {
  return low + ((((note - low) % SEMITONES) + SEMITONES) % SEMITONES);
}

/** Semitones above the root for a step of the scale. The steps go on over octaves. */
export function pentatonic(degree: number): number {
  const size = MAJOR_PENTATONIC.length;
  const octave = Math.floor(degree / size);
  return (MAJOR_PENTATONIC[degree - octave * size] ?? 0) + octave * SEMITONES;
}

/**
 * The minor root of a stage. Each stage goes up a fifth: the key sounds
 * brighter, but the old and the new scale share four of their five notes.
 */
export function stageRoot(stageIndex: number): number {
  return (STAGE_0_ROOT + stageIndex * FIFTH) % SEMITONES;
}

/** The first note of the hit melody, near middle C. */
export function melodyRoot(stageIndex: number): number {
  return foldInto(stageRoot(stageIndex) + RELATIVE_MAJOR, 58);
}

/** The scale step for a streak: it climbs, then loops in the upper part. */
export function melodyDegree(streak: number): number {
  const step = Math.max(streak, 1) - 1;
  if (step < MELODY_STEPS) return step;
  return (
    MELODY_WRAP_TO + ((step - MELODY_STEPS) % (MELODY_STEPS - MELODY_WRAP_TO))
  );
}

export function chordAt(stageIndex: number, bar: number): Chord {
  const set = PROGRESSIONS[stageIndex % PROGRESSIONS.length] ?? [];
  return set[bar % set.length] ?? MINOR;
}

/** The chord as close notes from `low` up, so that the chords change smoothly. */
export function voiceChord(root: number, chord: Chord, low: number): number[] {
  return chord.tones
    .map(tone => foldInto(root + tone, low))
    .sort((a, b) => a - b);
}
