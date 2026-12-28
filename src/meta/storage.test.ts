import { afterEach, describe, expect, it, vi } from 'vitest';
import { defaultSave, defaultSettings } from './defaults';
import * as meta from './index';
import { createSaveStore, OLD_BEST_KEY, SAVE_KEY } from './storage';
import type { MetaApi, SaveData, StorageLike } from './types';

function fakeStorage(initial: Record<string, string> = {}) {
  const items = new Map(Object.entries(initial));
  return {
    items,
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
  };
}

const loadText = (text: string) =>
  createSaveStore(fakeStorage({ [SAVE_KEY]: text })).load();
const loadObject = (value: unknown) => loadText(JSON.stringify(value));

const full: SaveData = {
  version: 1,
  bestScore: 13321,
  totalXp: 4567,
  lifetime: {
    runs: 12,
    totalScore: 2000,
    totalHits: 1500,
    totalPlayMs: 360000.5,
    bestStreak: 44,
    bestMultiplier: 4,
    bestStageIndex: 5,
    perfects: 300,
    clutches: 7,
    fevers: 9,
    shieldsUsed: 2,
    bonusHits: { time: 11, gold: 8, freeze: 3, shield: 2 },
  },
  achievements: { 'score-50': '2026-01-02T03:04:05.000Z' },
  settings: {
    sfxVolume: 0.3,
    musicVolume: 0,
    muted: true,
    reducedMotion: true,
    screenShake: false,
  },
};

/** `full` with one field, given by a path such as `lifetime.runs`, replaced. */
function withField(path: string, value: unknown): unknown {
  const copy = structuredClone(full) as unknown as Record<string, unknown>;
  const keys = path.split('.');
  const last = keys.pop() as string;
  let target = copy;
  for (const key of keys) target = target[key] as Record<string, unknown>;
  if (value === undefined) delete target[last];
  else target[last] = value;
  return copy;
}

function read(data: unknown, path: string): unknown {
  return path
    .split('.')
    .reduce((node, key) => (node as Record<string, unknown>)[key], data);
}

const numberPaths = [
  'bestScore',
  'totalXp',
  'lifetime.runs',
  'lifetime.totalScore',
  'lifetime.totalHits',
  'lifetime.totalPlayMs',
  'lifetime.bestStreak',
  'lifetime.bestMultiplier',
  'lifetime.bestStageIndex',
  'lifetime.perfects',
  'lifetime.clutches',
  'lifetime.fevers',
  'lifetime.shieldsUsed',
  'lifetime.bonusHits.time',
  'lifetime.bonusHits.gold',
  'lifetime.bonusHits.freeze',
  'lifetime.bonusHits.shield',
  'settings.sfxVolume',
  'settings.musicVolume',
];
const flagPaths = [
  'settings.muted',
  'settings.reducedMotion',
  'settings.screenShake',
];

describe('the module', () => {
  it('has every function of the contract', () => {
    const api: MetaApi = meta;
    expect(Object.values(api).every(f => typeof f === 'function')).toBe(true);
  });

  it('has the given default settings', () => {
    expect(defaultSettings()).toEqual({
      sfxVolume: 0.8,
      musicVolume: 0.5,
      muted: false,
      reducedMotion: false,
      screenShake: true,
    });
  });

  it('gives a new default object each time', () => {
    defaultSave().lifetime.bonusHits.gold = 5;
    expect(defaultSave().lifetime.bonusHits.gold).toBe(0);
  });
});

describe('load and save', () => {
  it('gives the default for missing data', () => {
    expect(createSaveStore(fakeStorage()).load()).toEqual(defaultSave());
  });

  it('keeps all fields in a round trip', () => {
    const backend = fakeStorage();
    createSaveStore(backend).save(full);
    expect(createSaveStore(backend).load()).toEqual(full);
    expect([...backend.items.keys()]).toEqual([SAVE_KEY]);
  });

  it.each(['', '{', 'null', '42', '"text"', '[]', 'true', '{}'])(
    'gives the default for %j',
    text => {
      expect(loadText(text)).toEqual(defaultSave());
    }
  );

  it.each([0, 2, '1', null, undefined])(
    'gives the default for version %j',
    version => {
      expect(loadObject(withField('version', version))).toEqual(defaultSave());
    }
  );

  describe.each(numberPaths)('number %s', path => {
    it.each([-1, '5', null, true, {}, [], undefined])(
      'becomes its default for %j, and the rest stays',
      bad => {
        const expected = withField(path, read(defaultSave(), path)) as SaveData;
        // The stage comes from the best score.
        if (path === 'bestScore') expected.lifetime.bestStageIndex = 0;
        expect(loadObject(withField(path, bad))).toEqual(expected);
      }
    );

    it('becomes its default when it is not finite', () => {
      // 1e999 is valid JSON and reads as Infinity.
      const text = JSON.stringify(withField(path, 'BIG')).replace(
        '"BIG"',
        '1e999'
      );
      expect(read(loadText(text), path)).toBe(read(defaultSave(), path));
    });
  });

  describe.each(flagPaths)('flag %s', path => {
    it.each([0, 1, 'true', null, {}, undefined])(
      'becomes its default for %j, and the rest stays',
      bad => {
        const expected = withField(path, read(defaultSave(), path));
        expect(loadObject(withField(path, bad))).toEqual(expected);
      }
    );
  });

  it.each(['settings.sfxVolume', 'settings.musicVolume'])(
    'keeps %s within 0 to 1',
    path => {
      expect(read(loadObject(withField(path, 7)), path)).toBe(1);
      expect(read(loadObject(withField(path, 1)), path)).toBe(1);
      expect(read(loadObject(withField(path, 0)), path)).toBe(0);
    }
  );

  it('keeps the stage index at or below the stage of the best score', () => {
    const path = 'lifetime.bestStageIndex';
    // `full` has 13321 points. An older version had stage 11 at 3500.
    expect(read(loadObject(withField(path, 11)), path)).toBe(5);
    expect(read(loadObject(withField(path, 2.9)), path)).toBe(2);
  });

  it.each(['lifetime', 'lifetime.bonusHits', 'settings', 'achievements'])(
    'gives the default for a %s that is not an object',
    path => {
      for (const bad of [null, 5, 'x', [1], undefined]) {
        const expected = withField(path, read(defaultSave(), path));
        expect(loadObject(withField(path, bad))).toEqual(expected);
      }
    }
  );

  it('drops unknown and removed achievement ids and bad dates', () => {
    const date = '2026-01-02T03:04:05.000Z';
    const text = `{"version":1,"achievements":{"score-50":"${date}",
      "nope":"${date}","__proto__":"${date}","toString":"${date}",
      "first-gold":"${date}","streak-25":5,"first-fever":"soon"}}`;
    expect(loadText(text).achievements).toEqual({ 'score-50': date });
  });
});

describe('the old NewRecord key', () => {
  const loadOld = (value: string) =>
    createSaveStore(fakeStorage({ [OLD_BEST_KEY]: value })).load();

  it('gives the first best score and stays', () => {
    const backend = fakeStorage({ [OLD_BEST_KEY]: '87' });
    const store = createSaveStore(backend);
    expect(store.load()).toEqual({ ...defaultSave(), bestScore: 87 });
    store.save(store.load());
    expect(backend.items.get(OLD_BEST_KEY)).toBe('87');
    expect(store.load().bestScore).toBe(87);
  });

  it.each(['0', '-5', '12.5', 'abc', '', 'Infinity', 'null'])(
    'is ignored for %j',
    value => {
      expect(loadOld(value).bestScore).toBe(0);
    }
  );

  it('is ignored when a save exists, also a broken one', () => {
    for (const text of ['{', JSON.stringify(full)]) {
      const backend = fakeStorage({ [OLD_BEST_KEY]: '999', [SAVE_KEY]: text });
      expect(createSaveStore(backend).load().bestScore).not.toBe(999);
    }
  });

  it('does not come back after a clear', () => {
    const backend = fakeStorage({ [OLD_BEST_KEY]: '999' });
    const store = createSaveStore(backend);
    store.save(full);
    store.clear();
    expect(store.load()).toEqual(defaultSave());
    expect(backend.items.get(OLD_BEST_KEY)).toBe('999');
  });
});

describe('a storage that fails', () => {
  const broken = () => {
    throw new Error('blocked');
  };

  it('never makes the store throw', () => {
    const store = createSaveStore({
      getItem: broken,
      setItem: broken,
      removeItem: broken,
    });
    expect(store.load()).toEqual(defaultSave());
    expect(() => store.save(full)).not.toThrow();
    expect(() => store.clear()).not.toThrow();
  });

  it('can still be read when it is full', () => {
    const backend: StorageLike = {
      ...fakeStorage({ [SAVE_KEY]: JSON.stringify(full) }),
      setItem: broken,
    };
    const store = createSaveStore(backend);
    expect(() => store.save(defaultSave())).not.toThrow();
    expect(store.load()).toEqual(full);
  });
});

describe('without a backend', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('uses window.localStorage', () => {
    const localStorage = fakeStorage();
    vi.stubGlobal('window', { localStorage });
    createSaveStore().save(full);
    expect(localStorage.items.has(SAVE_KEY)).toBe(true);
  });

  it.each([
    ['no window', undefined],
    [
      'a blocked localStorage',
      {
        get localStorage(): never {
          throw new Error('SecurityError');
        },
      },
    ],
    ['no localStorage', {}],
  ])('keeps the data in memory with %s', (_name, window) => {
    vi.stubGlobal('window', window);
    const store = createSaveStore();
    expect(store.load()).toEqual(defaultSave());
    store.save(full);
    expect(store.load()).toEqual(full);
  });
});
