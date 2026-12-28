import type { GameEvent, GameListener } from './types';

export interface EventQueue {
  on(listener: GameListener): () => void;
  emit(event: GameEvent): void;
  /** Delivers all events in the queue, in order. */
  flush(): void;
}

export function createEventQueue(): EventQueue {
  const listeners = new Set<GameListener>();
  const queue: GameEvent[] = [];
  let delivering = false;

  return {
    on(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    emit(event) {
      queue.push(event);
    },

    flush() {
      // A listener called the game. The outer loop delivers the new events
      // after the current ones, so every listener sees the same order.
      if (delivering) return;
      delivering = true;
      try {
        for (let event = queue.shift(); event; event = queue.shift()) {
          for (const listener of listeners) listener(event);
        }
      } finally {
        delivering = false;
      }
    },
  };
}
