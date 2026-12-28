import { describe, expect, it } from 'vitest';

import { getStage, LAST_STAGE_INDEX, STAGES } from '../core/stages';
import type { GameEvent } from '../core/types';
import { ANIMAL_CALLS, animalCallOf } from './animalCalls';
import { CLICKS, clickOf } from './clicks';
import { FakeAudioContext, FakeNode, FakeOscillator } from './fakeAudioContext';
import { melodyRoot, midiToFreq } from './scales';
import { Sfx } from './sfx';
import { VoicePool, type VoiceSpec } from './voices';

const AT = 2;
const PEAK = 0.35;
const POOL_CAP = 24;
const FRAME = 1 / 60;

interface Played extends VoiceSpec {
  at: number;
}

/** Collects the voices that a recipe asks for. */
function voicesOf(play: (pool: VoicePool) => void): Played[] {
  const played: Played[] = [];
  const pool = {
    play: (at: number, spec: VoiceSpec) => played.push({ at, ...spec }),
  };
  play(pool as unknown as VoicePool);
  return played;
}

const endOf = ({ at, attack = 0.004, hold = 0, release }: Played): number =>
  at + attack + hold + release;

describe('clicks', () => {
  it('has a different click for each stage', () => {
    expect(CLICKS).toHaveLength(STAGES.length);
    const sounds = STAGES.map(({ index }) =>
      JSON.stringify(voicesOf(pool => clickOf(index)(pool, AT, 440, PEAK)))
    );
    expect(new Set(sounds).size).toBe(STAGES.length);
  });

  it.each(STAGES.map(({ index, name }) => [name, index] as const))(
    '%s: starts at once, carries the note and ends soon',
    (_, index) => {
      for (const freq of [233, 440, 1760]) {
        const voices = voicesOf(pool => clickOf(index)(pool, AT, freq, PEAK));
        expect(voices.length).toBeGreaterThan(0);
        expect(voices.length).toBeLessThanOrEqual(3);
        for (const voice of voices) {
          expect(voice.at).toBe(AT);
          expect(voice.attack ?? 0.004).toBeLessThan(0.005);
          // A longer note would stay in the pool and block fast clicks.
          expect(endOf(voice) - AT).toBeLessThanOrEqual(0.52);
        }
        const keys = voices.filter(({ priority }) => priority === 'key');
        expect(keys).toHaveLength(1);
        expect(voices[0]).toBe(keys[0]);
        expect(keys[0]?.toFreq ?? keys[0]?.freq).toBe(freq);
        expect(
          voices.slice(1).every(({ priority }) => priority === 'extra')
        ).toBe(true);
      }
    }
  );
});

describe('animal calls', () => {
  it('has one for each stage after the first', () => {
    expect(ANIMAL_CALLS).toHaveLength(STAGES.length);
    expect(animalCallOf(0)).toBeNull();
    const calls = STAGES.slice(1).map(({ index }) => animalCallOf(index));
    expect(calls.every(Boolean)).toBe(true);
    expect(new Set(calls).size).toBe(calls.length);
  });

  it.each(STAGES.slice(1).map(({ index, name }) => [name, index] as const))(
    '%s: is short and leaves room in the pool',
    (_, index) => {
      const root = midiToFreq(melodyRoot(index));
      const voices = voicesOf(pool => animalCallOf(index)?.(pool, AT, root));
      expect(voices.length).toBeLessThanOrEqual(5);
      const length = Math.max(...voices.map(endOf)) - AT;
      expect(length).toBeGreaterThanOrEqual(0.25);
      expect(length).toBeLessThanOrEqual(0.62);
    }
  );
});

describe('a full voice pool', () => {
  const hit = (streak: number): GameEvent => ({
    type: 'circleHit',
    circle: {
      id: 1,
      kind: 'target',
      x: 0,
      y: 0,
      radius: 40,
      ageMs: 200,
      lifeMs: null,
    },
    x: 0,
    y: 0,
    grade: 'perfect',
    clutch: true,
    points: 2,
    reactionMs: 100,
    streak,
    multiplier: 1,
    perfectChain: 1,
    score: 10,
    fever: true,
  });

  it.each(STAGES.slice(1).map(({ index }) => index))(
    'plays every click around the start of stage %i',
    stageIndex => {
      const fake = new FakeAudioContext();
      void fake.resume();
      const ctx = fake as unknown as AudioContext;
      const out = new FakeNode(fake) as unknown as AudioNode;
      const pool = new VoicePool(
        ctx,
        ctx.createBuffer(1, 8000, 8000),
        { dry: out, wet: out },
        POOL_CAP
      );
      const sfx = new Sfx(ctx, pool, {
        melodyRoot: melodyRoot(stageIndex),
        stageIndex,
      });

      let clicks = 0;
      let heard = 0;
      // Eight clicks in a second is twice the speed of a very good player.
      const clickEvery = Math.round(0.125 / FRAME);
      for (let frame = 0; frame < 180; frame++) {
        fake.advance(FRAME);
        if (frame % clickEvery === 0) {
          const before = new Set(fake.sources);
          sfx.handleEvent(hit(clicks + 1));
          clicks++;
          // The click asks for its voices first, so its main voice comes first.
          const [first] = [...fake.sources].filter(s => !before.has(s));
          const events =
            first instanceof FakeOscillator ? first.frequency.events : [];
          const [main] = voicesOf(p =>
            clickOf(stageIndex)(p, 0, events.at(-1)?.value ?? 0, PEAK)
          );
          const startFreq = events[0]?.value ?? 0;
          if (main?.freq && Math.abs(main.freq - startFreq) < 0.01) heard++;
        }
        if (frame === 61) {
          sfx.handleEvent({ type: 'multiplierChanged', from: 2, to: 3 });
          sfx.handleEvent({
            type: 'stageUp',
            stageIndex,
            stage: getStage(stageIndex),
          });
          sfx.handleEvent({ type: 'newBest', score: 51, previousBest: 50 });
        }
      }
      expect(heard).toBe(clicks);
    }
  );

  it('plays the longest fanfare in the last stage', () => {
    const lengthOf = (stageIndex: number): number => {
      const played: Played[] = [];
      const pool = {
        play: (at: number, spec: VoiceSpec) => played.push({ at, ...spec }),
      } as unknown as VoicePool;
      const ctx = { currentTime: 0 } as BaseAudioContext;
      const key = { melodyRoot: melodyRoot(stageIndex), stageIndex };
      new Sfx(ctx, pool, key).handleEvent({
        type: 'stageUp',
        stageIndex,
        stage: getStage(stageIndex),
      });
      return Math.max(...played.map(endOf));
    };
    expect(lengthOf(LAST_STAGE_INDEX)).toBeGreaterThan(
      lengthOf(LAST_STAGE_INDEX - 1) + 0.8
    );
  });
});
