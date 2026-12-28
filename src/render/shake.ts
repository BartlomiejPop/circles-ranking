const MAX_AMPLITUDE_PX = 24;
const DECAY_MS = 110;

/** Moves the world for a moment. A stronger hit replaces a weaker one. */
export class ScreenShake {
  enabled = true;
  x = 0;
  y = 0;
  private amplitude = 0;
  private timeMs = 0;

  add(amplitudePx: number): void {
    if (!this.enabled) return;
    this.amplitude = Math.min(
      Math.max(this.amplitude, amplitudePx),
      MAX_AMPLITUDE_PX
    );
  }

  update(dtMs: number): void {
    this.timeMs += dtMs;
    this.amplitude *= Math.exp(-dtMs / DECAY_MS);
    if (!this.enabled || this.amplitude < 0.1) {
      this.reset();
      return;
    }
    // Two waves for each axis, with periods that do not match, look random.
    const t = this.timeMs;
    this.x = this.amplitude * (Math.sin(t * 0.071) + Math.sin(t * 0.113)) * 0.6;
    this.y = this.amplitude * (Math.cos(t * 0.083) + Math.sin(t * 0.127)) * 0.6;
  }

  reset(): void {
    this.amplitude = 0;
    this.x = 0;
    this.y = 0;
  }
}
