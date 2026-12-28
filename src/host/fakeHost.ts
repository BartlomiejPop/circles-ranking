/** A page around the game, for the tests. */
import { vi } from 'vitest';
import type { GameMessage } from './messages';

export interface FakeHost {
  /** What the game sent, with the target origin. */
  sent: { message: GameMessage; targetOrigin: string }[];
  last<T extends GameMessage['type']>(
    type: T
  ): Extract<GameMessage, { type: T }> | undefined;
  /** Sends a message to the game. */
  say(message: unknown, from?: { source?: unknown; origin?: string }): void;
  remove(): void;
}

/** `readOrigin` throws for a page of another origin, as in a browser. */
export function installFakeHost(
  readOrigin: () => string = () => window.location.origin
): FakeHost {
  const sent: FakeHost['sent'] = [];
  const parent = {
    get location() {
      return { origin: readOrigin() };
    },
    postMessage(message: GameMessage, targetOrigin: string) {
      sent.push({ message, targetOrigin });
    },
  };
  const spy = vi
    .spyOn(window, 'parent', 'get')
    .mockReturnValue(parent as unknown as Window);
  return {
    sent,
    last(type) {
      const found = sent.filter(({ message }) => message.type === type).at(-1);
      return found?.message as never;
    },
    say(data, { source = parent, origin = window.location.origin } = {}) {
      const event = new Event('message');
      Object.assign(event, { data, source, origin });
      window.dispatchEvent(event);
    },
    remove: () => spy.mockRestore(),
  };
}
