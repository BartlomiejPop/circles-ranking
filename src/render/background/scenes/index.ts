import { getStage } from '../../../core/stages';
import type { Scene, SceneFactory } from '../types';
import { createAurora } from './aurora';
import { createBlaze } from './blaze';
import { createHyperspace } from './hyperspace';
import { createInfinity } from './infinity';
import { createMythic } from './mythic';
import { createNeon } from './neon';
import { createNova } from './nova';
import { createPulse } from './pulse';
import { createSpark } from './spark';
import { createStorm } from './storm';
import { createSupernova } from './supernova';
import { createWarmUp } from './warmUp';

interface SceneEntry {
  create: SceneFactory;
  /**
   * Strength of the dark veil over the finished scene, 0 to 1. The target
   * must always be the brightest thing on the screen.
   */
  veil: number;
}

/** One scene for each stage, in the order of `STAGES`. */
const SCENES: readonly SceneEntry[] = [
  { create: createWarmUp, veil: 0 },
  { create: createSpark, veil: 0.15 },
  { create: createPulse, veil: 0 },
  { create: createNeon, veil: 0 },
  { create: createBlaze, veil: 0.2 },
  { create: createStorm, veil: 0.1 },
  { create: createAurora, veil: 0.2 },
  { create: createNova, veil: 0.15 },
  { create: createHyperspace, veil: 0 },
  { create: createSupernova, veil: 0.32 },
  { create: createMythic, veil: 0 },
  { create: createInfinity, veil: 0 },
];

export function createScene(stageIndex: number): Scene {
  const create = SCENES[stageIndex]?.create ?? createWarmUp;
  return create(getStage(stageIndex).palette);
}

export function veilOf(stageIndex: number): number {
  return SCENES[stageIndex]?.veil ?? 0;
}
