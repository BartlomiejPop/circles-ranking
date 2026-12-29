import { getStage, LAST_STAGE_INDEX } from '../core/stages';
import type { GameEvent, GameState, HitGrade, Insets } from '../core/types';
import {
  createLightBar,
  createVignette,
  mergeLayers,
  setAlpha,
  type Sprite,
} from './background/canvas';
import { approach, clamp, clamp01, smoothstep } from './background/math';
import { MeterFrame } from './background/meterFrame';
import { Preparation } from './background/paintQueue';
import { mixColors, TINTS } from './background/palette';
import { advancePoses } from './background/poseTimer';
import { Ripples } from './background/ripples';
import { RunNumbers } from './background/runNumbers';
import { createScene } from './background/scenes';
import type { Scene, SceneFrame } from './background/types';
import { WarmUp } from './background/warmUp';
import type { BackgroundLayer, CreateBackground, RenderOptions } from './types';

const FADE_SECONDS = 1.2;
/** The pace of a fade when the game is already in a later stage. */
const HURRIED_FADE = 3;
const SWEEP_SECONDS = 0.9;
/** From this part of a stage, the scene of the next one is painted. */
const PREPARE_FROM = 0.3;
/** After a hidden tab, one frame must not jump ahead. */
const MAX_STEP_MS = 100;

const HIT_STRENGTH: Record<HitGrade, number> = {
  perfect: 1,
  great: 0.6,
  good: 0.35,
};
const BONUS_STRENGTH = 0.85;
/** From here a tint has its full strength. */
const SETTLED = 0.99;

function finite(value: number, fallback = 0): number {
  return Number.isFinite(value) ? value : fallback;
}

class Background implements BackgroundLayer {
  private width = 0;
  private height = 0;

  private readonly scenes = new Map<number, Scene>();
  private nearsNext = false;
  private upcoming: { stage: number; scene: Preparation<Scene> } | null = null;
  private fromStage = 0;
  private toStage = 0;
  /** 0 to 1. At 1 only the scene of `toStage` shows. */
  private fade = 1;

  /** Smooth levels, 0 to 1, that follow the state of the game. */
  private fever = 0;
  private freeze = 0;
  private gameOver = 0;
  private brightness = 0.8;
  private pulse = 0;
  private sweepAge = SWEEP_SECONDS;

  private readonly frame: SceneFrame = {
    width: 1,
    height: 1,
    minSide: 1,
    time: 0,
    dt: 0,
    speed: 0.6,
    energy: 0,
    crowd: 0,
    alpha: 1,
    reducedMotion: false,
  };

  private readonly ripples = new Ripples();
  private readonly warmUp = new WarmUp();
  private onMenu = true;
  private readonly numbers = new RunNumbers();
  private readonly meter = new MeterFrame();
  private insets: Insets = { top: 0, right: 0, bottom: 0, left: 0 };
  private readonly shade = createVignette(TINTS.shade);
  private readonly freezeEdge = createVignette(TINTS.freeze);
  private readonly lightBar = createLightBar('#ffffff');
  private readonly moods = new Map<number, Sprite>();

  constructor(options: RenderOptions) {
    this.frame.reducedMotion = options.reducedMotion;
  }

  setOptions(options: RenderOptions): void {
    this.frame.reducedMotion = options.reducedMotion;
  }

  resize(width: number, height: number): void {
    this.width = Math.max(finite(width), 0);
    this.height = Math.max(finite(height), 0);
    if (!this.hasSize()) return;
    this.frame.width = this.width;
    this.frame.height = this.height;
    this.frame.minSide = Math.min(this.width, this.height);
    this.placeDisplay();
    this.upcoming = null;
    for (const scene of this.scenes.values()) {
      scene.resize(this.width, this.height);
    }
  }

  setInsets(insets: Insets): void {
    this.insets = insets;
    this.placeDisplay();
  }

  handleEvent(event: GameEvent): void {
    switch (event.type) {
      case 'circleHit': {
        if (this.frame.reducedMotion) return;
        const strength = event.grade
          ? HIT_STRENGTH[event.grade]
          : BONUS_STRENGTH;
        this.pulse = Math.max(this.pulse, strength);
        this.ripples.add(event.x, event.y, strength);
        return;
      }
      case 'timeBonus':
        if (!this.frame.reducedMotion) this.numbers.flash();
        return;
      case 'multiplierChanged':
        if (!this.frame.reducedMotion && event.to > event.from) {
          this.numbers.bump();
        }
        return;
      case 'feverStarted':
        if (!this.frame.reducedMotion) this.numbers.bump();
        return;
      case 'shieldBroken':
        if (!this.frame.reducedMotion) this.numbers.breakShield();
        return;
      case 'stageUp':
        if (!this.frame.reducedMotion) this.sweepAge = 0;
        return;
      case 'runStarted':
        this.pulse = 0;
        this.sweepAge = SWEEP_SECONDS;
        this.ripples.clear();
        this.numbers.reset();
        return;
    }
  }

  update(state: GameState, dtMs: number): void {
    const dt = clamp(finite(dtMs), 0, MAX_STEP_MS) / 1000;
    this.onMenu = state.phase === 'idle';
    // The menu always shows the first stage, also after a run that got far.
    const stage =
      state.phase === 'idle' ? 0 : getStage(finite(state.stageIndex)).index;
    this.updateFade(stage, dt);
    this.updateMood(state, dt);
    this.updateCrowd(state, dt);
    this.numbers.update(state, dt);
    this.meter.update(state, dt);
    this.ripples.update(dt);
    advancePoses(dt);
    if (!this.hasSize()) return;
    if (this.fade < 1) this.sceneOf(this.fromStage).update(this.frame);
    this.sceneOf(this.toStage).update(this.frame);
    this.nearsNext =
      state.phase === 'playing' && state.stageProgress >= PREPARE_FROM;
  }

  draw(ctx: CanvasRenderingContext2D): void {
    if (!this.hasSize()) return;
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    this.drawBase(ctx);
    const mix = smoothstep(this.fade);
    if (this.fade < 1) this.drawScene(ctx, this.fromStage, 1 - mix);
    this.drawScene(ctx, this.toStage, mix);
    this.drawMood(ctx);
    this.ripples.draw(ctx, getStage(this.toStage).palette.accent);
    this.drawSweep(ctx);
    this.drawGameOver(ctx);
    this.numbers.draw(ctx);
    this.meter.draw(ctx);
    if (this.onMenu) this.warmUp.draw(ctx);
    this.prepareNext(ctx);
    ctx.restore();
  }

  private placeDisplay(): void {
    this.numbers.resize(this.width, this.height, this.insets);
    this.meter.resize(this.width, this.height, this.insets);
  }

  private hasSize(): boolean {
    return this.width > 0 && this.height > 0;
  }

  private sceneOf(stage: number): Scene {
    let scene = this.scenes.get(stage);
    if (!scene) {
      const { upcoming } = this;
      scene =
        upcoming?.stage === stage
          ? upcoming.scene.finish()
          : this.makeScene(stage);
      this.upcoming = null;
      this.scenes.set(stage, scene);
    }
    return scene;
  }

  private makeScene(stage: number): Scene {
    const scene = createScene(stage);
    scene.resize(this.width, this.height);
    return scene;
  }

  /** Paints the next scene in small steps, before the player gets there. */
  private prepareNext(ctx: CanvasRenderingContext2D): void {
    const stage = this.toStage + 1;
    if (!this.nearsNext || this.fade < 1 || stage > LAST_STAGE_INDEX) return;
    if (this.upcoming?.stage === stage) {
      this.upcoming.scene.step(ctx);
    } else {
      const scene = new Preparation(() => this.makeScene(stage));
      this.upcoming = { stage, scene };
    }
  }

  private updateFade(stage: number, dt: number): void {
    if (this.fade < 1) {
      // Finish the fade first, so that at most two scenes are drawn.
      const pace = stage === this.toStage ? 1 : HURRIED_FADE;
      this.fade = Math.min(this.fade + (dt * pace) / FADE_SECONDS, 1);
      // The pictures of a scene need much memory, and a phone has little.
      if (this.fade >= 1) this.scenes.delete(this.fromStage);
    }
    if (this.fade >= 1 && stage !== this.toStage) {
      this.fromStage = this.toStage;
      this.toStage = stage;
      this.fade = 0;
    }
  }

  private updateMood(state: GameState, dt: number): void {
    const { frame } = this;
    const { phase } = state;
    const inRun = phase === 'playing' || phase === 'ready';
    const feverOn = inRun && state.fever.active;
    const freezeOn = inRun && state.freezeMs > 0;
    const boost = clamp01((finite(state.multiplier, 1) - 1) / 4);

    this.fever = approach(this.fever, feverOn ? 1 : 0, 5, dt);
    this.freeze = approach(this.freeze, freezeOn ? 1 : 0, 9, dt);
    this.gameOver =
      phase === 'over'
        ? approach(this.gameOver, 1, 1.1, dt)
        : approach(this.gameOver, 0, 6, dt);
    this.pulse = approach(this.pulse, 0, 6, dt);
    this.sweepAge = Math.min(this.sweepAge + dt, SWEEP_SECONDS);

    let speed = 0.6;
    let energy = 0;
    if (inRun) {
      speed = (0.9 + boost) * (feverOn ? 1.5 : 1);
      energy = boost * 0.75 + (feverOn ? 0.25 : 0);
    } else if (phase === 'paused') {
      speed = 0.1;
    } else if (phase === 'over') {
      speed = 0.2;
    }
    if (frame.reducedMotion) speed = Math.min(speed, 0.2);
    if (freezeOn) speed = 0.04;

    frame.speed = approach(frame.speed, speed, freezeOn ? 9 : 3, dt);
    frame.energy = approach(frame.energy, energy, 3, dt);
    const brightness = (inRun ? 0.82 : 0.75) + 0.33 * energy;
    this.brightness = approach(this.brightness, brightness, 3, dt);
    frame.dt = dt * frame.speed;
    frame.time += frame.dt;
  }

  /** Grows in steps inside a stage, so that something new comes before the next one. */
  private updateCrowd(state: GameState, dt: number): void {
    const { frame } = this;
    const steps = Math.floor(clamp01(finite(state.stageProgress)) * 4);
    const crowd = state.phase === 'idle' ? 1 : Math.min(steps / 3, 1);
    frame.crowd = approach(frame.crowd, crowd, 1.5, dt);
  }

  private drawBase(ctx: CanvasRenderingContext2D): void {
    const from = getStage(this.fromStage).palette;
    const to = getStage(this.toStage).palette;
    const mix = smoothstep(this.fade);
    const gradient = ctx.createLinearGradient(0, 0, 0, this.height);
    gradient.addColorStop(0, mixColors(from.bgTop, to.bgTop, mix));
    gradient.addColorStop(1, mixColors(from.bgBottom, to.bgBottom, mix));
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, this.width, this.height);
  }

  private drawScene(
    ctx: CanvasRenderingContext2D,
    stage: number,
    visibility: number
  ): void {
    this.frame.alpha = visibility * (this.brightness + 0.12 * this.pulse);
    ctx.save();
    this.sceneOf(stage).draw(ctx, this.frame);
    ctx.restore();
  }

  /** Darker edges in every stage, and the tints of the fever and the freeze. */
  private drawMood(ctx: CanvasRenderingContext2D): void {
    const { width, height, fever, freeze } = this;
    const warm = fever > SETTLED;
    const cold = freeze > SETTLED;
    setAlpha(ctx, 1);
    ctx.drawImage(this.moodPicture(warm, cold), 0, 0, width, height);
    // While a tint comes or goes, it is a layer of its own.
    if (fever > 0.01 && !warm) this.paintFever(ctx, width, height, fever);
    if (freeze > 0.01 && !cold) this.paintFreeze(ctx, width, height, freeze);
  }

  private moodPicture(warm: boolean, cold: boolean): Sprite {
    const key = (warm ? 1 : 0) + (cold ? 2 : 0);
    let picture = this.moods.get(key);
    if (!picture) {
      picture = mergeLayers((ctx, size) => {
        setAlpha(ctx, 0.4);
        ctx.drawImage(this.shade, 0, 0, size, size);
        if (warm) this.paintFever(ctx, size, size, 1);
        if (cold) this.paintFreeze(ctx, size, size, 1);
      });
      this.moods.set(key, picture);
    }
    return picture;
  }

  /** Only a mild warm shift: the renderer draws the gold edges. */
  private paintFever(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    level: number
  ): void {
    ctx.fillStyle = TINTS.fever;
    setAlpha(ctx, 0.1 * level);
    ctx.fillRect(0, 0, width, height);
  }

  private paintFreeze(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    level: number
  ): void {
    ctx.fillStyle = TINTS.freeze;
    setAlpha(ctx, 0.08 * level);
    ctx.fillRect(0, 0, width, height);
    setAlpha(ctx, 0.3 * level);
    ctx.drawImage(this.freezeEdge, 0, 0, width, height);
  }

  /** One slanted bar of light that crosses the canvas after a new stage. */
  private drawSweep(ctx: CanvasRenderingContext2D): void {
    if (this.sweepAge >= SWEEP_SECONDS) return;
    const { width, height } = this;
    const progress = this.sweepAge / SWEEP_SECONDS;
    const slant = 0.35;
    const barWidth = width * 0.45;
    const start = -barWidth - slant * height;
    const x = start + (width - start) * smoothstep(progress);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    setAlpha(ctx, 0.2 * Math.sin(Math.PI * progress));
    ctx.transform(1, 0, -slant, 1, slant * height, 0);
    ctx.drawImage(this.lightBar, x, 0, barWidth, height);
    ctx.restore();
  }

  private drawGameOver(ctx: CanvasRenderingContext2D): void {
    if (this.gameOver < 0.01) return;
    ctx.save();
    // Any grey takes the colour away in this blend mode.
    ctx.globalCompositeOperation = 'saturation';
    ctx.fillStyle = '#808080';
    setAlpha(ctx, 0.85 * this.gameOver);
    ctx.fillRect(0, 0, this.width, this.height);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = TINTS.shade;
    setAlpha(ctx, 0.45 * this.gameOver);
    ctx.fillRect(0, 0, this.width, this.height);
    ctx.restore();
  }
}

export const createBackground: CreateBackground = options =>
  new Background(options);
