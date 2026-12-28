/**
 * The input log of a run, as short text (letters, digits, `-` and `_`).
 *
 * Times are whole ticks of 0.1 ms and positions whole parts of 1/8 px, so the
 * text keeps them exactly. Frames mostly take one of a few lengths. So a step
 * is a place in a list of recent lengths, and one letter holds up to three
 * steps. A number is written in groups of 5 bits, the lowest first.
 */
import type { Insets } from '../core/types';

export const TICKS_PER_MS = 10;
export const PARTS_PER_PX = 8;

export const LIMITS = {
  /** About 45 minutes at 60 frames a second. */
  chars: 200_000,
  /** A computer can sleep in a run, but not for more than a day. */
  stepTicks: 24 * 60 * 60 * 1000 * TICKS_PER_MS,
  sideParts: 16_384 * PARTS_PER_PX,
} as const;

export interface Field {
  readonly width: number;
  readonly height: number;
  readonly insets: Insets;
}

export interface LogHandler {
  /** Real time that passed, in ticks. */
  step(ticks: number): void;
  /** CSS pixels, as `Game.pointerDown` takes them. */
  press(x: number, y: number): void;
  resize(field: Field): void;
  pause(): void;
  resume(): void;
}

export interface LogWriter extends LogHandler {
  /** The complete log so far. `null` when it is over the limit. */
  text(): string | null;
}

export class LogError extends Error {}

const ALPHABET =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

/** Steps with a place under this can share a letter. */
const HOT = 3;
const RECENT_SIZE = 8;

/** The first letter of an entry. */
const CODE = {
  threeSteps: 0,
  twoSteps: HOT ** 3,
  oneStep: HOT ** 3 + HOT ** 2,
  newStep: HOT ** 3 + HOT ** 2 + RECENT_SIZE,
  press: HOT ** 3 + HOT ** 2 + RECENT_SIZE + 1,
  resize: HOT ** 3 + HOT ** 2 + RECENT_SIZE + 2,
  pause: HOT ** 3 + HOT ** 2 + RECENT_SIZE + 3,
  resume: HOT ** 3 + HOT ** 2 + RECENT_SIZE + 4,
} as const;

/** The writer and the reader must change the list in the same way. */
function createRecentSteps() {
  const steps: number[] = [];
  return {
    placeOf: (ticks: number): number => steps.indexOf(ticks),
    /** Moves the step to the front. `undefined` for an empty place. */
    use(place: number): number | undefined {
      const [ticks] = steps.splice(place, 1);
      if (ticks !== undefined) steps.unshift(ticks);
      return ticks;
    },
    /** At the end, so that a length that comes once does not push out others. */
    add(ticks: number): void {
      if (steps.length === RECENT_SIZE) steps.pop();
      steps.push(ticks);
    },
  };
}

const clampParts = (value: number, min: number): number =>
  Number.isFinite(value)
    ? Math.min(
        Math.max(Math.round(value * PARTS_PER_PX), min),
        LIMITS.sideParts
      )
    : 0;

/** The nearest position that the log can hold. */
export const toLogPosition = (px: number): number =>
  clampParts(px, -LIMITS.sideParts) / PARTS_PER_PX;

/** The nearest playfield that the log can hold. */
export function toLogField({ width, height, insets }: Field): Field {
  const side = (px: number): number => clampParts(px, 0) / PARTS_PER_PX;
  return {
    width: side(width),
    height: side(height),
    insets: {
      top: side(insets.top),
      right: side(insets.right),
      bottom: side(insets.bottom),
      left: side(insets.left),
    },
  };
}

/** Takes only values that the log can hold: see `toLogPosition`. */
export function createLogWriter(): LogWriter {
  const recent = createRecentSteps();
  let text = '';
  let places: number[] = [];
  let full = false;

  function put(code: number): void {
    if (text.length >= LIMITS.chars) full = true;
    else text += ALPHABET.charAt(code);
  }

  function putNumber(value: number): void {
    let rest = value;
    for (; rest >= 32; rest = Math.floor(rest / 32)) put(32 + (rest % 32));
    put(rest);
  }

  function putPosition(px: number): void {
    const parts = px * PARTS_PER_PX;
    putNumber(parts < 0 ? -2 * parts - 1 : 2 * parts);
  }

  function flushSteps(): void {
    const [a = 0, b = 0, c = 0] = places;
    if (places.length === 1) put(CODE.oneStep + a);
    if (places.length === 2) put(CODE.twoSteps + a * HOT + b);
    if (places.length === 3) put(CODE.threeSteps + (a * HOT + b) * HOT + c);
    places = [];
  }

  return {
    step(ticks) {
      const place = recent.placeOf(ticks);
      if (place < 0) {
        flushSteps();
        recent.add(ticks);
        put(CODE.newStep);
        putNumber(ticks);
        return;
      }
      recent.use(place);
      if (place >= HOT) {
        flushSteps();
        put(CODE.oneStep + place);
        return;
      }
      places.push(place);
      if (places.length === 3) flushSteps();
    },
    press(x, y) {
      flushSteps();
      put(CODE.press);
      putPosition(x);
      putPosition(y);
    },
    resize({ width, height, insets }) {
      flushSteps();
      put(CODE.resize);
      const { top, right, bottom, left } = insets;
      for (const px of [width, height, top, right, bottom, left]) {
        putNumber(px * PARTS_PER_PX);
      }
    },
    pause() {
      flushSteps();
      put(CODE.pause);
    },
    resume() {
      flushSteps();
      put(CODE.resume);
    },
    text() {
      flushSteps();
      return full ? null : text;
    },
  };
}

/** The letters that `readLog` reads between two stops. */
const LETTERS_PER_PART = 2000;

/**
 * Gives each entry to the handler, in order. Throws a `LogError` for bad text.
 * It stops after each part, so that the caller can do other work.
 */
export function* readLog(
  text: string,
  handler: LogHandler
): Generator<undefined, void> {
  if (text.length > LIMITS.chars) throw new LogError('The log is too long');
  const recent = createRecentSteps();
  let at = 0;
  let partEnd = LETTERS_PER_PART;

  function take(): number {
    const code = at < text.length ? ALPHABET.indexOf(text.charAt(at)) : -1;
    if (code < 0) throw new LogError(`Bad or missing letter at ${at}`);
    at += 1;
    return code;
  }

  function takeNumber(max: number): number {
    let value = 0;
    for (let scale = 1; ; scale *= 32) {
      const group = take();
      value += (group % 32) * scale;
      if (value > max || scale > max) {
        throw new LogError(`Too large a number at ${at}`);
      }
      if (group < 32) return value;
    }
  }

  function takePosition(): number {
    const value = takeNumber(2 * LIMITS.sideParts);
    const parts = value % 2 === 1 ? -(value + 1) / 2 : value / 2;
    return parts / PARTS_PER_PX;
  }

  const takeSide = (): number => takeNumber(LIMITS.sideParts) / PARTS_PER_PX;

  function recentStep(place: number): void {
    const ticks = recent.use(place);
    if (ticks === undefined) throw new LogError(`Unknown step at ${at}`);
    handler.step(ticks);
  }

  while (at < text.length) {
    const code = take();
    if (code < CODE.twoSteps) {
      recentStep(Math.floor(code / HOT ** 2));
      recentStep(Math.floor(code / HOT) % HOT);
      recentStep(code % HOT);
    } else if (code < CODE.oneStep) {
      recentStep(Math.floor((code - CODE.twoSteps) / HOT));
      recentStep((code - CODE.twoSteps) % HOT);
    } else if (code < CODE.newStep) {
      recentStep(code - CODE.oneStep);
    } else if (code === CODE.newStep) {
      const ticks = takeNumber(LIMITS.stepTicks);
      if (ticks === 0) throw new LogError(`Empty step at ${at}`);
      recent.add(ticks);
      handler.step(ticks);
    } else if (code === CODE.press) {
      const x = takePosition();
      handler.press(x, takePosition());
    } else if (code === CODE.resize) {
      const width = takeSide();
      const height = takeSide();
      const top = takeSide();
      const right = takeSide();
      const bottom = takeSide();
      const left = takeSide();
      handler.resize({ width, height, insets: { top, right, bottom, left } });
    } else if (code === CODE.pause) {
      handler.pause();
    } else if (code === CODE.resume) {
      handler.resume();
    } else {
      throw new LogError(`Unknown entry at ${at}`);
    }
    if (at >= partEnd) {
      partEnd = at + LETTERS_PER_PART;
      yield;
    }
  }
}
