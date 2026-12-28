/**
 * The stages of a run (the player reads "level"). The score decides the stage.
 * Each stage has its own animal and colours, so that the player sees how far
 * they got.
 */

export interface StagePalette {
  /** Background gradient: top and bottom. Hex colours. */
  bgTop: string;
  bgBottom: string;
  /** Main accent: HUD highlights, the ring of the target, particles. */
  accent: string;
  /** Second accent, for gradients and a second kind of particle. */
  accentAlt: string;
  /**
   * Hue range in degrees for the fill of a target. `hueTo` can be above 360.
   * Keep it away from the colours of the bonus circles and of the next level.
   */
  hueFrom: number;
  hueTo: number;
}

export interface StageDef {
  index: number;
  name: string;
  /** The stage starts at this score. */
  minScore: number;
  palette: StagePalette;
}

/** The score at which each stage starts. The way to a late stage is longer. */
const MIN_SCORES = [
  0, 2500, 5000, 7500, 10000, 12500, 15000, 17500, 20000, 22500, 25000, 30000,
  35000, 40000, 45000, 50000, 60000, 75000, 100000,
] as const;

const stage = (
  index: number,
  name: string,
  palette: StagePalette
): StageDef => ({
  index,
  name,
  minScore: MIN_SCORES[index] ?? Infinity,
  palette,
});

/** Each stage has its own animal. The last one starts at 100000 points. */
export const STAGES: readonly StageDef[] = [
  stage(0, 'Bunny Meadow', {
    bgTop: '#0b1f33',
    bgBottom: '#1d4a3a',
    accent: '#8df0a0',
    accentAlt: '#ffc2dd',
    hueFrom: 312,
    hueTo: 326,
  }),
  stage(1, 'Alley Cat', {
    bgTop: '#0d1030',
    bgBottom: '#33265e',
    accent: '#ffb35c',
    accentAlt: '#8f9bff',
    hueFrom: 14,
    hueTo: 24,
  }),
  stage(2, 'Autumn Fox', {
    bgTop: '#220f14',
    bgBottom: '#6a2c14',
    accent: '#ff8a3d',
    accentAlt: '#ffd9a0',
    hueFrom: 350,
    hueTo: 360,
  }),
  stage(3, 'Bamboo Panda', {
    bgTop: '#06231f',
    bgBottom: '#17523a',
    accent: '#b6f06a',
    accentAlt: '#ffffff',
    hueFrom: 80,
    hueTo: 100,
  }),
  stage(4, 'Moon Wolf', {
    bgTop: '#0a1430',
    bgBottom: '#2c4a78',
    accent: '#a9c8ff',
    accentAlt: '#ffffff',
    hueFrom: 212,
    hueTo: 228,
  }),
  stage(5, 'Jungle Tiger', {
    bgTop: '#04201a',
    bgBottom: '#0f4a2a',
    accent: '#ff9b2f',
    accentAlt: '#5dffa0',
    hueFrom: 12,
    hueTo: 22,
  }),
  stage(6, 'Sun Lion', {
    bgTop: '#2b0f12',
    bgBottom: '#8a3a12',
    accent: '#ffc04d',
    accentAlt: '#ff6b4a',
    hueFrom: 345,
    hueTo: 358,
  }),
  stage(7, 'Aurora Stag', {
    bgTop: '#03141f',
    bgBottom: '#0b4a4a',
    accent: '#6dffc0',
    accentAlt: '#b48bff',
    hueFrom: 125,
    hueTo: 140,
  }),
  stage(8, 'Spirit Fox', {
    bgTop: '#1a0626',
    bgBottom: '#5a1048',
    accent: '#ff6fae',
    accentAlt: '#ffe0f0',
    hueFrom: 296,
    hueTo: 310,
  }),
  stage(9, 'Storm Unicorn', {
    bgTop: '#0a0620',
    bgBottom: '#3a1a80',
    accent: '#b79bff',
    accentAlt: '#7df9ff',
    hueFrom: 236,
    hueTo: 250,
  }),
  stage(10, 'Star Dragon', {
    bgTop: '#000006',
    bgBottom: '#1c0b3a',
    accent: '#ffffff',
    accentAlt: '#ffd700',
    hueFrom: 0,
    hueTo: 360,
  }),
  stage(11, 'Cosmic Whale', {
    bgTop: '#00050f',
    bgBottom: '#06395e',
    accent: '#5fd8ff',
    accentAlt: '#c9a6ff',
    hueFrom: 335,
    hueTo: 350,
  }),
  stage(12, 'Crystal Mammoth', {
    bgTop: '#0b0a24',
    bgBottom: '#463a80',
    accent: '#dfe8ff',
    accentAlt: '#ff9ff0',
    hueFrom: 96,
    hueTo: 112,
  }),
  stage(13, 'Thunder Griffin', {
    bgTop: '#07060c',
    bgBottom: '#4a3510',
    accent: '#ffe27a',
    accentAlt: '#8fb4ff',
    hueFrom: 218,
    hueTo: 232,
  }),
  stage(14, 'World Turtle', {
    bgTop: '#0a0418',
    bgBottom: '#0d4a3a',
    accent: '#7dffb0',
    accentAlt: '#ffb3e6',
    hueFrom: 304,
    hueTo: 322,
  }),
  stage(15, 'Astral Bear', {
    bgTop: '#03061c',
    bgBottom: '#1d2a6e',
    accent: '#a9b8ff',
    accentAlt: '#ffd59a',
    hueFrom: 10,
    hueTo: 20,
  }),
  stage(16, 'Void Panther', {
    bgTop: '#020203',
    bgBottom: '#2a0838',
    accent: '#ff5cf0',
    accentAlt: '#4df0ff',
    hueFrom: 78,
    hueTo: 94,
  }),
  stage(17, 'Galaxy Kraken', {
    bgTop: '#04010c',
    bgBottom: '#0b4450',
    accent: '#ff8f6b',
    accentAlt: '#52ffe0',
    hueFrom: 226,
    hueTo: 242,
  }),
  stage(18, 'Infinity Phoenix', {
    bgTop: '#12000a',
    bgBottom: '#7a1c0a',
    accent: '#fff1c4',
    accentAlt: '#ff5a3c',
    hueFrom: 0,
    hueTo: 360,
  }),
];

export const LAST_STAGE_INDEX = STAGES.length - 1;

/** The stage for an index. An index outside the list gives the nearest stage. */
export function getStage(index: number): StageDef {
  const clamped = Math.min(Math.max(Math.trunc(index), 0), LAST_STAGE_INDEX);
  return STAGES[clamped] as StageDef;
}

/** The index of the stage that a score is in. */
export function stageIndexForScore(score: number): number {
  let index = 0;
  for (const def of STAGES) {
    if (score >= def.minScore) index = def.index;
  }
  return index;
}

/** 0 to 1: how far a score is from its stage to the next. 1 on the last stage. */
export function stageProgressForScore(score: number): number {
  const index = stageIndexForScore(score);
  if (index >= LAST_STAGE_INDEX) return 1;
  const from = getStage(index).minScore;
  const to = getStage(index + 1).minScore;
  return Math.min(Math.max((score - from) / (to - from), 0), 1);
}
