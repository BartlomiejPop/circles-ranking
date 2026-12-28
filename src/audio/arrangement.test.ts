import { describe, expect, it } from 'vitest';

import { STAGES } from '../core/stages';
import {
  type Arrangement,
  arrangementFor,
  LOBBY,
  PHRASE_BARS,
  STEPS_PER_BAR,
  stepSeconds,
} from './arrangement';

const stages = STAGES.map(({ index }) => arrangementFor(index));

const hits = (layer: readonly number[]): number =>
  layer.filter(loud => loud > 0).length;

const notes = (bar: readonly (object | null)[]): number =>
  bar.filter(note => note !== null).length;

/** How many notes one bar plays, on average. */
function density(music: Arrangement): number {
  const melody = music.lead.reduce((sum, bar) => sum + notes(bar), 0);
  return (
    hits(music.kick) +
    hits(music.clap) +
    hits(music.hat) +
    hits(music.openHat) +
    hits(music.stab) +
    notes(music.bass) +
    music.arp.filter(note => note >= 0).length +
    (music.lead.length > 0 ? melody / music.lead.length : 0) *
      (music.echoSteps > 0 ? 2 : 1) +
    (music.pad ? 1 : 0)
  );
}

describe('the music of the stages', () => {
  it('is fast from the first stage, and gets faster', () => {
    expect(stages[0]?.bpm).toBeGreaterThanOrEqual(135);
    stages.slice(1).forEach((music, index) => {
      expect(music.bpm).toBeGreaterThan(stages[index]?.bpm ?? Infinity);
    });
    expect(stages.at(-1)?.bpm).toBeLessThanOrEqual(170);
  });

  it('has a kick on every beat and a rolling bass in every stage', () => {
    for (const music of stages) {
      for (const beat of [0, 4, 8, 12]) expect(music.kick[beat]).toBe(1);
      expect(notes(music.bass)).toBe(12);
    }
  });

  it('changes in every stage, and never plays less', () => {
    stages.slice(1).forEach((music, index) => {
      const before = stages[index] as Arrangement;
      expect({ ...music, bpm: 0 }).not.toEqual({ ...before, bpm: 0 });
      expect(density(music)).toBeGreaterThanOrEqual(density(before));
    });
    expect(density(stages.at(-1) as Arrangement)).toBeGreaterThan(
      density(stages[0] as Arrangement) * 3
    );
  });

  it('writes every layer as one bar of sixteenth notes', () => {
    for (const music of [...stages, LOBBY]) {
      const layers = [
        music.kick,
        music.clap,
        music.hat,
        music.openHat,
        music.stab,
        music.fillKick,
        music.fillSnare,
        music.bass,
        music.arp,
        ...music.lead,
      ];
      for (const layer of layers) expect(layer).toHaveLength(STEPS_PER_BAR);
    }
  });

  it('writes a melody as whole phrases, with notes of two octaves', () => {
    for (const music of stages) {
      expect(music.lead.length % PHRASE_BARS).toBe(0);
      for (const bar of music.lead) {
        for (const note of bar) {
          if (!note) continue;
          expect(note.value).toBeGreaterThanOrEqual(0);
          expect(note.value).toBeLessThanOrEqual(11);
        }
      }
    }
    expect(stages[2]?.lead).toHaveLength(0);
    expect(stages[4]?.lead).toHaveLength(PHRASE_BARS * 2);
  });

  it('gives each note the steps to the next one', () => {
    const bass = arrangementFor(3).bass;
    expect(bass[0]).toBeNull();
    expect(bass[1]).toEqual({ value: 0, steps: 1 });
    // The note before a rest lasts through the rest.
    expect(bass[3]).toEqual({ value: 1, steps: 2 });
    // The last note ends at the bar line.
    expect(bass[15]).toEqual({ value: 1, steps: 1 });
  });

  it('ends each phrase with a drum fill', () => {
    for (const music of stages)
      expect(hits(music.fillSnare)).toBeGreaterThan(2);
    expect(hits(arrangementFor(1).fillKick)).toBe(3);
  });

  it('uses the first stage for a stage that does not exist', () => {
    expect(arrangementFor(99)).toBe(stages[0]);
  });
});

describe('the music of the menu', () => {
  it('is slower and softer than a run, with the same beat', () => {
    expect(LOBBY.bpm).toBeLessThan(stages[0]?.bpm ?? 0);
    expect(LOBBY.bpm).toBeGreaterThanOrEqual(120);
    for (const beat of [0, 4, 8, 12]) {
      expect(LOBBY.kick[beat]).toBeGreaterThan(0);
      expect(LOBBY.kick[beat]).toBeLessThan(1);
    }
    expect(notes(LOBBY.bass)).toBe(12);
    expect(LOBBY.lead).toHaveLength(0);
  });
});

describe('stepSeconds', () => {
  it('is a sixteenth note', () => {
    expect(stepSeconds(120)).toBe(0.125);
  });
});
