import { describe, expect, it } from 'vitest';
import { advancePoses, PoseTimer } from './poseTimer';

/** How often an animal gets a new pose in one second at this frame rate. */
function posesAt(fps: number): number {
  const timer = new PoseTimer();
  let poses = 0;
  for (let i = 0; i < fps; i++) {
    advancePoses(1 / fps);
    if (timer.isDue()) poses++;
  }
  return poses;
}

describe('PoseTimer', () => {
  it('gives about 30 poses in a second on each screen', () => {
    for (const fps of [60, 90, 120, 144]) {
      expect(posesAt(fps), `${fps} fps`).toBeGreaterThanOrEqual(29);
      expect(posesAt(fps), `${fps} fps`).toBeLessThanOrEqual(41);
    }
  });

  it('gives a pose in each frame when the game is slow', () => {
    expect(posesAt(30)).toBe(30);
    expect(posesAt(20)).toBe(20);
  });

  it('lets two animals take turns', () => {
    const timers = [new PoseTimer(), new PoseTimer()];
    const frames = Array.from({ length: 20 }, () => {
      advancePoses(1 / 60);
      return timers.filter(timer => timer.isDue()).length;
    });
    expect(frames.slice(2).every(count => count === 1)).toBe(true);
  });

  it('gives a pose at once for a new or an empty canvas', () => {
    const timer = new PoseTimer();
    expect(timer.isDue()).toBe(true);
    expect(timer.isDue()).toBe(false);
    timer.reset();
    expect(timer.isDue()).toBe(true);
  });
});
