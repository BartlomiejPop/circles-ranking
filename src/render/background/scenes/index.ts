import { getStage } from '../../../core/stages';
import type { Scene, SceneFactory } from '../types';
import { createAlleyCat } from './alleyCat';
import { createAstralBear } from './astralBear';
import { createAuroraStag } from './auroraStag';
import { createAutumnFox } from './autumnFox';
import { createBambooPanda } from './bambooPanda';
import { createBunnyMeadow } from './bunnyMeadow';
import { createCosmicWhale } from './cosmicWhale';
import { createCrystalMammoth } from './crystalMammoth';
import { createGalaxyKraken } from './galaxyKraken';
import { createInfinityPhoenix } from './infinityPhoenix';
import { createJungleTiger } from './jungleTiger';
import { createMoonWolf } from './moonWolf';
import { createSpiritFox } from './spiritFox';
import { createStarDragon } from './starDragon';
import { createStormUnicorn } from './stormUnicorn';
import { createSunLion } from './sunLion';
import { createThunderGriffin } from './thunderGriffin';
import { createVoidPanther } from './voidPanther';
import { createWorldTurtle } from './worldTurtle';

/** One scene for each stage, in the order of `STAGES`. */
const SCENES: readonly SceneFactory[] = [
  createBunnyMeadow,
  createAlleyCat,
  createAutumnFox,
  createBambooPanda,
  createMoonWolf,
  createJungleTiger,
  createSunLion,
  createAuroraStag,
  createSpiritFox,
  createStormUnicorn,
  createStarDragon,
  createCosmicWhale,
  createCrystalMammoth,
  createThunderGriffin,
  createWorldTurtle,
  createAstralBear,
  createVoidPanther,
  createGalaxyKraken,
  createInfinityPhoenix,
];

export function createScene(stageIndex: number): Scene {
  const create = SCENES[stageIndex] ?? createBunnyMeadow;
  return create(getStage(stageIndex).palette);
}
