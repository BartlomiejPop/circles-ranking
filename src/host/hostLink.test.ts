// @vitest-environment happy-dom
// @vitest-environment-options { "url": "https://game.example/games/circles/" }
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RULES_VERSION } from '../core/rules';
import { installFakeHost, type FakeHost } from './fakeHost';
import {
  connectHost,
  RESULT_TIMEOUT_MS,
  RUN_TIMEOUT_MS,
  type HostLink,
} from './hostLink';

const onInfo = vi.fn();
const RECORD = { rulesVersion: 1, seed: 9, log: 'abc' };

describe('no host', () => {
  it('has no link on its own page', () => {
    expect(connectHost(onInfo)).toBeNull();
  });

  it.each([
    ['another origin', () => 'https://other.example'],
    [
      'an origin that the browser hides',
      () => {
        throw new Error('SecurityError');
      },
    ],
  ])('sends nothing to %s', (_, readOrigin) => {
    const host = installFakeHost(readOrigin);
    expect(connectHost(onInfo)).toBeNull();
    expect(host.sent).toEqual([]);
    host.remove();
  });
});

describe('a host of the same origin', () => {
  let host: FakeHost;
  let link: HostLink;
  const answer = vi.fn();
  const onResult = vi.fn();

  const requestId = (): number => host.last('runRequest')?.requestId ?? -1;
  const runMessage = (id = requestId()) => ({
    circles: 1,
    type: 'run',
    requestId: id,
    runId: 'run-1',
    seed: 9,
  });

  beforeEach(() => {
    vi.useFakeTimers();
    answer.mockReset();
    onResult.mockReset();
    host = installFakeHost();
    const connected = connectHost(onInfo);
    if (!connected) throw new Error('There is no link');
    link = connected;
  });

  afterEach(() => {
    link.destroy();
    host.remove();
    vi.useRealTimers();
  });

  it('gives the page, and answers that the player sees the way back', () => {
    onInfo.mockReset();
    expect(host.last('hostShown')).toBeUndefined();
    const info = {
      name: 'Example',
      hasRanking: true,
      drawsRanking: false,
      note: '',
      cardTexts: null,
      login: null,
    };
    host.say({ circles: 1, type: 'host', ...info });
    expect(onInfo.mock.calls).toEqual([[info]]);
    expect(host.last('hostShown')).toEqual({ circles: 1, type: 'hostShown' });
    host.say(
      { circles: 1, type: 'host', ...info },
      { origin: 'https://x.example' }
    );
    expect(onInfo).toHaveBeenCalledTimes(1);
  });

  it('gets "ready", and never a message for all origins', () => {
    link.requestRun(answer);
    link.sendRun('run-1', RECORD, onResult);
    expect(host.sent[0]?.message).toEqual({
      circles: 1,
      type: 'ready',
      rulesVersion: RULES_VERSION,
    });
    expect(host.sent.map(({ targetOrigin }) => targetOrigin)).toEqual(
      Array(3).fill('https://game.example')
    );
  });

  it('gives a run', () => {
    link.requestRun(answer);
    expect(answer).not.toHaveBeenCalled();
    host.say(runMessage());
    host.say(runMessage());
    expect(answer.mock.calls).toEqual([[{ runId: 'run-1', seed: 9 }]]);
    vi.advanceTimersByTime(RUN_TIMEOUT_MS * 2);
    expect(answer).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['another window', { source: {} }],
    ['another origin', { origin: 'https://other.example' }],
  ])('ignores a message from %s', (_, from) => {
    link.requestRun(answer);
    host.say(runMessage(), from);
    expect(answer).not.toHaveBeenCalled();
  });

  it('ignores a wrong message and an answer to another request', () => {
    link.requestRun(answer);
    host.say({ ...runMessage(), seed: 'x' });
    host.say(runMessage(requestId() === 1 ? 2 : 1));
    expect(answer).not.toHaveBeenCalled();
  });

  it('waits once for a silent host, and takes it back when it writes', () => {
    link.requestRun(answer);
    const late = runMessage();
    vi.advanceTimersByTime(RUN_TIMEOUT_MS);
    expect(answer.mock.calls).toEqual([[null]]);

    // Now without a wait and without a request.
    link.requestRun(answer);
    expect(answer.mock.calls).toEqual([[null], [null]]);

    host.say(late);
    expect(answer).toHaveBeenCalledTimes(2);
    link.requestRun(answer);
    host.say(runMessage());
    expect(answer).toHaveBeenLastCalledWith({ runId: 'run-1', seed: 9 });
  });

  it('starts at once when the host has no run, and asks again next time', () => {
    for (let i = 1; i <= 2; i += 1) {
      link.requestRun(answer);
      host.say({ circles: 1, type: 'noRun', requestId: requestId() });
      expect(answer).toHaveBeenCalledTimes(i);
      expect(answer).toHaveBeenLastCalledWith(null);
    }
  });

  it('does not answer a request that was taken back', () => {
    link.requestRun(answer);
    link.cancelRequest();
    host.say(runMessage());
    vi.advanceTimersByTime(RUN_TIMEOUT_MS);
    expect(answer).not.toHaveBeenCalled();
  });

  it('sends a run and gives its result once', () => {
    link.sendRun('run-1', RECORD, onResult);
    expect(host.last('runFinished')).toEqual({
      circles: 1,
      type: 'runFinished',
      runId: 'run-1',
      rulesVersion: 1,
      log: 'abc',
    });
    const result = { accepted: true, score: 5, place: 1 };
    host.say({ circles: 1, type: 'runResult', runId: 'other', ...result });
    expect(onResult).not.toHaveBeenCalled();
    host.say({ circles: 1, type: 'runResult', runId: 'run-1', ...result });
    host.say({ circles: 1, type: 'runResult', runId: 'run-1', ...result });
    expect(onResult).toHaveBeenCalledTimes(1);
    expect(onResult.mock.calls[0]?.[0]).toMatchObject(result);
  });

  it('stops the wait for a result', () => {
    link.sendRun('run-1', RECORD, onResult);
    vi.advanceTimersByTime(RESULT_TIMEOUT_MS);
    expect(onResult.mock.calls).toEqual([[null]]);
  });
});
