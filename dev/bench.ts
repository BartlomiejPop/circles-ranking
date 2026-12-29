/** See `bench.html`. */
import '@fontsource/bruno-ace-sc';
import '@fontsource-variable/outfit';
import { CONFIG } from '../src/core/config';
import { mulberry32 } from '../src/core/rng';
import { getStage } from '../src/core/stages';
import type { CircleState, GameState } from '../src/core/types';
import { defaultSettings } from '../src/meta';
import { createBackground } from '../src/render/background';
import { createRenderer } from '../src/render/renderer';
import type { UiHandlers } from '../src/ui/types';
import { createUi } from '../src/ui/ui';

type Mutable<T> = { -readonly [K in keyof T]: T[K] };
type Part = Record<string, unknown>;

const query = new URLSearchParams(location.search);
const number = (name: string, fallback: number): number =>
  Number(query.get(name) ?? fallback);
const mode = query.get('mode') ?? 'normal';
const off = new Set((query.get('off') ?? '').split(',').filter(Boolean));
const stageIndex = number('stage', 0);
/** A quick player: about two hits in a second. */
const HIT_EVERY_MS = 450;

// The same numbers in each run, so that two versions draw the same.
const random = mulberry32(7);
Math.random = random;

const canvas = document.querySelector<HTMLCanvasElement>('#stage')!;
const options = { reducedMotion: false, screenShake: true };
const renderer = createRenderer(canvas, createBackground(options), options);
const noop = (): void => {};
const handlers = new Proxy({} as UiHandlers, { get: () => noop });
const ui = createUi(
  document.querySelector<HTMLElement>('#ui')!,
  handlers,
  defaultSettings()
);

let nextId = 1;
const target = (): CircleState => {
  const { clientWidth: width, clientHeight: height } = canvas;
  const radius = 46;
  return {
    id: nextId++,
    kind: 'target',
    x: 70 + random() * (width - 140),
    y: 200 + random() * (height - 300),
    radius,
    ageMs: 0,
    lifeMs: null,
  };
};

const state: Mutable<GameState> = {
  phase: 'playing',
  width: canvas.clientWidth,
  height: canvas.clientHeight,
  elapsedMs: 30_000,
  score: getStage(stageIndex).minScore + 400,
  hits: 40,
  streak: 40,
  multiplier: mode === 'normal' ? 3 : 5,
  multiplierProgress: mode === 'normal' ? 0.4 : 1,
  // The hits come when a third of the time is left.
  limitMs: 680,
  timeLeftMs: 680,
  stageIndex,
  stageProgress: number('crowd', 0.9),
  fever: { charge: 0, active: false, remainingMs: 0 },
  freezeMs: 0,
  shields: query.has('shield') ? 1 : 0,
  bestScore: 100_000_000,
  beatBest: false,
  circles: [target()],
};

const none = (owner: unknown, ...methods: string[]): void => {
  for (const method of methods) (owner as Part)[method] = noop;
};
const parts = renderer as unknown as Record<string, Part>;
const background = parts.background as Part;
if (off.has('scene')) none(background, 'drawScene');
if (off.has('base')) none(background, 'drawBase');
if (off.has('mood')) none(background, 'drawMood');
// It uses random numbers, so without it two versions draw the same.
if (off.has('next')) none(background, 'prepareNext');
if (off.has('ripples')) none(background.ripples, 'draw');
if (off.has('numbers')) none(background.numbers, 'draw');
if (off.has('meter')) none(background.meter, 'draw');
if (off.has('band')) none(parts.overlays, 'drawBand');
if (off.has('overlays')) none(parts.overlays, 'draw');
if (off.has('effects')) none(parts.effects, 'drawLights');
if (off.has('texts')) none(parts.effects, 'drawTexts');
if (off.has('target')) none(renderer, 'drawCircles');
if (off.has('hud')) document.querySelector<HTMLElement>('#ui')!.hidden = true;

// For tests of one style rule.
const style = document.createElement('style');
if (off.has('shine'))
  style.textContent += '.c-combo__badge{animation:none!important}';
if (off.has('glow'))
  style.textContent += '.c-fever__bar{animation:none!important}';
if (off.has('ease'))
  style.textContent += '.c-bar__fill{transition:none!important}';
if (off.has('bars')) style.textContent += '.c-bar{display:none!important}';
document.head.append(style);

function layout(): void {
  const { width, height } = renderer.resize();
  state.width = width;
  state.height = height;
  renderer.setInsets(ui.getPlayfieldInsets());
}

let sinceHit = 0;
function hit(): void {
  const circle = state.circles[0]!;
  const event = {
    type: 'circleHit',
    circle: { ...circle },
    x: circle.x,
    y: circle.y,
    grade: 'perfect',
    clutch: false,
    points: 60,
    reactionMs: HIT_EVERY_MS,
    streak: state.streak,
    multiplier: state.multiplier,
    perfectChain: 3,
    score: state.score,
    fever: state.fever.active,
  } as const;
  renderer.handleEvent(event);
  ui.handleEvent(event);
  state.score += 60;
  const next = target();
  state.circles = [next];
  state.timeLeftMs = state.limitMs;
  renderer.handleEvent({ type: 'circleSpawned', circle: next });
}

let clock = 0;
function step(dt: number): void {
  clock += dt;
  sinceHit += dt;
  state.elapsedMs += dt;
  state.timeLeftMs = Math.max(state.timeLeftMs - dt, 1);
  (state.circles[0] as Mutable<CircleState>).ageMs += dt;
  if (mode === 'fever') {
    const { durationMs } = CONFIG.fever;
    // Stays near the start, where the frame is almost full.
    const remainingMs = durationMs - ((clock * 0.4) % (durationMs * 0.6));
    state.fever = { charge: 1, active: true, remainingMs };
  } else if (mode === 'charge') {
    state.fever = { charge: 0.7, active: false, remainingMs: 0 };
  } else if (mode === 'freeze') {
    state.freezeMs = 3000 - (clock % 2500);
  }
  if (sinceHit >= HIT_EVERY_MS) {
    sinceHit -= HIT_EVERY_MS;
    hit();
  }
  renderer.render(state, dt);
  ui.update(state, dt);
}

export interface BenchResult {
  frames: number;
  /** The mean time between two frames that the browser showed. */
  frameMs: number;
  p95Ms: number;
  /** Time of the script in a frame. */
  scriptMs: number;
}

/** Runs in real time, but each frame moves the game by the same step. */
async function measure(seconds: number, stepMs: number): Promise<BenchResult> {
  const times: number[] = [];
  let script = 0;
  await new Promise<void>(resolve => {
    const start = performance.now();
    let last = start;
    const frame = (now: number): void => {
      times.push(now - last);
      last = now;
      const before = performance.now();
      step(stepMs);
      script += performance.now() - before;
      if (now - start < seconds * 1000) requestAnimationFrame(frame);
      else resolve();
    };
    requestAnimationFrame(frame);
  });
  times.splice(0, 5);
  const sorted = [...times].sort((a, b) => a - b);
  return {
    frames: times.length,
    frameMs: times.reduce((sum, time) => sum + time, 0) / times.length,
    p95Ms: sorted[Math.floor(sorted.length * 0.95)] ?? 0,
    scriptMs: script / (times.length + 5),
  };
}

/**
 * Draws frames as fast as possible and waits until the graphics chip is done.
 * The small copy after each frame makes the browser really draw that frame.
 */
async function drain(frames: number, stepMs: number): Promise<number> {
  const probe = document.createElement('canvas');
  probe.width = probe.height = 1;
  const ctx = probe.getContext('2d')!;
  const start = performance.now();
  for (let i = 0; i < frames; i++) {
    step(stepMs);
    ctx.drawImage(canvas, 0, 0, 1, 1);
  }
  ctx.getImageData(0, 0, 1, 1);
  return (performance.now() - start) / frames;
}

/**
 * Counts the drawing calls of a frame, and the area that they touch, in full
 * screens. The area of a path is its box: a phone often fills all of it.
 */
function countCalls(frames: number): Record<string, number> {
  const totals: Record<string, number> = {};
  const add = (name: string, value = 1): void => {
    totals[name] = (totals[name] ?? 0) + value / frames;
  };
  const proto = CanvasRenderingContext2D.prototype as unknown as Record<
    string,
    (...args: number[]) => unknown
  >;
  const saved = new Map<string, (...args: number[]) => unknown>();
  let box = [Infinity, Infinity, -Infinity, -Infinity] as number[];
  const grow = (into: number[], m: DOMMatrix, x: number, y: number): void => {
    const px = m.a * x + m.c * y + m.e;
    const py = m.b * x + m.d * y + m.f;
    into[0] = Math.min(into[0]!, px);
    into[1] = Math.min(into[1]!, py);
    into[2] = Math.max(into[2]!, px);
    into[3] = Math.max(into[3]!, py);
  };
  const area = (b: number[], pad = 0): number => {
    const w = Math.min(b[2]! + pad, canvas.width) - Math.max(b[0]! - pad, 0);
    const h = Math.min(b[3]! + pad, canvas.height) - Math.max(b[1]! - pad, 0);
    return (Math.max(w, 0) * Math.max(h, 0)) / (canvas.width * canvas.height);
  };
  const empty = (): number[] => [Infinity, Infinity, -Infinity, -Infinity];
  const wrap = (
    name: string,
    look: (ctx: CanvasRenderingContext2D, args: number[]) => void
  ): void => {
    const original = proto[name]!;
    saved.set(name, original);
    proto[name] = function (this: CanvasRenderingContext2D, ...args) {
      if (this.canvas === canvas) look(this, args);
      else if (/fill|stroke|draw/.test(name)) add('other canvas calls');
      return original.apply(this, args);
    };
  };
  const rect = (
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number
  ): number[] => {
    const b = empty();
    const m = ctx.getTransform();
    for (const [px, py] of [
      [x, y],
      [x + w, y],
      [x, y + h],
      [x + w, y + h],
    ] as const) {
      grow(b, m, px, py);
    }
    return b;
  };
  wrap('beginPath', () => (box = empty()));
  wrap('moveTo', (c, a) => grow(box, c.getTransform(), a[0]!, a[1]!));
  wrap('lineTo', (c, a) => grow(box, c.getTransform(), a[0]!, a[1]!));
  for (const curve of ['quadraticCurveTo', 'bezierCurveTo']) {
    wrap(curve, (c, a) => {
      const m = c.getTransform();
      for (let i = 0; i < a.length; i += 2) grow(box, m, a[i]!, a[i + 1]!);
    });
  }
  wrap('arcTo', (c, a) => grow(box, c.getTransform(), a[0]!, a[1]!));
  for (const round of ['arc', 'ellipse', 'rect', 'roundRect']) {
    wrap(round, (c, a) => {
      const [x, y, w, h] = a as [number, number, number, number];
      const b = round.includes('ect')
        ? rect(c, x, y, w, h)
        : round === 'arc'
          ? rect(c, x - w, y - w, w * 2, w * 2)
          : rect(c, x - w, y - h, w * 2, h * 2);
      box = [
        Math.min(box[0]!, b[0]!),
        Math.min(box[1]!, b[1]!),
        Math.max(box[2]!, b[2]!),
        Math.max(box[3]!, b[3]!),
      ];
    });
  }
  const draws = (kind: string, size: number): void => {
    add(kind);
    add(`${kind} area`, size);
    add('area', size);
    if (size > 0.3) add('large draws');
    if ((size > 0.3 || kind !== 'image') && query.has('where')) {
      const line = (new Error().stack ?? '')
        .split('\n')
        .find(text => /src\/render/.test(text));
      const place = /at (\S+).*\/([\w.]+)\?*[^:]*:(\d+):\d+/.exec(line ?? '');
      add(`@${place?.[2]} ${place?.[1]}:${place?.[3]} ${kind}`, size);
      add(`#${place?.[2]} ${place?.[1]}:${place?.[3]} ${kind}`);
    }
  };
  wrap('fill', (_, a) =>
    draws('fill', typeof a[0] === 'object' ? 0 : area(box))
  );
  wrap('stroke', c => draws('stroke', area(box, c.lineWidth)));
  wrap('clip', () => draws('clip', 0));
  wrap('fillRect', (c, a) =>
    draws('rect', area(rect(c, a[0]!, a[1]!, a[2]!, a[3]!)))
  );
  wrap('fillText', () => add('text'));
  wrap('strokeText', () => add('text line'));
  wrap('drawImage', (c, a) => {
    const image = a[0] as unknown as HTMLCanvasElement;
    const at = a.length === 9 ? a.slice(5) : a.slice(1);
    const b = rect(
      c,
      at[0]!,
      at[1]!,
      at[2] ?? image.width,
      at[3] ?? image.height
    );
    draws('image', area(b));
  });
  wrap('createLinearGradient', () => add('new gradient'));
  wrap('createRadialGradient', () => add('new gradient'));
  for (let i = 0; i < frames; i++) step(1000 / 60);
  for (const [name, original] of saved) proto[name] = original;
  return totals;
}

await document.fonts.load('20px "Bruno Ace SC"');
await document.fonts.ready;
ui.showGame();
layout();
// The first pictures of a level are painted before the measurement.
for (let i = 0; i < 90; i++) step(16.7);

Object.assign(window, {
  __bench: { measure, drain, countCalls, step, state, renderer, ui },
});
document.documentElement.dataset.ready = 'true';
