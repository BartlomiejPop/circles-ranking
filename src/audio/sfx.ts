/** The sound effects of the game events and of the menus. */
import { LAST_STAGE_INDEX } from '../core/stages';
import type { BonusKind, GameEvent } from '../core/types';
import { animalCallOf } from './animalCalls';
import { clickOf } from './clicks';
import { bell, brass, chime, mallet, slide, whoosh } from './instruments';
import { melodyDegree, melodyRoot, midiToFreq, pentatonic } from './scales';
import type { UiSound } from './types';
import type { VoicePool } from './voices';

type HitEvent = Extract<GameEvent, { type: 'circleHit' }>;

/** Where the effects get their key, so that they always fit the music. */
export interface KeySource {
  readonly melodyRoot: number;
  /** The stage of the player. It decides the sound of a hit. */
  readonly stageIndex: number;
}

/** A note that starts in the past loses its attack and clicks. */
const START_DELAY = 0.005;
/** The least time between two starts of the same sound, in seconds. */
const DEFAULT_GAP = 0.04;
const JINGLE_GAP = 0.3;

/** One hit can start several jingles. They wait for each other a little. */
const JINGLE_STAGGER = 0.18;
const MAX_JINGLE_WAIT = 0.5;

/** The call waits until the first chord of the fanfare is past its start. */
const CALL_DELAY = 0.22;

const URGENT_TICK_SLOW = 0.12;
const URGENT_TICK_FAST = 0.05;

export class Sfx {
  private readonly lastStart = new Map<string, number>();
  private nextJingleAt = 0;
  private nextUrgentTickAt = 0;

  constructor(
    private readonly ctx: BaseAudioContext,
    private readonly pool: VoicePool,
    private readonly key: KeySource
  ) {}

  handleEvent(event: GameEvent): void {
    switch (event.type) {
      case 'circleHit':
        if (event.circle.kind === 'target') this.targetHit(event);
        else this.bonusHit(event.circle.kind);
        break;
      case 'circleSpawned':
        if (event.circle.kind !== 'target') this.bonusAppeared();
        break;
      case 'circleExpired':
        this.once('expired', at => slide(this.pool, at, 520, 380, 0.07, 0.05));
        break;
      case 'misclick':
        this.once('misclick', at => {
          slide(this.pool, at, 140, 72, 0.16, 0.26);
          this.pool.play(at, {
            wave: 'noise',
            peak: 0.07,
            release: 0.05,
            filter: { type: 'lowpass', from: 500 },
          });
        });
        break;
      case 'multiplierChanged':
        if (event.to > event.from) this.multiplierUp(event.to);
        else {
          this.once('multiplierDown', at =>
            slide(this.pool, at + 0.04, 420, 170, 0.26, 0.11)
          );
        }
        break;
      case 'stageUp':
        this.stageUp(event.stageIndex);
        break;
      case 'milestone':
        this.jingle('milestone', at => bell(this.pool, at, this.note(10), 0.1));
        break;
      case 'newBest':
        this.jingle('newBest', at => {
          this.arpeggio(at, [0, 2, 3, 5, 7, 8], 0.075, 0.14);
          this.chord(at + 0.45, [5, 7, 8, 10], 0.05, 0.25, 0.7);
        });
        break;
      case 'feverStarted':
        this.jingle('fever', at => {
          whoosh(this.pool, at, 300, 6000, 0.45, 0.12);
          slide(this.pool, at, 180, 720, 0.45, 0.08);
          this.chord(at + 0.38, [5, 7, 8, 10], 0.05, 0.12, 0.6);
        });
        break;
      case 'feverEnded':
        this.once('feverEnded', at => {
          whoosh(this.pool, at, 3000, 300, 0.5, 0.1);
          slide(this.pool, at, 520, 200, 0.45, 0.07);
        });
        break;
      case 'freezeStarted':
        // Frost: a high breath of air, and a low hum under it.
        this.once('freezeStarted', at => {
          whoosh(this.pool, at, 7000, 2500, 0.6, 0.1);
          slide(this.pool, at, 220, 110, 0.6, 0.1);
        });
        break;
      case 'freezeEnded':
        this.once('freezeEnded', at =>
          whoosh(this.pool, at, 600, 3500, 0.25, 0.1)
        );
        break;
      case 'shieldGained':
        this.once('shieldGained', at =>
          this.chimes(at + 0.08, [5, 7, 10, 12], 0.07, 0.07)
        );
        break;
      case 'shieldBroken':
        this.shieldBroken();
        break;
      case 'runStarted':
        this.once('runStarted', at => this.arpeggio(at, [0, 3], 0.11, 0.14));
        break;
      case 'clockStarted':
        this.once('clockStarted', at => {
          whoosh(this.pool, at, 500, 4000, 0.22, 0.07);
          this.chimes(at, [5, 8], 0.06, 0.07);
        });
        break;
      case 'gameOver':
        this.gameOver();
        break;
      // These come together with an event that has a sound, or only the music
      // changes.
      case 'timeBonus':
      case 'paused':
      case 'resumed':
      case 'runAborted':
        break;
    }
  }

  playUi(sound: UiSound): void {
    switch (sound) {
      case 'click':
        this.once(sound, at =>
          mallet(this.pool, at, this.note(5), 0.13, 'normal', 0.12)
        );
        break;
      case 'toggle':
        this.once(sound, at =>
          mallet(this.pool, at, this.note(7), 0.11, 'normal', 0.1)
        );
        break;
      case 'open':
        this.once(sound, at => this.arpeggio(at, [3, 5], 0.06, 0.1));
        break;
      case 'close':
        this.once(sound, at => this.arpeggio(at, [5, 3], 0.06, 0.1));
        break;
      case 'achievement':
        this.jingle(sound, at => {
          this.arpeggio(at, [5, 7, 8], 0.09, 0.13);
          bell(this.pool, at + 0.27, this.note(10), 0.11);
        });
        break;
      case 'rankUp':
        this.jingle(sound, at => {
          this.arpeggio(at, [0, 2, 3, 5], 0.1, 0.15);
          this.chord(at + 0.4, [2, 3, 5, 7], 0.055, 0.4, 0.9);
          bell(this.pool, at + 0.4, this.note(10), 0.1);
        });
        break;
      case 'tick':
        this.once(sound, at =>
          this.pool.play(at, {
            wave: 'sine',
            freq: 1500,
            peak: 0.035,
            attack: 0.002,
            release: 0.02,
            priority: 'extra',
          })
        );
        break;
    }
  }

  /**
   * Quiet ticks while the time runs out. Call it on each frame.
   * `urgency` goes from 0 (no danger) to 1 (no time left).
   */
  urgent(urgency: number): void {
    if (urgency <= 0) {
      this.nextUrgentTickAt = 0;
      return;
    }
    const now = this.ctx.currentTime;
    if (now < this.nextUrgentTickAt) return;
    this.nextUrgentTickAt =
      now + URGENT_TICK_SLOW + (URGENT_TICK_FAST - URGENT_TICK_SLOW) * urgency;
    this.pool.play(now + START_DELAY, {
      wave: 'sine',
      freq: 700 + 500 * urgency,
      peak: 0.05 + 0.04 * urgency,
      release: 0.035,
      priority: 'extra',
    });
  }

  private targetHit(event: HitEvent): void {
    this.once('target', at => {
      const degree = melodyDegree(event.streak);
      const peak = event.grade === 'good' ? 0.3 : 0.35;
      clickOf(this.key.stageIndex)(this.pool, at, this.note(degree), peak);

      if (event.grade === 'perfect') {
        this.sparkle(at + 0.035, degree + 5, 0.075);
        this.sparkle(at + 0.08, degree + 7, 0.06);
      } else if (event.grade === 'great') {
        this.sparkle(at + 0.035, degree + 5, 0.04);
      }
      if (event.clutch) {
        whoosh(this.pool, at, 700, 5000, 0.16, 0.14);
        slide(this.pool, at, 300, 1200, 0.16, 0.07);
      }
      if (event.fever) this.shimmer(at, degree + 5);
    });
  }

  private bonusHit(kind: BonusKind): void {
    this.once(kind, at => {
      switch (kind) {
        case 'time':
          mallet(this.pool, at, this.note(7), 0.2, 'key', 0.2);
          mallet(this.pool, at + 0.08, this.note(10), 0.22, 'key', 0.4);
          break;
        case 'gold':
          this.chimes(at, [8, 10, 12, 13], 0.05, 0.12);
          break;
        case 'freeze':
          this.chimes(at, [15, 13, 12, 10, 8], 0.055, 0.07);
          break;
        case 'shield':
          for (const degree of [0, 2, 3]) {
            this.pool.play(at, {
              wave: 'triangle',
              freq: this.note(degree),
              peak: 0.09,
              attack: 0.12,
              release: 0.45,
              wet: true,
            });
          }
          break;
      }
    });
  }

  private bonusAppeared(): void {
    this.once('bonusAppeared', at =>
      chime(this.pool, at, this.note(12), 0.03, 0.15, 'extra')
    );
  }

  private multiplierUp(multiplier: number): void {
    const first = (multiplier - 2) * 2 + 1;
    this.jingle('multiplierUp', at =>
      this.arpeggio(at + 0.05, [first, first + 2, first + 4], 0.06, 0.13)
    );
  }

  private stageUp(stageIndex: number): void {
    // The music goes to the new key at its next bar. The fanfare leads there.
    const root = melodyRoot(stageIndex);
    const play = (at: number, degree: number, hold: number, release: number) =>
      brass(this.pool, at, this.note(degree, root), 0.065, hold, release);
    this.jingle('stageUp', at => {
      // A full pool drops the last voices, so the most important ones go first.
      const last = stageIndex === LAST_STAGE_INDEX;
      const top = at + (last ? 0.55 : 0.14);
      if (last) for (const degree of [0, 3, 5, 7]) play(top, degree, 0.6, 1.5);
      else for (const degree of [0, 2, 3, 5]) play(top, degree, 0.2, 0.7);

      const call = animalCallOf(stageIndex);
      call?.(this.pool, at + CALL_DELAY, this.note(0, root));

      play(at, 0, 0.04, 0.08);
      play(at, 3, 0.04, 0.08);
      if (last) {
        // One more step on the way up, and a deep drop under the top chord.
        play(at + 0.14, 2, 0.24, 0.2);
        play(at + 0.14, 5, 0.24, 0.2);
        slide(this.pool, top, 190, 65, 0.9, 0.2);
      }
      bell(this.pool, top, this.note(10, root), last ? 0.08 : 0.07);
    });
  }

  private shieldBroken(): void {
    this.once('shieldBroken', at => {
      this.pool.play(at, {
        wave: 'noise',
        peak: 0.16,
        attack: 0.002,
        release: 0.3,
        filter: { type: 'highpass', from: 2500, to: 6000 },
        wet: true,
        priority: 'key',
      });
      // Pieces of glass: high notes that are out of tune with each other.
      for (const [index, freq] of [2310, 3170, 4430].entries()) {
        chime(this.pool, at + index * 0.03, freq, 0.04, 0.18, 'extra');
      }
      this.chord(at + 0.16, [0, 2, 3, 5], 0.06, 0.15, 0.7);
    });
  }

  private gameOver(): void {
    this.once('gameOver', at => {
      // It goes down but ends on the home note, so it is calm and not a punishment.
      for (const [index, degree] of [5, 4, 2, 0].entries()) {
        const last = index === 3;
        const release = last ? 1.1 : 0.4;
        const freq = this.note(degree);
        mallet(this.pool, at + 0.1 + index * 0.17, freq, 0.17, 'key', release);
      }
      slide(this.pool, at, 95, 40, 0.9, 0.3);
      this.pool.play(at, {
        wave: 'noise',
        peak: 0.12,
        attack: 0.01,
        release: 0.5,
        filter: { type: 'lowpass', from: 400, to: 80 },
      });
    });
  }

  private sparkle(at: number, degree: number, peak: number): void {
    chime(this.pool, at, this.note(degree), peak, 0.28, 'extra');
  }

  /** Two notes a little out of tune beat against each other and glitter. */
  private shimmer(at: number, degree: number): void {
    for (const side of [-1, 1]) {
      this.pool.play(at + 0.02, {
        wave: 'triangle',
        freq: this.note(degree),
        detune: side * 14,
        peak: 0.035,
        attack: 0.03,
        release: 0.3,
        pan: side * 0.6,
        wet: true,
        priority: 'extra',
      });
    }
  }

  private arpeggio(
    at: number,
    degrees: readonly number[],
    gap: number,
    peak: number
  ): void {
    degrees.forEach((degree, index) =>
      mallet(this.pool, at + index * gap, this.note(degree), peak)
    );
  }

  private chimes(
    at: number,
    degrees: readonly number[],
    gap: number,
    peak: number
  ): void {
    degrees.forEach((degree, index) =>
      chime(this.pool, at + index * gap, this.note(degree), peak)
    );
  }

  private chord(
    at: number,
    degrees: readonly number[],
    peak: number,
    hold: number,
    release: number
  ): void {
    for (const degree of degrees) {
      brass(this.pool, at, this.note(degree), peak, hold, release);
    }
  }

  private note(degree: number, root = this.key.melodyRoot): number {
    return midiToFreq(root + pentatonic(degree));
  }

  /** Plays a sound now, but not when the same sound started a moment ago. */
  private once(
    name: string,
    play: (at: number) => void,
    gap = DEFAULT_GAP
  ): void {
    const now = this.ctx.currentTime;
    const last = this.lastStart.get(name);
    if (last !== undefined && now - last < gap) return;
    this.lastStart.set(name, now);
    play(now + START_DELAY);
  }

  private jingle(name: string, play: (at: number) => void): void {
    this.once(
      name,
      soonest => {
        const latest = soonest + MAX_JINGLE_WAIT;
        const at = Math.min(Math.max(soonest, this.nextJingleAt), latest);
        this.nextJingleAt = at + JINGLE_STAGGER;
        play(at);
      },
      JINGLE_GAP
    );
  }
}
