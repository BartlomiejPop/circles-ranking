import { BONUS_COLORS } from '../core/config';
import { getStage, LAST_STAGE_INDEX, type StagePalette } from '../core/stages';
import type {
  BonusKind,
  CircleState,
  GameEvent,
  GameState,
} from '../core/types';
import {
  DANGER,
  FIRE,
  GOLD,
  GREY,
  hslToHex,
  ICE,
  VIOLET,
  WHITE,
} from './color';
import { FloatingTexts } from './floatingText';
import { clamp, randomBetween } from './math';
import type { Overlays } from './overlays';
import { ParticleSystem } from './particles';
import { ScreenShake } from './shake';
import { Shockwaves } from './shockwaves';
import type { SpriteStore } from './sprites';
import { targetHue } from './target';

type Hit = Extract<GameEvent, { type: 'circleHit' }>;

interface Task {
  waitMs: number;
  run: () => void;
}

const UP = -Math.PI / 2;
const GOLD_MIX = [GOLD, '#fff3b0', FIRE] as const;
const BEST_RAIN_MS = 2000;
const FINALE_RAIN_MS = 4000;
/** Late in a run the milestones come fast. Then each gives one firework only. */
const FIREWORK_REST_MS = 1500;
const CHAIN_TEXT_EVERY = 5;
/** Texts keep this many target radii clear: the orb and its timer ring. */
const CLEAR_RADII = 1.4;

const partyColors = (palette: StagePalette): string[] => [
  palette.accent,
  palette.accentAlt,
  GOLD,
  WHITE,
];

/** Turns the game events into particles, rings, texts, shakes and flashes. */
export class Effects {
  private readonly particles: ParticleSystem;
  private readonly waves = new Shockwaves();
  private readonly texts = new FloatingTexts();
  private readonly shake = new ScreenShake();
  private tasks: Task[] = [];
  private calm = false;

  private width = 0;
  private height = 0;
  /** Makes the screen effects smaller on a phone. */
  private unit = 1;
  private stageIndex = 0;
  private targetX = 0;
  private targetY = 0;
  private hitX = 0;
  private hitY = 0;
  private hitRadius = 0;
  private bestRainMs = 0;
  private sinceFireworksMs = FIREWORK_REST_MS;
  /** Parts of a particle that wait for the next frame. */
  private emberDebt = 0;
  private snowDebt = 0;
  private rainDebt = 0;

  constructor(
    sprites: SpriteStore,
    private readonly overlays: Overlays
  ) {
    this.particles = new ParticleSystem(sprites);
  }

  get shakeX(): number {
    return this.shake.x;
  }

  get shakeY(): number {
    return this.shake.y;
  }

  setOptions(calm: boolean, screenShake: boolean): void {
    this.calm = calm;
    this.particles.calm = calm;
    this.shake.enabled = screenShake && !calm;
  }

  resize(width: number, height: number): void {
    this.width = width;
    this.height = height;
    this.unit = clamp(Math.min(width, height) / 750, 0.55, 1.3);
  }

  clear(): void {
    this.particles.clear();
    this.waves.clear();
    this.texts.clear();
    this.shake.reset();
    this.overlays.reset();
    this.tasks = [];
    this.bestRainMs = 0;
    this.sinceFireworksMs = FIREWORK_REST_MS;
  }

  update(state: GameState, dtMs: number): void {
    this.stageIndex = state.stageIndex;
    this.sinceFireworksMs += dtMs;
    this.runTasks(dtMs);
    const live = state.phase === 'playing' || state.phase === 'ready';
    const target = live
      ? state.circles.find(circle => circle.kind === 'target')
      : undefined;
    if (live) this.followState(state, target, dtMs);
    if (this.bestRainMs > 0) {
      this.bestRainMs -= dtMs;
      this.rainDebt = this.emit(this.rainDebt, 75, dtMs, this.dropGold);
    }
    this.particles.update(dtMs, this.height);
    this.waves.update(dtMs);
    this.texts.update(
      dtMs,
      this.width,
      this.height,
      target
        ? { x: target.x, y: target.y, radius: target.radius * CLEAR_RADII }
        : null
    );
    this.shake.update(dtMs);
  }

  drawLights(ctx: CanvasRenderingContext2D): void {
    this.particles.draw(ctx);
    this.waves.draw(ctx);
  }

  drawTexts(ctx: CanvasRenderingContext2D): void {
    this.texts.draw(ctx);
  }

  handleEvent(event: GameEvent): void {
    switch (event.type) {
      case 'runStarted':
      case 'runAborted':
        this.clear();
        this.stageIndex = 0;
        break;
      case 'circleSpawned':
        this.onSpawn(event.circle);
        break;
      case 'circleHit':
        this.hitX = event.circle.x;
        this.hitY = event.circle.y;
        this.hitRadius = event.circle.radius;
        if (event.circle.kind === 'target') this.onTargetHit(event);
        else this.onBonusHit(event, event.circle.kind);
        break;
      case 'circleExpired':
        this.onExpired(event.circle);
        break;
      case 'misclick':
        this.onMisclick(event.x, event.y);
        break;
      case 'multiplierChanged':
        if (event.to < event.from) this.onMultiplierLost();
        else this.later(0, () => this.onMultiplierUp(event.to));
        break;
      case 'stageUp':
        this.stageIndex = event.stageIndex;
        this.onStageUp(event.stage.palette);
        break;
      case 'timeBonus':
        if (event.source === 'circle') this.onTimeBonus(event.amountMs);
        break;
      case 'milestone':
        this.onMilestone(event.score);
        break;
      case 'newBest':
        this.bestRainMs = BEST_RAIN_MS;
        break;
      case 'feverStarted':
        this.later(0, () => this.onFeverStarted());
        break;
      case 'freezeStarted':
        this.overlays.flash(ICE, 0.2);
        break;
      case 'shieldBroken':
        this.onShieldBroken(event.circle);
        break;
      case 'gameOver':
        this.onGameOver(event.circle);
        break;
      // The state shows the rest of these, or another module does.
      case 'clockStarted':
      case 'feverEnded':
      case 'freezeEnded':
      case 'shieldGained':
      case 'paused':
      case 'resumed':
        break;
    }
  }

  private get palette(): StagePalette {
    return getStage(this.stageIndex).palette;
  }

  private onSpawn(circle: CircleState): void {
    const { kind, x, y, radius } = circle;
    if (kind === 'target') {
      this.targetX = x;
      this.targetY = y;
      // A ring that closes on the new target leads the eye to it.
      this.waves.add({
        x,
        y,
        from: radius * 2.4,
        to: radius * 1.3,
        width: 2,
        lifeMs: 200,
        color: this.palette.accent,
        strength: 0.6,
      });
      return;
    }
    this.waves.add({
      x,
      y,
      from: radius,
      to: radius * 1.8,
      width: 2,
      lifeMs: 300,
      color: BONUS_COLORS[kind],
      strength: 0.5,
    });
  }

  private onTargetHit(hit: Hit): void {
    const { circle, grade, multiplier, fever } = hit;
    const { x, y, radius } = circle;
    const palette = this.palette;
    const hue = targetHue(circle.id, palette);
    const main = hslToHex(hue, 0.96, 0.63);
    const colors = fever
      ? [...GOLD_MIX, main]
      : [main, hslToHex(hue + 14, 1, 0.76), palette.accent, WHITE];
    const gradeExtra = grade === 'perfect' ? 16 : grade === 'great' ? 7 : 0;
    const count = 14 + gradeExtra + (multiplier - 1) * 5 + (fever ? 14 : 0);
    const power = 1 + (multiplier - 1) * 0.1;

    this.bloom(x, y, radius * 2.6, fever ? GOLD : main);
    this.particles.burst({
      kind: 'spark',
      x,
      y,
      count: count * 0.55,
      colors,
      speed: [radius * 4 * power, radius * 13 * power],
      lifeMs: [240, 520],
      size: [2, 4.5],
      drag: 4,
      startRadius: radius * 0.5,
    });
    this.particles.burst({
      kind: 'glow',
      x,
      y,
      count: count * 0.45,
      colors,
      speed: [radius * 1.5, radius * 7 * power],
      lifeMs: [350, 750],
      size: [2, 5],
      gravity: 260,
      drag: 2.5,
      startRadius: radius * 0.4,
    });
    this.waves.add({
      x,
      y,
      from: radius * 0.9,
      to: radius * (grade === 'perfect' ? 2.2 : 1.9),
      width: 2,
      lifeMs: 300,
      color: fever ? GOLD : main,
      strength: 0.45,
    });
    this.shake.add(1.2 + multiplier * 0.6 + (fever ? 1 : 0));

    this.addPoints(hit, fever ? GOLD : WHITE);
    this.addGradeText(hit);
  }

  private addPoints(hit: Hit, color: string): void {
    if (hit.points <= 0) return;
    const size = 24 + 26 * Math.min(1, Math.sqrt(hit.points / 120));
    this.texts.add({
      text: `+${hit.points}`,
      x: hit.circle.x,
      y: hit.circle.y,
      size: size * this.textScale,
      color,
      rise: 56 * this.textScale,
      lifeMs: 800,
    });
  }

  private addGradeText(hit: Hit): void {
    const { circle, grade, clutch, perfectChain } = hit;
    const base = {
      x: circle.x,
      y: circle.y + 36 * this.textScale,
      rise: 44 * this.textScale,
      lifeMs: 700,
      font: 'body',
    } as const;
    if (clutch) {
      this.texts.add({
        ...base,
        text: 'CLUTCH!',
        size: 30 * this.textScale,
        color: '#ff7a6b',
        lifeMs: 800,
      });
    } else if (grade === 'perfect') {
      const onChain = perfectChain > 0 && perfectChain % CHAIN_TEXT_EVERY === 0;
      this.texts.add({
        ...base,
        text: onChain ? `PERFECT x${perfectChain}` : 'PERFECT',
        size: (onChain ? 23 : 17) * this.textScale,
        color: '#ffe98a',
      });
    } else if (grade === 'great') {
      this.texts.add({
        ...base,
        text: 'GREAT',
        size: 18 * this.textScale,
        color: this.palette.accent,
      });
    }
  }

  private onBonusHit(hit: Hit, kind: BonusKind): void {
    const { x, y, radius } = hit.circle;
    const color = BONUS_COLORS[kind];
    this.bloom(x, y, radius * 3.4, color);
    this.waves.add({
      x,
      y,
      from: radius,
      to: radius * 2.2,
      width: 3,
      lifeMs: 320,
      color,
      strength: 0.6,
    });
    this.particles.burst({
      kind: 'spark',
      x,
      y,
      count: 20,
      colors: [color, WHITE],
      speed: [140, 520],
      lifeMs: [260, 560],
      size: [2, 4],
      drag: 3.5,
      startRadius: radius * 0.6,
    });

    switch (kind) {
      case 'gold':
        this.particles.burst({
          kind: 'coin',
          x,
          y,
          count: 26,
          colors: [GOLD],
          speed: [220, 620],
          lifeMs: [800, 1300],
          size: [5, 9],
          gravity: 1300,
          angle: UP,
          spread: 2,
        });
        this.shake.add(6);
        this.addPoints(hit, GOLD);
        break;
      case 'time':
        // The text comes with the event `timeBonus`, which has the amount.
        break;
      case 'freeze':
        this.particles.burst({
          kind: 'shard',
          x,
          y,
          count: 18,
          colors: [ICE, WHITE, '#c9ecff'],
          speed: [120, 420],
          lifeMs: [450, 900],
          size: [5, 11],
          gravity: 300,
          drag: 2,
        });
        this.addBonusText('FREEZE', color);
        break;
      case 'shield':
        this.waves.add({
          x,
          y,
          from: radius * 2.4,
          to: radius,
          width: 3,
          lifeMs: 400,
          color,
          strength: 0.7,
        });
        this.addBonusText('SHIELD', color);
        break;
    }
  }

  /** The core sends it right after the hit of the time circle. */
  private onTimeBonus(amountMs: number): void {
    const seconds = Number((amountMs / 1000).toFixed(2));
    const text = seconds > 0 ? `+${seconds} s` : 'MAX';
    this.addBonusText(text, BONUS_COLORS.time);
  }

  /** At the place of the last hit. */
  private addBonusText(text: string, color: string): void {
    this.texts.add({
      text,
      x: this.hitX,
      y: this.hitY,
      size: 30 * this.textScale,
      color,
      rise: 60 * this.textScale,
      lifeMs: 800,
    });
  }

  private onExpired({ kind, x, y, radius }: CircleState): void {
    if (kind === 'target') return;
    this.particles.burst({
      kind: 'glow',
      x,
      y,
      count: 10,
      colors: [BONUS_COLORS[kind], GREY],
      speed: [20, 90],
      lifeMs: [300, 600],
      size: [2, 4],
      drag: 2,
      startRadius: radius * 0.7,
    });
  }

  private onMisclick(x: number, y: number): void {
    this.waves.add({
      x,
      y,
      from: 4,
      to: 30,
      width: 2,
      lifeMs: 380,
      color: GREY,
      strength: 0.8,
    });
    this.texts.add({
      text: '×',
      x,
      y,
      size: 26,
      color: '#c3c9dd',
      lifeMs: 420,
      rise: 0,
      font: 'body',
    });
  }

  private onMultiplierLost(): void {
    this.particles.burst({
      kind: 'glow',
      x: this.targetX,
      y: this.targetY,
      count: 16,
      colors: [GREY, '#6f7690'],
      speed: [10, 70],
      lifeMs: [300, 550],
      size: [2, 4],
      gravity: 220,
      startRadius: 70 * this.unit,
    });
  }

  private onMultiplierUp(multiplier: number): void {
    const { hitX: x, hitY: y } = this;
    const { accent, accentAlt } = this.palette;
    this.waves.add({
      x,
      y,
      from: this.hitRadius,
      to: this.hitRadius * 2.6,
      width: 3,
      lifeMs: 340,
      color: accent,
      strength: 0.6,
    });
    this.particles.burst({
      kind: 'spark',
      x,
      y,
      count: 14 + multiplier * 4,
      colors: [accent, accentAlt, WHITE],
      speed: [260 * this.unit, 620 * this.unit],
      lifeMs: [300, 600],
      size: [2, 4],
      drag: 3,
      startRadius: 40 * this.unit,
    });
  }

  private onStageUp(palette: StagePalette): void {
    // From the last hit: the new level comes out of the circle.
    const x = this.hitX;
    const y = this.hitY;
    const reach = Math.hypot(this.width, this.height);
    this.overlays.flash(palette.accent, 0.12);
    this.shake.add(6);
    if (this.stageIndex >= LAST_STAGE_INDEX) this.bestRainMs = FINALE_RAIN_MS;
    this.waves.add({
      x,
      y,
      from: 10,
      to: reach,
      width: 5,
      lifeMs: 600,
      color: palette.accent,
      strength: 0.6,
    });
    this.later(100, () =>
      this.waves.add({
        x,
        y,
        from: 10,
        to: reach,
        width: 3,
        lifeMs: 500,
        color: palette.accentAlt,
        strength: 0.45,
      })
    );
    // Two confetti guns, one at each side, that shoot up and in.
    for (const side of [0, 1]) {
      this.particles.burst({
        kind: 'confetti',
        x: side * this.width,
        y: this.height * 0.75,
        count: 55,
        colors: partyColors(palette),
        speed: [450 * this.unit, 1250 * this.unit],
        lifeMs: [1300, 2300],
        size: [5, 9],
        gravity: 700,
        drag: 1.3,
        angle: UP + (side === 0 ? 0.5 : -0.5),
        spread: 0.8,
      });
    }
  }

  private onMilestone(score: number): void {
    const rested = this.sinceFireworksMs >= FIREWORK_REST_MS;
    this.sinceFireworksMs = 0;
    const count = rested ? 2 + Math.min(2, Math.floor(score / 300)) : 1;
    for (let i = 0; i < count; i++) this.later(i * 190, this.firework);
  }

  private readonly firework = (): void => {
    const x = this.width * randomBetween(0.15, 0.85);
    const y = this.height * randomBetween(0.14, 0.42);
    const { accent, accentAlt } = this.palette;
    const color = [accent, accentAlt, GOLD][Math.floor(Math.random() * 3)];
    const colors = [color ?? accent, WHITE];
    this.bloom(x, y, 90 * this.unit, color ?? accent);
    this.particles.burst({
      kind: 'spark',
      x,
      y,
      count: 26,
      colors,
      speed: [240 * this.unit, 480 * this.unit],
      lifeMs: [600, 1050],
      size: [2, 3.5],
      gravity: 240,
      drag: 2.2,
    });
    this.particles.burst({
      kind: 'glow',
      x,
      y,
      count: 14,
      colors,
      speed: [60 * this.unit, 260 * this.unit],
      lifeMs: [700, 1200],
      size: [2, 4],
      gravity: 160,
      drag: 1.6,
    });
  };

  private onFeverStarted(): void {
    const { hitX: x, hitY: y } = this;
    this.overlays.flash(GOLD, 0.26);
    this.shake.add(7);
    this.waves.add({
      x,
      y,
      from: 20,
      to: 220 * this.unit,
      width: 4,
      lifeMs: 450,
      color: GOLD,
      strength: 0.6,
    });
    this.particles.burst({
      kind: 'spark',
      x,
      y,
      count: 50,
      colors: GOLD_MIX,
      speed: [250 * this.unit, 900 * this.unit],
      lifeMs: [400, 900],
      size: [2, 5],
      drag: 2.5,
    });
  }

  private onShieldBroken({ x, y, radius }: CircleState): void {
    this.overlays.flash(WHITE, 0.42);
    this.shake.add(14);
    this.particles.burst({
      kind: 'shard',
      x,
      y,
      count: 30,
      colors: [VIOLET, '#e7d9ff', '#8f6be0'],
      speed: [160, 640],
      lifeMs: [600, 1100],
      size: [7, 16],
      gravity: 700,
      drag: 1.2,
      startRadius: radius * 1.5,
    });
    this.waves.add({
      x,
      y,
      from: radius * 1.5,
      to: radius * 4,
      width: 4,
      lifeMs: 550,
      color: VIOLET,
      strength: 0.8,
    });
    this.texts.add({
      text: 'SAVED!',
      x,
      // Above the timer ring, because the target can still be there.
      y: y - radius * 2.2,
      size: 42 * this.textScale,
      color: '#e7d9ff',
      lifeMs: 800,
      rise: 40,
    });
  }

  private onGameOver(circle: CircleState): void {
    const { x, y, radius } = circle;
    const hue = targetHue(circle.id, this.palette);
    const colors = [
      hslToHex(hue, 0.96, 0.63),
      hslToHex(hue + 14, 1, 0.76),
      DANGER,
      WHITE,
    ];
    this.bestRainMs = 0;
    this.overlays.flash(DANGER, 0.3);
    this.shake.add(24);
    this.bloom(x, y, radius * 5, DANGER);
    this.particles.burst({
      kind: 'spark',
      x,
      y,
      count: 60,
      colors,
      speed: [200, 1000],
      lifeMs: [500, 1100],
      size: [2, 6],
      drag: 2.4,
    });
    this.particles.burst({
      kind: 'shard',
      x,
      y,
      count: 34,
      colors,
      speed: [120, 620],
      lifeMs: [900, 1700],
      size: [6, radius * 0.4],
      gravity: 650,
      drag: 0.8,
      startRadius: radius * 0.4,
    });
    for (let i = 0; i < 3; i++) {
      this.waves.add({
        x,
        y,
        from: radius,
        to: radius * (3 + i * 2),
        width: 5 - i,
        lifeMs: 400 + i * 100,
        color: i === 0 ? WHITE : DANGER,
        strength: 0.8,
      });
    }
  }

  /** Effects that last as long as a part of the state does. */
  private followState(
    state: GameState,
    target: CircleState | undefined,
    dtMs: number
  ): void {
    if (target) {
      this.targetX = target.x;
      this.targetY = target.y;
      if (state.fever.active) {
        this.emberDebt = this.emit(this.emberDebt, 30, dtMs, () =>
          this.dropEmber(target)
        );
      }
    }
    if (state.freezeMs > 0) {
      this.snowDebt = this.emit(this.snowDebt, 16, dtMs, this.dropSnow);
    }
  }

  private dropEmber({ x, y, radius }: CircleState): void {
    this.particles.burst({
      kind: 'glow',
      x: x + randomBetween(-1, 1) * radius,
      y: y + randomBetween(-0.6, 0.6) * radius,
      count: 1,
      colors: GOLD_MIX,
      speed: [60, 160],
      lifeMs: [400, 850],
      size: [2, 4.5],
      gravity: -140,
      angle: UP,
      spread: 1,
    });
  }

  private readonly dropSnow = (): void => {
    this.particles.burst({
      kind: 'snow',
      x: Math.random() * this.width,
      y: Math.random() * this.height * 0.8,
      count: 1,
      colors: ['#dff4ff', ICE],
      speed: [20, 60],
      lifeMs: [1600, 2800],
      size: [1.6, 4],
      angle: Math.PI / 2,
      spread: 0.6,
    });
  };

  private readonly dropGold = (): void => {
    this.particles.burst({
      kind: 'confetti',
      x: Math.random() * this.width,
      y: -12,
      count: 1,
      colors: [GOLD, '#fff3b0', '#e8a917', WHITE],
      speed: [90, 260],
      lifeMs: [2200, 3600],
      size: [5, 9],
      gravity: 180,
      drag: 0.6,
      angle: Math.PI / 2,
      spread: 0.7,
    });
  };

  /**
   * Calls `drop` at a rate for each second. Returns the part of a particle
   * that is left for the next frame.
   */
  private emit(
    debt: number,
    perSecond: number,
    dtMs: number,
    drop: () => void
  ): number {
    let due = debt + (perSecond * dtMs) / 1000;
    for (; due >= 1; due--) drop();
    return due;
  }

  private bloom(x: number, y: number, size: number, color: string): void {
    if (this.calm) return;
    this.particles.burst({
      kind: 'bloom',
      x,
      y,
      count: 1,
      colors: [color],
      speed: [0, 0],
      lifeMs: [220, 220],
      size: [size, size],
    });
  }

  private get textScale(): number {
    return clamp(this.unit, 0.75, 1.15);
  }

  /**
   * The next frame runs a task that waits 0 ms. At that time all events of
   * the hit are known, in any order.
   */
  private later(waitMs: number, run: () => void): void {
    this.tasks.push({ waitMs, run });
  }

  private runTasks(dtMs: number): void {
    if (this.tasks.length === 0) return;
    for (const task of this.tasks) task.waitMs -= dtMs;
    const due = this.tasks.filter(task => task.waitMs <= 0);
    this.tasks = this.tasks.filter(task => task.waitMs > 0);
    for (const task of due) task.run();
  }
}
