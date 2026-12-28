import { defaultSave } from './defaults';
import { sanitizeSave } from './sanitize';
import { checkSeal, sealed } from './seal';
import type { SaveData, SaveStore, StorageLike } from './types';

export const SAVE_KEY = 'circles.save.v1';
/** The old version of the game kept the best score here. */
export const OLD_BEST_KEY = 'NewRecord';

function memoryStorage(): StorageLike {
  const items = new Map<string, string>();
  return {
    getItem: key => items.get(key) ?? null,
    setItem: (key, value) => void items.set(key, value),
    removeItem: key => void items.delete(key),
  };
}

function browserStorage(): StorageLike {
  try {
    // A blocked storage throws on access. A full one can still be read.
    const storage = window.localStorage;
    storage.getItem(SAVE_KEY);
    return storage;
  } catch {
    return memoryStorage();
  }
}

/** A clean save that keeps the best score of the old game. */
function firstSave(oldBest: string | null): SaveData {
  const save = defaultSave();
  const best = Number(oldBest);
  if (Number.isSafeInteger(best) && best > 0) save.bestScore = best;
  return save;
}

export function createSaveStore(
  backend: StorageLike = browserStorage()
): SaveStore {
  const save = (data: SaveData): void => {
    try {
      backend.setItem(SAVE_KEY, sealed(data));
    } catch {
      // Full or blocked storage: the game goes on without it.
    }
  };

  return {
    load() {
      try {
        const text = backend.getItem(SAVE_KEY);
        if (text === null) return firstSave(backend.getItem(OLD_BEST_KEY));
        const value: unknown = JSON.parse(text);
        const found = sanitizeSave(value);
        // Somebody changed the save: the progress goes, the settings stay.
        return checkSeal(value) === 'broken'
          ? { ...defaultSave(), settings: found.settings }
          : found;
      } catch {
        return defaultSave();
      }
    },
    save,
    clear() {
      try {
        backend.removeItem(SAVE_KEY);
      } catch {
        // As in `save`.
      }
      // Without a new save, `load` would bring back the old best score.
      save(defaultSave());
    },
  };
}
