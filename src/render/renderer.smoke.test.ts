// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getStage, STAGES } from '../core/stages';
import type {
  CircleKind,
  CircleState,
  GameEvent,
  GameEventType,
  GamePhase,
  GameState,
  RunSummary,
} from '../core/types';
import { MAX_PARTICLES, ParticleSystem } from './particles';
import { createRenderer } from './renderer';
import { SpriteStore } from './sprites';
import type { BackgroundLayer, RenderOptions } from './types';

const KINDS: CircleKind[] = ['target', 'time', 'gold', 'freeze', 'shield'];
const FRAME_MS = 1000 / 60;

/** Where the radius arguments are. A real canvas throws when one is negative. */
const RADIUS_ARGS: Record<string, number[]> = {
  arc: [2],
  ellipse: [2, 3],
  createRadialGradient: [2, 5],
};

interface FakeContext {
  ctx: CanvasRenderingContext2D;
  calls: Map<string, number>;
  problems: string[];
  /** The texts, with the alpha at the time of the call. */
  texts: { text: string; alpha: number }[];
  depth: () => number;
}

/** Takes every call and notes each value that a real canvas would refuse. */
function createFakeContext(): FakeContext {
  const calls = new Map<string, number>();
  const problems: string[] = [];
  const texts: FakeContext['texts'] = [];
  const values = new Map<string, unknown>();
  let depth = 0;

  const checkValue = (where: string, value: unknown): void => {
    if (typeof value === 'number' && !Number.isFinite(value)) {
      problems.push(`${where} got ${value}`);
    }
    if (typeof value === 'string' && /NaN|undefined|Infinity/.test(value)) {
      problems.push(`${where} got "${value}"`);
    }
    if (Array.isArray(value)) value.forEach(item => checkValue(where, item));
  };

  const gradient = {
    addColorStop(offset: number, color: string): void {
      checkValue('addColorStop', offset);
      checkValue('addColorStop', color);
      if (offset < 0 || offset > 1) problems.push(`stop at ${offset}`);
    },
  };

  const call = (name: string, args: unknown[]): unknown => {
    calls.set(name, (calls.get(name) ?? 0) + 1);
    args.forEach(arg => checkValue(name, arg));
    for (const index of RADIUS_ARGS[name] ?? []) {
      if ((args[index] as number) < 0) problems.push(`${name}: radius < 0`);
    }
    if (name === 'fillText') {
      texts.push({
        text: String(args[0]),
        alpha: Number(values.get('globalAlpha')),
      });
    }
    if (name === 'save') depth++;
    if (name === 'restore' && --depth < 0) problems.push('extra restore');
    return name.endsWith('Gradient') ? gradient : undefined;
  };

  const ctx = new Proxy(
    {},
    {
      get: (_, key) =>
        values.get(String(key)) ??
        ((...args: unknown[]) => call(String(key), args)),
      set: (_, key, value) => {
        const name = String(key);
        checkValue(name, value);
        if (name === 'globalAlpha' && (value < 0 || value > 1)) {
          problems.push(`globalAlpha is ${value}`);
        }
        if (name === 'shadowBlur' || name === 'filter') {
          problems.push(`${name} is too slow for a frame`);
        }
        values.set(name, value);
        return true;
      },
    }
  ) as CanvasRenderingContext2D;
  return { ctx, calls, problems, texts, depth: () => depth };
}

const createFakeBackground = () =>
  ({
    resize: vi.fn(),
    setInsets: vi.fn(),
    update: vi.fn(),
    draw: vi.fn(),
    handleEvent: vi.fn(),
    setOptions: vi.fn(),
  }) satisfies BackgroundLayer;

const circle = (
  kind: CircleKind,
  id: number,
  extra: Partial<CircleState> = {}
): CircleState => ({
  id,
  kind,
  x: 200 + id * 7,
  y: 300,
  radius: kind === 'target' ? 50 : 36,
  ageMs: 0,
  lifeMs: kind === 'target' ? null : 1500,
  ...extra,
});

const createState = (extra: Partial<GameState> = {}): GameState => ({
  phase: 'playing',
  width: 800,
  height: 600,
  elapsedMs: 0,
  score: 0,
  hits: 0,
  streak: 0,
  multiplier: 1,
  multiplierProgress: 0,
  limitMs: 1000,
  timeLeftMs: 1000,
  stageIndex: 0,
  stageProgress: 0,
  fever: { charge: 0, active: false, remainingMs: 0 },
  freezeMs: 0,
  shields: 0,
  bestScore: 0,
  beatBest: false,
  circles: KINDS.map((kind, id) => circle(kind, id)),
  ...extra,
});

const hit = (kind: CircleKind, id: number, fever: boolean): GameEvent => ({
  type: 'circleHit',
  circle: circle(kind, id),
  x: 210,
  y: 310,
  grade:
    kind === 'target'
      ? ((['perfect', 'great', 'good'] as const)[id % 3] ?? null)
      : null,
  clutch: id % 6 === 2,
  points: id % 7,
  reactionMs: 300,
  streak: id,
  multiplier: 1 + (id % 5),
  perfectChain: id % 9,
  score: id * 10,
  fever,
});

const summary: RunSummary = {
  score: 10,
  hits: 5,
  durationMs: 5000,
  maxStreak: 5,
  maxMultiplier: 1,
  stageIndex: 0,
  perfects: 1,
  greats: 2,
  goods: 2,
  clutches: 0,
  bestPerfectChain: 1,
  misclicks: 0,
  bonusHits: { time: 0, gold: 0, freeze: 0, shield: 0 },
  fevers: 0,
  shieldsUsed: 0,
  avgReactionMs: 300,
  fastestReactionMs: 200,
  lowestLimitMs: 950,
  accuracy: 1,
};

/** The type makes sure that a new event type is added here too. */
const EVENTS: { [T in GameEventType]: Extract<GameEvent, { type: T }>[] } = {
  runStarted: [{ type: 'runStarted', bestScore: 0 }],
  clockStarted: [{ type: 'clockStarted' }],
  circleSpawned: KINDS.map((kind, id) => ({
    type: 'circleSpawned',
    circle: circle(kind, id),
  })),
  circleHit: KINDS.flatMap((kind, id) =>
    [id, id + 1, id + 2].flatMap(n => [hit(kind, n, false), hit(kind, n, true)])
  ) as Extract<GameEvent, { type: 'circleHit' }>[],
  circleExpired: KINDS.map((kind, id) => ({
    type: 'circleExpired',
    circle: circle(kind, id),
  })),
  misclick: [{ type: 'misclick', x: 5, y: 5, lostStreak: 9 }],
  multiplierChanged: [
    { type: 'multiplierChanged', from: 1, to: 2 },
    { type: 'multiplierChanged', from: 5, to: 1 },
  ],
  stageUp: [{ type: 'stageUp', stageIndex: 3, stage: getStage(3) }],
  milestone: [
    { type: 'milestone', score: 50 },
    { type: 'milestone', score: 900 },
  ],
  newBest: [{ type: 'newBest', score: 60, previousBest: 50 }],
  timeBonus: [
    { type: 'timeBonus', amountMs: 100, limitMs: 1000, source: 'circle' },
    { type: 'timeBonus', amountMs: 0, limitMs: 1200, source: 'circle' },
    { type: 'timeBonus', amountMs: 40, limitMs: 900, source: 'stage' },
  ],
  feverStarted: [{ type: 'feverStarted', durationMs: 6000 }],
  feverEnded: [{ type: 'feverEnded' }],
  freezeStarted: [{ type: 'freezeStarted', durationMs: 3000 }],
  freezeEnded: [{ type: 'freezeEnded' }],
  shieldGained: [{ type: 'shieldGained', shields: 1 }],
  shieldBroken: [
    { type: 'shieldBroken', shields: 0, circle: circle('target', 4) },
  ],
  paused: [{ type: 'paused' }],
  resumed: [{ type: 'resumed' }],
  runAborted: [{ type: 'runAborted' }],
  gameOver: [{ type: 'gameOver', summary, circle: circle('target', 8) }],
};

/** `runAborted` comes last, because it clears the effects of the others. */
const ALL_EVENTS: GameEvent[] = Object.values(EVENTS)
  .flat()
  .sort(
    (a, b) => Number(a.type === 'runAborted') - Number(b.type === 'runAborted')
  );

function mouseMove(canvas: HTMLCanvasElement, x: number, y: number): void {
  const event = new Event('pointermove');
  Object.assign(event, { pointerType: 'mouse', offsetX: x, offsetY: y });
  canvas.dispatchEvent(event);
}

let fake: FakeContext;
let canvas: HTMLCanvasElement;
let size: { width: number; height: number };

beforeEach(() => {
  fake = createFakeContext();
  size = { width: 800, height: 600 };
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
    () => fake.ctx as never
  );
  canvas = document.createElement('canvas');
  Object.defineProperties(canvas, {
    clientWidth: { get: () => size.width },
    clientHeight: { get: () => size.height },
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

const OPTIONS: RenderOptions[] = [
  { reducedMotion: false, screenShake: true },
  { reducedMotion: false, screenShake: false },
  { reducedMotion: true, screenShake: true },
];

describe.each(OPTIONS)('renderer with %o', options => {
  it('draws 600 frames of a run through every stage', () => {
    const renderer = createRenderer(canvas, createFakeBackground(), options);
    for (let frame = 0; frame < 600; frame++) {
      const ageMs = (frame * FRAME_MS) % 1500;
      const state = createState({
        phase: frame < 40 ? 'ready' : 'playing',
        stageIndex: Math.floor((frame / 600) * STAGES.length),
        multiplier: 1 + (Math.floor(frame / 30) % 5),
        timeLeftMs: 1000 - ((frame * FRAME_MS) % 1000),
        fever: { charge: 1, active: frame % 200 > 100, remainingMs: 100 },
        freezeMs: frame % 150 > 110 ? 500 : 0,
        shields: frame % 90 > 45 ? 1 : 0,
        circles: KINDS.map((kind, i) =>
          circle(kind, i + Math.floor(frame / 20) * 5, { ageMs })
        ),
      });
      mouseMove(canvas, 100 + frame, 200 + Math.sin(frame / 9) * 80);
      const event = ALL_EVENTS[frame % ALL_EVENTS.length];
      if (event && event.type !== 'runAborted') renderer.handleEvent(event);
      renderer.render(state, FRAME_MS);
    }
    expect(fake.problems).toEqual([]);
    expect(fake.depth()).toBe(0);
  });

  it.each<GamePhase>(['idle', 'ready', 'playing', 'paused', 'over'])(
    'draws every event in the phase %s',
    phase => {
      const renderer = createRenderer(canvas, createFakeBackground(), options);
      const state = createState({ phase, stageIndex: 10, multiplier: 5 });
      for (const event of ALL_EVENTS) {
        renderer.handleEvent(event);
        for (let i = 0; i < 6; i++) renderer.render(state, FRAME_MS);
      }
      expect(fake.problems).toEqual([]);
      expect(fake.depth()).toBe(0);
    }
  );

  it('takes bad and zero values', () => {
    const renderer = createRenderer(canvas, createFakeBackground(), options);
    const states = [
      createState({ limitMs: 0, timeLeftMs: 0 }),
      createState({ circles: [] }),
      createState({ stageIndex: 99 }),
      createState({
        circles: KINDS.map((kind, id) =>
          circle(kind, id, { radius: 0, lifeMs: 0 })
        ),
      }),
      createState({
        circles: KINDS.map((kind, id) => circle(kind, id, { lifeMs: 0 })),
      }),
    ];
    for (const state of states) {
      for (const dt of [FRAME_MS, 0, 60_000, Number.NaN, -5]) {
        renderer.render(state, dt);
      }
    }
    expect(fake.problems).toEqual([]);
  });

  it('draws nothing at a size of 0 and draws again after that', () => {
    const background = createFakeBackground();
    const renderer = createRenderer(canvas, background, options);
    size = { width: 0, height: 0 };
    expect(renderer.resize()).toEqual({ width: 0, height: 0 });
    for (const event of ALL_EVENTS) {
      renderer.handleEvent(event);
      renderer.render(createState(), FRAME_MS);
    }
    expect(background.draw).not.toHaveBeenCalled();

    size = { width: 390, height: 844 };
    expect(renderer.resize()).toEqual(size);
    renderer.render(createState(), FRAME_MS);
    expect(background.draw).toHaveBeenCalledTimes(1);
    expect(fake.problems).toEqual([]);
  });
});

describe('renderer', () => {
  const options: RenderOptions = { reducedMotion: false, screenShake: true };

  it('hides the circles in a pause', () => {
    const renderer = createRenderer(canvas, createFakeBackground(), options);
    renderer.render(createState({ phase: 'paused' }), FRAME_MS);
    expect(fake.calls.get('drawImage')).toBeUndefined();
    renderer.render(createState({ phase: 'playing' }), FRAME_MS);
    expect(fake.calls.get('drawImage')).toBeGreaterThan(0);
  });

  /** The texts of the first frame after the events. */
  function textsAfter(events: GameEvent[], state = createState()) {
    const renderer = createRenderer(canvas, createFakeBackground(), options);
    for (const event of events) renderer.handleEvent(event);
    fake.texts.length = 0;
    renderer.render(state, FRAME_MS);
    return fake.texts;
  }

  it('shows the real amount of a time bonus', () => {
    const show = (amountMs: number, source: 'circle' | 'stage') =>
      textsAfter([
        hit('time', 1, false),
        { type: 'timeBonus', amountMs, limitMs: 1000, source },
      ]).map(item => item.text);
    expect(show(100, 'circle')).toEqual(['+0.1 s']);
    expect(show(40, 'circle')).toEqual(['+0.04 s']);
    expect(show(0, 'circle')).toEqual(['MAX']);
    expect(show(40, 'stage')).toEqual([]);
  });

  it('shows the chain on each fifth perfect hit only', () => {
    const show = (perfectChain: number) =>
      textsAfter([
        {
          ...hit('target', 1, false),
          grade: 'perfect',
          perfectChain,
        } as GameEvent,
      ]).map(item => item.text);
    expect(show(4)).toContain('PERFECT');
    expect(show(5)).toContain('PERFECT x5');
    expect(show(6)).toContain('PERFECT');
  });

  it('fades a text that is over the live target', () => {
    const event = hit('gold', 1, false);
    const alphaWithTargetAt = (x: number, y: number) =>
      textsAfter(
        [event],
        createState({ circles: [circle('target', 9, { x, y })] })
      )[0]?.alpha;
    expect(alphaWithTargetAt(210, 300)).toBeCloseTo(0.35);
    expect(alphaWithTargetAt(650, 500)).toBeCloseTo(1);
  });

  it('passes the size, the events and the options to the background', () => {
    const background = createFakeBackground();
    const renderer = createRenderer(canvas, background, options);
    expect(background.resize).toHaveBeenCalledWith(800, 600);
    const event: GameEvent = { type: 'paused' };
    renderer.handleEvent(event);
    expect(background.handleEvent).toHaveBeenCalledWith(event);
    const calm: RenderOptions = { reducedMotion: true, screenShake: false };
    renderer.setOptions(calm);
    expect(background.setOptions).toHaveBeenLastCalledWith(calm);
  });

  it('removes each listener that it added', () => {
    const add = vi.spyOn(canvas, 'addEventListener');
    const remove = vi.spyOn(canvas, 'removeEventListener');
    const addToWindow = vi.spyOn(window, 'addEventListener');
    const renderer = createRenderer(canvas, createFakeBackground(), options);
    renderer.destroy();
    expect(add).toHaveBeenCalled();
    expect(addToWindow).not.toHaveBeenCalled();
    for (const [type, listener] of add.mock.calls) {
      expect(remove).toHaveBeenCalledWith(type, listener);
    }
    expect(remove).toHaveBeenCalledTimes(add.mock.calls.length);
  });
});

describe('particles', () => {
  const burst = {
    kind: 'spark',
    x: 0,
    y: 0,
    colors: ['#ffffff'],
    speed: [10, 20],
    lifeMs: [100, 200],
    size: [1, 2],
  } as const;

  it('never go over the cap, and free their places', () => {
    const particles = new ParticleSystem(new SpriteStore());
    for (let i = 0; i < 20; i++) particles.burst({ ...burst, count: 100 });
    expect(particles.count).toBe(MAX_PARTICLES);
    particles.update(250, 600);
    expect(particles.count).toBe(0);
    particles.burst({ ...burst, count: 100 });
    expect(particles.count).toBe(100);
  });

  it('are at most 30% with reduced motion', () => {
    const particles = new ParticleSystem(new SpriteStore());
    particles.calm = true;
    particles.burst({ ...burst, count: 100 });
    expect(particles.count).toBeLessThanOrEqual(30);
    expect(particles.count).toBeGreaterThan(0);
  });
});
