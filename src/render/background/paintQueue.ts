import type { Sprite } from './canvas';

interface Job {
  picture: Sprite;
  paint: () => void;
}

let waiting: Job[] | null = null;

/** Paints a picture at once, or later when a `Preparation` collects the work. */
export function paintSoon(picture: Sprite, paint: () => void): void {
  if (waiting) waiting.push({ picture, paint });
  else paint();
}

/**
 * Makes something with many pictures, and paints one picture in each frame.
 * All of them in one frame would stop the game for a moment on a phone.
 */
export class Preparation<T> {
  private readonly result: T;
  private readonly jobs: Job[] = [];

  constructor(make: () => T) {
    waiting = this.jobs;
    try {
      this.result = make();
    } finally {
      waiting = null;
    }
  }

  /** Paints the next picture. In order, because one can use an earlier one. */
  step(screen: CanvasRenderingContext2D): void {
    const job = this.jobs.shift();
    if (!job) return;
    job.paint();
    // A browser does the real work only when it needs the picture for the
    // screen. This is too faint to see.
    screen.save();
    screen.globalAlpha = 0.004;
    screen.drawImage(job.picture, 0, 0, 2, 2);
    screen.restore();
  }

  /** Paints the rest at once. */
  finish(): T {
    for (const job of this.jobs.splice(0)) job.paint();
    return this.result;
  }
}
