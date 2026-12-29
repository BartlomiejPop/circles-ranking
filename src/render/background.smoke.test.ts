// @vitest-environment happy-dom
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { getStage, STAGES } from '../core/stages';
import type {
  CircleState,
  GameEvent,
  GamePhase,
  GameState,
  RunSummary,
} from '../core/types';
import { createBackground } from './background';

type Mutable<T> = { -readonly [K in keyof T]: T[K] };

const INITIAL_PROPS = {
  globalAlpha: 1,
  globalCompositeOperation: 'source-over',
  fillStyle: '#000000',
  strokeStyle: '#000000',
  lineWidth: 1,
  lineCap: 'butt',
  lineJoin: 'miter',
  font: '10px sans-serif',
  textAlign: 'start',
  textBaseline: 'alphabetic',
};

function check(name: string, value: unknown): void {
  if (typeof value === 'number' && !Number.isFinite(value)) {
    throw new Error(`${name} got the number ${value}`);
  }
  if (typeof value === 'string' && /NaN|undefined|Infinity/.test(value)) {
    throw new Error(`${name} got the text "${value}"`);
  }
}

/** A 2D context that draws nothing and refuses every bad value. */
function createFakeContext() {
  let props: Record<string, unknown> = { ...INITIAL_PROPS };
  const stack: Record<string, unknown>[] = [];
  const calls = new Map<string, number>();
  const texts: string[] = [];
  const gradient = {
    addColorStop(offset: number, color: string) {
      if (!(offset >= 0 && offset <= 1)) throw new Error(`stop ${offset}`);
      check('addColorStop', color);
    },
  };
  const special: Record<string, (...args: unknown[]) => unknown> = {
    save: () => void stack.push({ ...props }),
    restore: () => {
      const saved = stack.pop();
      if (!saved) throw new Error('restore without save');
      props = saved;
    },
    arc: (_x, _y, radius) => {
      if ((radius as number) < 0) throw new Error('arc got a negative radius');
    },
    fillText: text => void texts.push(String(text)),
    measureText: text => ({ width: String(text).length * 10 }),
    createLinearGradient: () => gradient,
    createRadialGradient: () => gradient,
  };
  const methods = new Map<string, (...args: unknown[]) => unknown>();
  const ctx = new Proxy({} as Record<string, unknown>, {
    get(_target, key) {
      const name = String(key);
      if (name in props) return props[name];
      let method = methods.get(name);
      if (!method) {
        method = (...args) => {
          for (const arg of args) check(name, arg);
          calls.set(name, (calls.get(name) ?? 0) + 1);
          return special[name]?.(...args);
        };
        methods.set(name, method);
      }
      return method;
    },
    set(_target, key, value) {
      const name = String(key);
      if (!(name in props)) throw new Error(`Unknown property ${name}`);
      check(name, value);
      if (name === 'globalAlpha' && !(value >= 0 && value <= 1)) {
        throw new Error(`globalAlpha got ${value}`);
      }
      props[name] = value;
      return true;
    },
  });
  return {
    ctx: ctx as unknown as CanvasRenderingContext2D,
    calls,
    texts,
    depth: () => stack.length,
    props: () => ({ ...props }),
  };
}

const circle: CircleState = {
  id: 1,
  kind: 'target',
  x: 120,
  y: 200,
  radius: 40,
  ageMs: 300,
  lifeMs: null,
};

function createState(width: number, height: number): Mutable<GameState> {
  return {
    phase: 'idle',
    width,
    height,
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
    circles: [circle],
  };
}

function hit(grade: 'perfect' | 'great' | 'good' | null): GameEvent {
  return {
    type: 'circleHit',
    circle,
    x: 120,
    y: 200,
    grade,
    clutch: false,
    points: 2,
    reactionMs: 300,
    streak: 1,
    multiplier: 1,
    perfectChain: 0,
    score: 2,
    fever: false,
  };
}

const PHASES: GamePhase[] = ['ready', 'playing', 'paused', 'over', 'idle'];
const SIZES = [
  [0, 0],
  [320, 568],
  [2560, 1440],
] as const;
/** The last value is a frame after a hidden tab. */
const STEPS = [16.7, 8.3, 0, 33, 16.7, 5000];

beforeAll(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
    () => createFakeContext().ctx as never
  );
});

afterAll(() => {
  vi.restoreAllMocks();
});

function setUp(width: number, height: number, reducedMotion = false) {
  const background = createBackground({ reducedMotion, screenShake: true });
  const fake = createFakeContext();
  const state = createState(width, height);
  background.resize(width, height);
  background.setInsets({ top: 104, right: 0, bottom: 56, left: 0 });
  const run = (frames: number) => {
    for (let i = 0; i < frames; i++) {
      background.update(state, STEPS[i % STEPS.length] ?? 16);
      background.draw(fake.ctx);
      expect(fake.depth()).toBe(0);
    }
    expect(fake.props()).toEqual(INITIAL_PROPS);
  };
  return { background, fake, state, run };
}

describe.each(SIZES)('background at %i x %i', (width, height) => {
  describe.each([false, true])('reduced motion: %s', reducedMotion => {
    it.each(STAGES.map(stage => [stage.name, stage.index] as const))(
      'draws the stage %s in every phase',
      (_name, stageIndex) => {
        const { background, state, run } = setUp(width, height, reducedMotion);
        run(5);
        background.handleEvent({ type: 'runStarted', bestScore: 0 });
        state.stageIndex = stageIndex;
        background.handleEvent({
          type: 'stageUp',
          stageIndex,
          stage: getStage(stageIndex),
        });
        for (const phase of PHASES) {
          state.phase = phase;
          run(30);
          background.handleEvent(hit('perfect'));
          background.handleEvent(hit(null));
          state.multiplier = 5;
          state.limitMs = 1100;
          background.handleEvent({
            type: 'timeBonus',
            amountMs: 100,
            limitMs: 1100,
            source: 'circle',
          });
          state.fever = { charge: 1, active: true, remainingMs: 6000 };
          background.handleEvent({ type: 'feverStarted', durationMs: 6000 });
          run(30);
          state.freezeMs = 3000;
          background.handleEvent({ type: 'freezeStarted', durationMs: 3000 });
          run(30);
          state.freezeMs = 0;
          state.fever = { charge: 0, active: false, remainingMs: 0 };
          state.multiplier = 1;
          if (phase === 'paused') {
            background.handleEvent({
              type: 'gameOver',
              summary: {} as RunSummary,
              circle,
            });
          }
        }
      }
    );
  });
});

describe('background', () => {
  it('goes through stages that change faster than the fade', () => {
    const { background, state, run } = setUp(800, 600);
    state.phase = 'playing';
    for (const stageIndex of [1, 2, 5, 10, 0, 7]) {
      state.stageIndex = stageIndex;
      run(4);
    }
    background.resize(0, 0);
    run(10);
    background.resize(400, 900);
    run(60);
  });

  it('survives bad numbers in the state', () => {
    const { background, state, run } = setUp(800, 600);
    state.phase = 'playing';
    state.multiplier = Number.NaN;
    state.stageIndex = Number.NaN;
    background.update(state, Number.NaN);
    background.handleEvent({ ...hit('good'), x: Number.NaN } as GameEvent);
    background.resize(Number.NaN, 600);
    run(10);
  });

  it('shows the multiplier with the fever, and no streak', () => {
    const { fake, state, run } = setUp(390, 844);
    state.phase = 'playing';
    run(5);
    expect(fake.texts).toContain('x1');
    expect(fake.texts.join()).not.toContain('FEVER');
    state.multiplier = 4;
    state.streak = 47;
    run(5);
    expect(fake.texts).toContain('x4');
    state.fever = { charge: 1, active: true, remainingMs: 3800 };
    fake.texts.length = 0;
    run(5);
    expect(fake.texts).toEqual(expect.arrayContaining(['x8', 'FEVER 3.8']));
    expect(fake.texts).not.toContain('x4');
    expect(fake.texts.join()).not.toMatch(/STREAK|47/);
  });

  it('draws no frame before the fever charges', () => {
    const { fake, state, run } = setUp(390, 844);
    state.phase = 'playing';
    run(20);
    expect(fake.calls.get('arcTo') ?? 0).toBe(0);
    state.fever = { charge: 0.3, active: false, remainingMs: 0 };
    run(20);
    expect(fake.calls.get('arcTo') ?? 0).toBeGreaterThan(0);
  });

  it('shows the time left in milliseconds in a run only', () => {
    const { fake, state, run } = setUp(800, 600);
    run(20);
    expect(fake.texts).toEqual([]);
    state.phase = 'playing';
    state.timeLeftMs = 873.4;
    run(1);
    expect(fake.texts.slice(0, 3)).toEqual(['8', '7', '4']);
    state.freezeMs = 2100;
    run(1);
    expect(fake.texts).toEqual(expect.arrayContaining(['2.1', 'FREEZE']));
    state.phase = 'over';
    run(60);
    fake.texts.length = 0;
    run(5);
    expect(fake.texts).toEqual([]);
  });

  it('shows the sign of a shield until the shield is used', () => {
    const { background, fake, state, run } = setUp(400, 800);
    const curves = () => {
      fake.calls.clear();
      run(1);
      return fake.calls.get('bezierCurveTo') ?? 0;
    };
    state.phase = 'playing';
    run(20);
    const without = curves();
    state.shields = 1;
    run(20);
    const signCurves = curves() - without;
    expect(signCurves).toBeGreaterThan(0);

    state.shields = 0;
    background.handleEvent({ type: 'shieldBroken', shields: 0, circle });
    // The two halves.
    expect(curves() - without).toBe(2 * signCurves);
    run(60);
    expect(curves()).toBe(without);
  });

  it('keeps the number of draw calls in a frame low', () => {
    const { fake, state, run } = setUp(2560, 1440);
    state.phase = 'playing';
    for (const stage of STAGES) {
      state.stageIndex = stage.index;
      run(60);
      fake.calls.clear();
      run(30);
      const drawn = ['drawImage', 'fill', 'stroke', 'fillRect'].reduce(
        (sum, name) => sum + (fake.calls.get(name) ?? 0),
        0
      );
      expect(drawn / 30, stage.name).toBeLessThan(300);
    }
  });
});
