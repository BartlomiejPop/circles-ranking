import { FONTS } from '../../core/config';
import type { GameState } from '../../core/types';
import { setAlpha } from './canvas';
import { approach } from './math';
import { mixColors, TINTS } from './palette';

const BASE_ALPHA = 0.085;
const FLASH_ALPHA = 0.13;
/** Steps of the colour change, so that a frame seldom makes a new string. */
const COLOR_STEPS = 16;

/** The big faint number behind the playfield: the time limit now. */
export class LimitReadout {
  private width = 0;
  private height = 0;
  private font = '';
  private limit = -1;
  private text = '';
  private visibility = 0;
  private flashLevel = 0;
  private colorStep = -1;
  private color = '';

  resize(width: number, height: number): void {
    this.width = width;
    this.height = height;
    const size = Math.round(Math.min(width * 0.2, height * 0.32));
    this.font = `${size}px ${FONTS.display}`;
  }

  flash(): void {
    this.flashLevel = 1;
  }

  /** `freeze` is 0 to 1. */
  update(state: GameState, freeze: number, dt: number): void {
    const visible = state.phase === 'ready' || state.phase === 'playing';
    this.visibility = approach(this.visibility, visible ? 1 : 0, 6, dt);
    this.flashLevel = approach(this.flashLevel, 0, 3.2, dt);

    const limit = Math.round(state.limitMs);
    // Keep the old number while it fades out.
    if (visible && limit !== this.limit) {
      this.limit = limit;
      this.text = `${limit}ms`;
    }
    const step = Math.round(freeze * COLOR_STEPS);
    if (step !== this.colorStep) {
      this.colorStep = step;
      this.color = mixColors(TINTS.text, TINTS.freeze, step / COLOR_STEPS);
    }
  }

  draw(ctx: CanvasRenderingContext2D): void {
    if (this.visibility < 0.01 || this.text === '') return;
    const freezeLift = (this.colorStep / COLOR_STEPS) * 0.05;
    const scale = 1 + this.flashLevel * 0.05;
    ctx.save();
    setAlpha(
      ctx,
      this.visibility *
        (BASE_ALPHA + freezeLift + this.flashLevel * FLASH_ALPHA)
    );
    ctx.fillStyle = this.color;
    ctx.font = this.font;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.translate(this.width / 2, this.height / 2);
    ctx.scale(scale, scale);
    ctx.fillText(this.text, 0, 0, this.width * 0.94);
    ctx.restore();
  }
}
