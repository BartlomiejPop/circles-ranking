/** See `level.html`. */
import { BONUS_COLORS } from '../src/core/config';
import { getStage, STAGES } from '../src/core/stages';
import type { BonusKind, CircleState, GameState } from '../src/core/types';
import { drawBonusCircle } from '../src/render/bonusCircle';
import { createBackground } from '../src/render/background';
import { createRenderer } from '../src/render/renderer';
import { SpriteStore } from '../src/render/sprites';
import { drawTarget } from '../src/render/target';

const query = new URLSearchParams(location.search);
const number = (name: string, fallback: number): number =>
  Number(query.get(name) ?? fallback);

const targetAt = (
  id: number,
  x: number,
  y: number,
  radius: number
): CircleState => ({
  id,
  kind: 'target',
  x,
  y,
  radius,
  ageMs: 500,
  lifeMs: null,
});

const stateFor = (
  stageIndex: number,
  stageProgress: number,
  circles: CircleState[]
): GameState => ({
  phase: 'playing',
  width: 390,
  height: 760,
  elapsedMs: 30_000,
  score: getStage(stageIndex).minScore,
  hits: 10,
  streak: 10,
  multiplier: 2,
  multiplierProgress: 0.3,
  limitMs: 820,
  timeLeftMs: 620,
  stageIndex,
  stageProgress,
  fever: { charge: 0.3, active: false, remainingMs: 0 },
  freezeMs: 0,
  shields: 0,
  bestScore: 0,
  beatBest: false,
  circles,
});

const BONUS_KINDS = Object.keys(BONUS_COLORS) as BonusKind[];

const bonusAt = (index: number, x: number, y: number): CircleState => ({
  ...targetAt(5, x, y, 44),
  kind: BONUS_KINDS[index % BONUS_KINDS.length]!,
  lifeMs: 1600,
});

const canvas = document.createElement('canvas');
document.body.append(canvas);

if (query.has('circles')) {
  canvas.id = 'circles';
  canvas.width = 1100;
  canvas.height = 700;
  const ctx = canvas.getContext('2d')!;
  const sprites = new SpriteStore();
  const view = { clock: 900, ageMs: 900, calm: false };
  STAGES.forEach(({ index, palette }) => {
    const x = 92 + (index % 6) * 183;
    const y = 120 + Math.floor(index / 6) * 350;
    ctx.fillStyle = palette.bgBottom;
    ctx.fillRect(x - 91, y - 119, 182, 348);
    const big = targetAt(3, x, y, 50);
    drawTarget(ctx, sprites, big, stateFor(index, 0, [big]), view);
    drawBonusCircle(ctx, sprites, bonusAt(index, x, y + 160), view);
  });
} else {
  const options = { reducedMotion: query.has('calm'), screenShake: false };
  const renderer = createRenderer(canvas, createBackground(options), options);
  renderer.resize();
  const stage = number('stage', 0);
  const state = stateFor(stage, number('crowd', 0.9), [
    targetAt(3, 200, 420, 46),
    bonusAt(stage, 290, 250),
  ]);
  for (let ms = 0; ms < number('t', 4) * 1000; ms += 16) {
    renderer.render(state, 16);
  }
  const loop = (): void => {
    renderer.render(state, 16);
    requestAnimationFrame(loop);
  };
  if (query.has('live')) loop();
}
