/**
 * What the music plays in each stage, as text patterns of one bar.
 * The style is fast trance: a kick on every beat and a bass that rolls
 * through the steps between the kicks.
 *
 * One character is a sixteenth note and `.` is a rest.
 * Drums and chords: `x` is a loud hit and `o` a soft one.
 * Bass: the number is the octave above the bass note of the chord.
 * Arp: the number is a note of the chord, from low to high over octaves.
 * Lead: the mark is a step of the pentatonic scale in base 36, so `a` is 10.
 */
import { STAGES } from '../core/stages';

export const STEPS_PER_BAR = 16;
/** The last bar of a phrase plays the drum fill. A melody is 1 or 2 phrases. */
export const PHRASE_BARS = 4;

const FIRST_BPM = 140;
const BPM_STEP = 2.2;
/** From this stage on, the tempo grows more slowly, or it is too fast to enjoy. */
const LATE_STAGE = 10;
const LATE_BPM_STEP = 1;
const LOBBY_BPM = 126;

const SOFT_HIT = 0.55;
/** A melody note comes again after 3 steps, as a soft echo. */
const ECHO_STEPS = 3;

/** `[first stage, pattern]`. A pattern stays until the next one of its layer. */
type Plan<Pattern> = readonly (readonly [number, Pattern])[];
type LayerPlan = Plan<string>;

const KICK: LayerPlan = [
  [0, 'x...x...x...x...'],
  [9, 'x...x...x...x.o.'],
  [10, 'x...x..ox...x.o.'],
  [14, 'x...x..ox...x.oo'],
];

const OPEN_HAT: LayerPlan = [
  [0, '..x...x...x...x.'],
  [12, '..x...x...x.o.x.'],
];

const CLAP: LayerPlan = [
  [1, '....x.......x...'],
  [10, '....x..o....x..o'],
  [17, '....x..o.o..x..o'],
];

const HAT: LayerPlan = [
  [2, '.o.o.o.o.o.o.o.o'],
  [7, 'xo.oxo.oxo.oxo.o'],
  [10, 'xoooxoooxoooxooo'],
];

const BASS: LayerPlan = [
  [0, '.000.000.000.000'],
  [3, '.001.001.001.011'],
  [8, '.011.001.011.011'],
  [15, '.011.011.101.011'],
];

/** Three steps, three steps, two steps: the rhythm that pushes a bar on. */
const STAB: LayerPlan = [
  [2, 'x..x..x.x..x..x.'],
  [10, 'x..x..x.x..x.ox.'],
  [13, 'x..x.ox.x..x.ox.'],
];

const ARP: LayerPlan = [
  [5, '0..2..3.0..2..3.'],
  [7, '0213021302130213'],
  [10, '0214021402140214'],
  [11, '0241024102410241'],
  [16, '0124013402140234'],
];

/** The main notes of the melody alone, one on each beat. */
const MOTIF = [
  '5...9...8...7...',
  '5...8...7...6...',
  '5...9...a...9...',
  '5...8...7...8.7.',
];

/** One low note that repeats, and a melody that jumps away from it. */
const MELODY = [
  '5.5.9.5.8.5.7.5.',
  '5.5.8.5.7.5.6.5.',
  '5.5.9.5.a.5.9.5.',
  '5.5.8.5.7.5.8.7.',
  '5.5.9.5.a.5.9.5.',
  '5.5.8.5.b.5.a.5.',
  '5.5.9.5.a.5.b.a.',
  '5.5.8.5.7.5.8.9.',
];

/** The same shape, higher: in the second phrase the low note moves up too. */
const HIGH_MELODY = [
  '5.5.9.5.a.5.9.5.',
  '5.5.8.5.9.5.8.5.',
  '5.5.a.5.b.5.a.5.',
  '5.5.9.5.8.5.9.a.',
  '7.7.a.7.b.7.a.7.',
  '7.7.9.7.a.7.9.7.',
  '5.5.9.5.a.5.b.a.',
  '5.5.8.5.7.5.89a.',
];

/** Two low notes after each melody note: the fastest one. */
const FAST_MELODY = [
  '9.55a.559.558.55',
  '8.559.558.557.55',
  '9.55a.55b.55a.55',
  '8.559.55a.559.57',
  '9.55a.559.558.55',
  '8.559.558.557.55',
  'a.55b.55a.559.55',
  '8.557.558.559.ab',
];

/** The fast rhythm at the top of the scale, only for the last stage. */
const FINAL_MELODY = [
  'a.77b.77a.779.77',
  '9.77a.779.778.77',
  'a.77b.77a.77b.77',
  '9.77a.77b.77a.9b',
  'b.77a.77b.77a.77',
  'a.779.77a.779.77',
  '9.77a.77b.77a.77',
  '8.779.77a.77b.ab',
];

const LEAD: Plan<readonly string[]> = [
  [3, MOTIF],
  [4, MELODY],
  [6, HIGH_MELODY],
  [9, FAST_MELODY],
  [18, FINAL_MELODY],
];

/** The last bar of a phrase: the kick stops and the snare rolls into the next. */
const FILL_KICK: LayerPlan = [[1, 'x...x...x.......']];
const FILL_SNARE: LayerPlan = [
  [0, '............ooxx'],
  [1, '........o.o.oxxx'],
];

const PAD_FROM = 1;
const RISER_FROM = 2;
const ECHO_FROM = 8;

/** A note of a pattern, and the steps to the next mark or to the bar line. */
export interface PatternNote {
  readonly value: number;
  readonly steps: number;
}

/** One entry for each step. `null` is a rest. */
export type NoteBar = readonly (PatternNote | null)[];

export interface Arrangement {
  bpm: number;
  /** Loudness 0 to 1 for each step. 0 is a rest. */
  kick: readonly number[];
  clap: readonly number[];
  hat: readonly number[];
  openHat: readonly number[];
  stab: readonly number[];
  /** The drums of the last bar of a phrase. */
  fillKick: readonly number[];
  fillSnare: readonly number[];
  bass: NoteBar;
  /** Notes of the chord for each step. -1 is a rest. */
  arp: readonly number[];
  /** One list for each bar of the melody. Empty without a melody. */
  lead: readonly NoteBar[];
  /** Each melody note comes again after this many steps. 0 is no echo. */
  echoSteps: number;
  pad: boolean;
  /** A noise that climbs through the last bar of each second phrase. */
  riser: boolean;
}

const REST_BAR = '.'.repeat(STEPS_PER_BAR);

function patternAt<Pattern>(
  plan: Plan<Pattern>,
  stageIndex: number
): Pattern | undefined {
  return plan.filter(([from]) => from <= stageIndex).at(-1)?.[1];
}

const loudness = (pattern = REST_BAR): number[] =>
  Array.from(pattern, mark => (mark === 'x' ? 1 : mark === 'o' ? SOFT_HIT : 0));

const chordNotes = (pattern = REST_BAR): number[] =>
  Array.from(pattern, mark => (mark === '.' ? -1 : Number(mark)));

function noteBar(pattern = REST_BAR): NoteBar {
  return Array.from(pattern, (mark, step) => {
    if (mark === '.') return null;
    let next = step + 1;
    while (next < pattern.length && pattern[next] === '.') next++;
    return { value: parseInt(mark, 36), steps: next - step };
  });
}

const ARRANGEMENTS: readonly Arrangement[] = STAGES.map(({ index }) => {
  const kick = patternAt(KICK, index);
  return {
    bpm:
      FIRST_BPM +
      Math.min(index, LATE_STAGE) * BPM_STEP +
      Math.max(index - LATE_STAGE, 0) * LATE_BPM_STEP,
    kick: loudness(kick),
    clap: loudness(patternAt(CLAP, index)),
    hat: loudness(patternAt(HAT, index)),
    openHat: loudness(patternAt(OPEN_HAT, index)),
    stab: loudness(patternAt(STAB, index)),
    fillKick: loudness(patternAt(FILL_KICK, index) ?? kick),
    fillSnare: loudness(patternAt(FILL_SNARE, index)),
    bass: noteBar(patternAt(BASS, index)),
    arp: chordNotes(patternAt(ARP, index)),
    lead: (patternAt(LEAD, index) ?? []).map(noteBar),
    echoSteps: index >= ECHO_FROM ? ECHO_STEPS : 0,
    pad: index >= PAD_FROM,
    riser: index >= RISER_FROM,
  };
});

export function arrangementFor(stageIndex: number): Arrangement {
  return ARRANGEMENTS[stageIndex] ?? (ARRANGEMENTS[0] as Arrangement);
}

const LOBBY_KICK = 'o...o...o...o...';

/** The menu and the end of a run: the same beat, slower and soft. */
export const LOBBY: Arrangement = {
  bpm: LOBBY_BPM,
  kick: loudness(LOBBY_KICK),
  clap: loudness('....o.......o...'),
  hat: loudness(),
  openHat: loudness('..o...o...o...o.'),
  stab: loudness(),
  fillKick: loudness(LOBBY_KICK),
  fillSnare: loudness(),
  bass: noteBar('.000.000.000.000'),
  arp: chordNotes(),
  lead: [],
  echoSteps: 0,
  pad: true,
  riser: false,
};

/** Seconds of one sixteenth note. */
export const stepSeconds = (bpm: number): number => 60 / bpm / 4;
