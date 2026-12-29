/**
 * An animal gets a new pose about 30 times in a second. It is the slowest thing
 * in a scene: up to 20 shapes on a canvas of its own. The eye does not see the
 * difference, because the animal itself moves over the screen in each frame.
 */
const POSE_SECONDS = 1 / 30;
/** Half a frame at 60 fps, so that a frame that comes a bit early counts. */
const EARLY_SECONDS = 1 / 120;

let now = 0;
let timers = 0;

/** Call it once in each frame, with real seconds. */
export function advancePoses(seconds: number): void {
  now += seconds;
}

export class PoseTimer {
  private last = -Infinity;
  /** Half of the animals start later, so that they take turns. */
  private wait = timers++ % 2 ? POSE_SECONDS / 2 : POSE_SECONDS;

  /** True when it is time for a new pose. */
  isDue(): boolean {
    if (now - this.last < this.wait - EARLY_SECONDS) return false;
    if (this.last > -Infinity) this.wait = POSE_SECONDS;
    this.last = now;
    return true;
  }

  /** The canvas is empty now. */
  reset(): void {
    this.last = -Infinity;
  }
}
