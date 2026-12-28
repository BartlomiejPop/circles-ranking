/**
 * The messages between the game and a page that shows it in a frame. The
 * README explains the contract. Raise `PROTOCOL` for a change that breaks an
 * older page.
 */
export const PROTOCOL = 1;

interface Envelope {
  circles: typeof PROTOCOL;
}

export type GameMessage = Envelope &
  (
    | { type: 'ready'; rulesVersion: number }
    /** The player pressed Play. */
    | { type: 'runRequest'; requestId: number }
    /** The time ran out, or the player left the run. */
    | { type: 'runFinished'; runId: string; rulesVersion: number; log: string }
    /** The answer to `host`: the player can now see the way back. */
    | { type: 'hostShown' }
    /** The player pressed "Return to …". */
    | { type: 'leave' }
    | { type: 'openRanking' }
    /** The player pressed the button of `LoginOffer`. */
    | { type: 'login' }
    /** Where the page can draw its ranking on the result screen. */
    | { type: 'rankingArea'; area: RankingArea | null }
    /** The player pressed "Share" on the result screen. */
    | ({ type: 'share' } & SharedResult)
  );

/** The run that just ended, also when it does not count. */
export interface SharedResult {
  score: number;
  /** From 1. */
  level: number;
  levelName: string;
  /** The best streak of the run. */
  streak: number;
  /** A JPEG of 1080 x 1080 px, or `null` when the browser made none. */
  picture: Blob | null;
}

/** The words of the score picture, in the language of the page. */
export interface CardTexts {
  score: string;
  level: string;
  streak: string;
}

/** For a player who has no login on the site, in the language of the page. */
export interface LoginOffer {
  /** Why the player can log in. */
  note: string;
  button: string;
}

/** In CSS pixels of the frame. */
export interface RankingArea {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** The answer to `runRequest`. */
export interface HostRun {
  runId: string;
  /** A whole number from 0 to 2^32 - 1. */
  seed: number;
}

/** The page around the game, as the player sees it. */
export interface HostInfo {
  /** The name of the site, never of the player. */
  name: string;
  /** The page can show a ranking now. */
  hasRanking: boolean;
  /** The page draws the ranking on the result screen. The game leaves room. */
  drawsRanking: boolean;
  /** A short text of the page for the menu, or ''. */
  note: string;
  /** The page can share a result. `null`: the game has no "Share". */
  cardTexts: CardTexts | null;
  /** `null`: the game has no login button. */
  login: LoginOffer | null;
}

export type RunResult =
  /** `place` is `null` when the run has no place in the ranking. */
  | { accepted: true; score: number; place: number | null }
  /** `reason` is a short text for the player. */
  | { accepted: false; reason: string };

export type HostMessage = Envelope &
  (
    | ({ type: 'run'; requestId: number } & HostRun)
    /** The answer when there is no ranking now. The game starts at once. */
    | { type: 'noRun'; requestId: number }
    | ({ type: 'runResult'; runId: string } & RunResult)
    | ({ type: 'host' } & HostInfo)
  );

const MAX_REASON = 200;
const MAX_HOST_NAME = 30;
const MAX_NOTE = 200;
const MAX_CARD_TEXT = 30;
const MAX_LOGIN_BUTTON = 30;
const RUN_ID = /^[\w-]{1,100}$/;

const isWhole = (value: unknown, min: number, max: number): value is number =>
  typeof value === 'number' &&
  Number.isInteger(value) &&
  value >= min &&
  value <= max;

const isRunId = (value: unknown): value is string =>
  typeof value === 'string' && RUN_ID.test(value);

const isCardText = (value: unknown): value is string =>
  typeof value === 'string' &&
  value.trim() !== '' &&
  value.length <= MAX_CARD_TEXT;

function readCardTexts(value: unknown): CardTexts | null {
  if (typeof value !== 'object' || value === null) return null;
  const { score, level, streak } = value as Record<string, unknown>;
  return isCardText(score) && isCardText(level) && isCardText(streak)
    ? { score, level, streak }
    : null;
}

export function readLogin(value: unknown): LoginOffer | null {
  if (typeof value !== 'object' || value === null) return null;
  const { note, button } = value as Record<string, unknown>;
  const isText = (text: unknown, max: number): text is string =>
    typeof text === 'string' && text.trim() !== '' && text.length <= max;
  return isText(note, MAX_NOTE) && isText(button, MAX_LOGIN_BUTTON)
    ? { note, button }
    : null;
}

/**
 * Gives a message with only the known fields, so that nothing else (such as a
 * name or a token) comes into the game. `null` for anything wrong.
 */
export function readHostMessage(data: unknown): HostMessage | null {
  if (typeof data !== 'object' || data === null) return null;
  const message = data as Record<string, unknown>;
  const { circles, type, requestId, runId, seed } = message;
  if (circles !== PROTOCOL) return null;
  if (type === 'run' || type === 'noRun') {
    if (!isWhole(requestId, 0, 2 ** 32 - 1)) return null;
    if (type === 'noRun') return { circles, type, requestId };
    if (!isRunId(runId)) return null;
    if (!isWhole(seed, 0, 2 ** 32 - 1)) return null;
    return { circles, type, requestId, runId, seed };
  }
  if (type === 'host') {
    const { name, hasRanking, drawsRanking, note, cardTexts, login } = message;
    if (typeof name !== 'string' || typeof hasRanking !== 'boolean')
      return null;
    if (name.trim() === '' || name.length > MAX_HOST_NAME) return null;
    return {
      circles,
      type,
      name,
      hasRanking,
      // An older page does not send these.
      drawsRanking: hasRanking && drawsRanking === true,
      note: typeof note === 'string' && note.length <= MAX_NOTE ? note : '',
      cardTexts: readCardTexts(cardTexts),
      login: readLogin(login),
    };
  }
  if (type !== 'runResult' || !isRunId(runId)) return null;

  const { accepted, score, place, reason } = message;
  if (accepted === true) {
    if (!isWhole(score, 0, Number.MAX_SAFE_INTEGER)) return null;
    if (place !== null && !isWhole(place, 1, Number.MAX_SAFE_INTEGER)) {
      return null;
    }
    return { circles, type, runId, accepted, score, place };
  }
  if (accepted !== false || typeof reason !== 'string') return null;
  if (reason.length === 0 || reason.length > MAX_REASON) return null;
  return { circles, type, runId, accepted, reason };
}
