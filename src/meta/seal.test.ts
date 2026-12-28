import { describe, expect, it } from 'vitest';
import { defaultSave } from './defaults';
import { checkSeal } from './seal';
import { createSaveStore, SAVE_KEY } from './storage';
import type { SaveData } from './types';

function storage(text?: string) {
  const items = new Map<string, string>();
  if (text !== undefined) items.set(SAVE_KEY, text);
  return {
    items,
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
  };
}

const save: SaveData = { ...defaultSave(), bestScore: 900, totalXp: 1500 };
save.settings.musicVolume = 0.25;

function savedText(): string {
  const backend = storage();
  createSaveStore(backend).save(save);
  return backend.items.get(SAVE_KEY) ?? '';
}

describe('the seal of the save', () => {
  it('accepts a save of the game', () => {
    expect(checkSeal(JSON.parse(savedText()))).toBe('good');
    expect(createSaveStore(storage(savedText())).load()).toEqual(save);
  });

  it('finds a changed score, and keeps only the settings', () => {
    const text = savedText().replace('900', '99999');
    expect(createSaveStore(storage(text)).load()).toEqual({
      ...defaultSave(),
      settings: save.settings,
    });
  });

  it('keeps the progress of a save from before the seal', () => {
    const old = storage(JSON.stringify(save));
    const store = createSaveStore(old);
    expect(store.load()).toEqual(save);
    store.save(store.load());
    expect(checkSeal(JSON.parse(old.items.get(SAVE_KEY) ?? ''))).toBe('good');
  });
});
