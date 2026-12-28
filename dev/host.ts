/** The smallest host of the game: see "Messages with a host page" in the README. */
import type {
  GameMessage,
  HostMessage,
  RankingArea,
} from '../src/host/messages';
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

const list = document.createElement('div');
list.id = 'list';
list.textContent = 'The ranking of the page';

function showList(area: RankingArea | null): void {
  list.hidden = area === null;
  if (!area) return;
  const { left, top, width, height } = area;
  const px = { left, top, width, height };
  for (const [name, value] of Object.entries(px)) {
    list.style.setProperty(name, `${value}px`);
  }
  list.style.cssText += ';position:absolute;background:#fff3;color:#fff';
}

window.addEventListener('message', event => {
  if (event.source !== frame.contentWindow) return;
  received.push(event.data);
  if (event.origin !== window.location.origin || options.has('silent')) return;
  const message = event.data as GameMessage;
  if (message.type === 'ready') {
    send({
      circles: 1,
      type: 'host',
      name: 'Example',
      hasRanking: true,
      drawsRanking: options.has('list'),
      note: 'Circles is just a game inside Example.',
      cardTexts: { score: 'Score', level: 'Level', streak: 'Best streak' },
      login: options.has('login')
        ? { note: 'Log in to climb in the ranking.', button: 'Log in' }
        : null,
    });
  } else if (message.type === 'rankingArea') {
    showList(message.area);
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

showList(null);
document.body.append(frame, list);
Object.assign(window, { __host: { received } });
