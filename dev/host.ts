/** The smallest host of the game: see "Messages with a host page" in the README. */
import type { GameMessage, HostMessage } from '../src/host/messages';
import { replayRun } from '../src/replay';

const options = new URLSearchParams(window.location.search);
const frame = document.createElement('iframe');
frame.src = options.get('game') ?? '/';

/** Each run that this page gave, until its result. */
const seeds = new Map<string, number>();
const received: unknown[] = [];

function send(message: HostMessage): void {
  frame.contentWindow?.postMessage(message, window.location.origin);
}

function checkRun(
  runId: string,
  log: string
): Extract<HostMessage, { type: 'runResult' }> {
  const base = { circles: 1, type: 'runResult', runId } as const;
  const seed = seeds.get(runId);
  seeds.delete(runId);
  const result = replayRun(seed, log);
  if (!result.ok) return { ...base, accepted: false, reason: result.problem };
  return { ...base, accepted: true, score: result.summary.score, place: 1 };
}

window.addEventListener('message', event => {
  if (event.source !== frame.contentWindow) return;
  received.push(event.data);
  if (event.origin !== window.location.origin || options.has('silent')) return;
  const message = event.data as GameMessage;
  if (message.type === 'ready') {
    send({ circles: 1, type: 'host', name: 'Example', hasRanking: true });
  } else if (message.type === 'runRequest') {
    const runId = crypto.randomUUID();
    const seed = crypto.getRandomValues(new Uint32Array(1))[0] ?? 0;
    seeds.set(runId, seed);
    send({
      circles: 1,
      type: 'run',
      requestId: message.requestId,
      runId,
      seed,
    });
  } else if (message.type === 'runFinished') {
    send(checkRun(message.runId, message.log));
  }
});

document.body.append(frame);
Object.assign(window, { __host: { received } });
