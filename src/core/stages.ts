/**
 * The stages of a run. The score decides the stage. Each stage has its own
 * colours, so that the player sees how far they got.
 */

export interface StagePalette {
  /** Background gradient: top and bottom. Hex colours. */
  bgTop: string;
  bgBottom: string;
  /** Main accent: HUD highlights, the ring of the target, particles. */
  accent: string;
  /** Second accent, for gradients and a second kind of particle. */
  accentAlt: string;
  /** Hue range in degrees for the fill of a target. `hueTo` can be above 360. */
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

const stage = (
  index: number,
  name: string,
  minScore: number,
  palette: StagePalette
): StageDef => ({ index, name, minScore, palette });

export const STAGES: readonly StageDef[] = [
  stage(0, 'Warm-up', 0, {
    bgTop: '#0b1026',
    bgBottom: '#1a1f4d',
    accent: '#5ad1ff',
    accentAlt: '#7c8cff',
    hueFrom: 190,
    hueTo: 230,
  }),
  stage(1, 'Spark', 40, {
    bgTop: '#0a1a2b',
    bgBottom: '#0f3b56',
    accent: '#4dfbd2',
    accentAlt: '#3fa9ff',
    hueFrom: 150,
    hueTo: 200,
  }),
  stage(2, 'Pulse', 130, {
    bgTop: '#120e33',
    bgBottom: '#2b1763',
    accent: '#a78bfa',
    accentAlt: '#f0abfc',
    hueFrom: 250,
    hueTo: 290,
  }),
  stage(3, 'Neon', 250, {
    bgTop: '#1a0b2e',
    bgBottom: '#4a0f5c',
    accent: '#ff5fd2',
    accentAlt: '#7df9ff',
    hueFrom: 290,
    hueTo: 330,
  }),
  stage(4, 'Blaze', 390, {
    bgTop: '#2a0a12',
    bgBottom: '#6b1d0f',
    accent: '#ff8a3d',
    accentAlt: '#ffd23f',
    hueFrom: 10,
    hueTo: 45,
  }),
  stage(5, 'Storm', 560, {
    bgTop: '#06141f',
    bgBottom: '#0d3b4f',
    accent: '#38e8ff',
    accentAlt: '#f5ff6b',
    hueFrom: 180,
    hueTo: 210,
  }),
  stage(6, 'Aurora', 770, {
    bgTop: '#04201c',
    bgBottom: '#0b4a3a',
    accent: '#5dffa0',
    accentAlt: '#b48bff',
    hueFrom: 120,
    hueTo: 170,
  }),
  stage(7, 'Nova', 1060, {
    bgTop: '#1f0a2e',
    bgBottom: '#5c1048',
    accent: '#ff4f8b',
    accentAlt: '#ffc857',
    hueFrom: 330,
    hueTo: 380,
  }),
  stage(8, 'Hyperspace', 1420, {
    bgTop: '#050510',
    bgBottom: '#1b0b4f',
    accent: '#8ab4ff',
    accentAlt: '#ffffff',
    hueFrom: 210,
    hueTo: 260,
  }),
  stage(9, 'Supernova', 1920, {
    bgTop: '#2b1400',
    bgBottom: '#7a3b00',
    accent: '#ffd447',
    accentAlt: '#ff7a59',
    hueFrom: 35,
    hueTo: 55,
  }),
  stage(10, 'Mythic', 2600, {
    bgTop: '#14001f',
    bgBottom: '#3d0066',
    accent: '#e879f9',
    accentAlt: '#5eead4',
    hueFrom: 280,
    hueTo: 320,
  }),
  stage(11, 'Infinity', 3500, {
    bgTop: '#000000',
    bgBottom: '#1a1a2e',
    accent: '#ffffff',
    accentAlt: '#ffd700',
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
