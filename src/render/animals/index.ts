import { cat } from './cat';
import { dragon } from './dragon';
import { fox } from './fox';
import { lion } from './lion';
import { panda } from './panda';
import { rabbit } from './rabbit';
import { spiritFox } from './spiritFox';
import { stag } from './stag';
import { tiger } from './tiger';
import { unicorn } from './unicorn';
import { wolf } from './wolf';
import type { AnimalFace } from './types';

/** One animal for each stage, in the order of `STAGES`. */
const ANIMALS: readonly AnimalFace[] = [
  rabbit,
  cat,
  fox,
  panda,
  wolf,
  tiger,
  lion,
  stag,
  spiritFox,
  unicorn,
  dragon,
];

export const animalOf = (stageIndex: number): AnimalFace =>
  ANIMALS[stageIndex] ?? rabbit;
