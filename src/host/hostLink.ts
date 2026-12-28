/**
 * Talks to the page around the game. Only a page of the same origin counts,
 * and it can only give a run and a result: the game never asks who plays.
 */
import { RULES_VERSION } from '../core/rules';
import { createFairSeed } from '../fairplay/natives';
import type { RunRecord } from '../replay/runDriver';
import {
  PROTOCOL,
  readHostMessage,
  type GameMessage,
  type HostInfo,
  type HostRun,
  type RankingArea,
  type RunResult,
  type SharedResult,
} from './messages';

/** After this time, the run starts without the host. */
export const RUN_TIMEOUT_MS = 2000;
export const RESULT_TIMEOUT_MS = 15_000;

export interface HostLink {
  /**
   * Asks for a run. `null`: play without the ranking. After one missing answer
   * it gives `null` at once, until the host writes again. A new request
   * replaces the last one.
   */
  requestRun(onAnswer: (run: HostRun | null) => void): void;
  cancelRequest(): void;
  /** `null` when no result came in time. */
  sendRun(
    runId: string,
    record: RunRecord,
    onResult: (result: RunResult | null) => void
  ): void;
  /** Asks the page to go back to its own screens. */
  leave(): void;
  openRanking(): void;
  login(): void;
  /** `null` when the result screen closes. */
  showRankingArea(area: RankingArea | null): void;
  share(result: SharedResult): void;
  destroy(): void;
}

/** `null` for a game with its own page, or in a frame of another origin. */
export function connectHost(onInfo: (info: HostInfo) => void): HostLink | null {
  const host = window.parent;
  const { origin } = window.location;
  if (host === window || !hasSameOrigin(host, origin)) return null;

  let isSilent = false;
  let request: { id: number; answer: (run: HostRun | null) => void } | null =
    null;
  let requestTimer = 0;
  const results = new Map<
    string,
    { timer: number; onResult: (result: RunResult | null) => void }
  >();

  const post = (message: GameMessage): void =>
    host.postMessage(message, origin);

  function cancelRequest(): void {
    window.clearTimeout(requestTimer);
    request = null;
  }

  function answerRequest(run: HostRun | null): void {
    const answer = request?.answer;
    cancelRequest();
    answer?.(run);
  }

  function giveResult(runId: string, result: RunResult | null): void {
    const waiting = results.get(runId);
    if (!waiting) return;
    window.clearTimeout(waiting.timer);
    results.delete(runId);
    waiting.onResult(result);
  }

  function onMessage(event: MessageEvent): void {
    if (event.source !== host || event.origin !== origin) return;
    const message = readHostMessage(event.data);
    if (!message) return;
    isSilent = false;
    if (message.type === 'runResult') {
      giveResult(message.runId, message);
    } else if (message.type === 'host') {
      const { circles: _, type: __, ...info } = message;
      onInfo(info);
      post({ circles: PROTOCOL, type: 'hostShown' });
    } else if (message.requestId === request?.id) {
      const { type } = message;
      answerRequest(
        type === 'run' ? { runId: message.runId, seed: message.seed } : null
      );
    }
  }

  window.addEventListener('message', onMessage);
  post({ circles: PROTOCOL, type: 'ready', rulesVersion: RULES_VERSION });

  return {
    cancelRequest,
    requestRun(answer) {
      cancelRequest();
      if (isSilent) {
        answer(null);
        return;
      }
      // Random, so that an answer from before a reload does not fit.
      const id = createFairSeed();
      request = { id, answer };
      requestTimer = window.setTimeout(() => {
        isSilent = true;
        answerRequest(null);
      }, RUN_TIMEOUT_MS);
      post({ circles: PROTOCOL, type: 'runRequest', requestId: id });
    },
    sendRun(runId, { rulesVersion, log }, onResult) {
      const timer = window.setTimeout(
        () => giveResult(runId, null),
        RESULT_TIMEOUT_MS
      );
      results.set(runId, { timer, onResult });
      post({
        circles: PROTOCOL,
        type: 'runFinished',
        runId,
        rulesVersion,
        log,
      });
    },
    leave: () => post({ circles: PROTOCOL, type: 'leave' }),
    openRanking: () => post({ circles: PROTOCOL, type: 'openRanking' }),
    login: () => post({ circles: PROTOCOL, type: 'login' }),
    showRankingArea: area =>
      post({ circles: PROTOCOL, type: 'rankingArea', area }),
    share: result => post({ circles: PROTOCOL, type: 'share', ...result }),
    destroy() {
      window.removeEventListener('message', onMessage);
      cancelRequest();
      for (const { timer } of results.values()) window.clearTimeout(timer);
      results.clear();
    },
  };
}

function hasSameOrigin(host: Window, origin: string): boolean {
  // A file and a sandbox have the origin "null", and all of them look the same.
  if (origin === 'null') return false;
  try {
    return host.location.origin === origin;
  } catch {
    return false;
  }
}
