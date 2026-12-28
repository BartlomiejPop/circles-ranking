/** Plays single notes, and limits how many sound at one time. */

export interface VoiceOutput {
  /** Input without room sound. */
  readonly dry: AudioNode;
  /** Input with room sound (reverb). */
  readonly wet: AudioNode;
}

/** A full pool drops the decoration first, so that a hit is always heard. */
export type VoicePriority = 'extra' | 'normal' | 'key';

const POOL_SHARE: Record<VoicePriority, number> = {
  extra: 0.6,
  normal: 0.85,
  key: 1,
};

export interface VoiceSpec {
  wave: 'sine' | 'triangle' | 'square' | 'sawtooth' | 'noise';
  /** In Hz. Not used for noise. */
  freq?: number;
  /** The pitch slides to this frequency. */
  toFreq?: number;
  /** Time of the slide. The default is the full length of the note. */
  glide?: number;
  detune?: number;
  peak: number;
  attack?: number;
  hold?: number;
  release: number;
  filter?: { type: BiquadFilterType; from: number; to?: number; q?: number };
  /** -1 (left) to 1 (right). */
  pan?: number;
  wet?: boolean;
  priority?: VoicePriority;
}

const DEFAULT_ATTACK = 0.004;
/** An exponential ramp cannot reach 0. This is below what a person can hear. */
const NEAR_SILENCE = 0.0001;
const TAIL = 0.01;
/** Short, but long enough to stop a loud note without a click. */
const STOP_FADE = 0.08;

/** The way out for all voices since the last `stopAll`. */
interface Gate {
  readonly dry: GainNode;
  readonly wet: GainNode;
  /** Each live source, with its start time. */
  readonly sources: Map<AudioScheduledSourceNode, number>;
}

export class VoicePool {
  private live = 0;
  private gate: Gate;

  constructor(
    private readonly ctx: BaseAudioContext,
    private readonly noise: AudioBuffer,
    private readonly output: VoiceOutput,
    private readonly cap: number
  ) {
    this.gate = this.createGate();
  }

  /** Fades out all notes, also the ones that did not start yet. */
  stopAll(at: number): void {
    const old = this.gate;
    if (old.sources.size === 0) return;
    this.gate = this.createGate();

    const end = at + STOP_FADE;
    for (const { gain } of [old.dry, old.wet]) {
      gain.setValueAtTime(1, at);
      gain.linearRampToValueAtTime(0, end);
    }
    for (const [source, startAt] of old.sources) {
      // Not before its start: the end event must still come for the clean-up.
      source.stop(Math.max(end, startAt) + TAIL);
    }
  }

  /** Starts a note at the time `at`, or drops it when the pool is full. */
  play(at: number, spec: VoiceSpec): void {
    if (this.live >= this.cap * POOL_SHARE[spec.priority ?? 'normal']) return;

    const attackEnd = at + (spec.attack ?? DEFAULT_ATTACK);
    const releaseStart = attackEnd + (spec.hold ?? 0);
    const end = releaseStart + spec.release;

    const source = this.createSource(at, end, spec);
    const nodes: AudioNode[] = [source];

    if (spec.filter) {
      const { type, from, to, q } = spec.filter;
      const filter = this.ctx.createBiquadFilter();
      filter.type = type;
      filter.Q.value = q ?? 0.7;
      filter.frequency.setValueAtTime(from, at);
      if (to) filter.frequency.exponentialRampToValueAtTime(to, end);
      nodes.push(filter);
    }

    const envelope = this.ctx.createGain();
    const gain = envelope.gain;
    gain.value = 0;
    gain.setValueAtTime(0, at);
    gain.linearRampToValueAtTime(spec.peak, attackEnd);
    gain.setValueAtTime(spec.peak, releaseStart);
    gain.exponentialRampToValueAtTime(NEAR_SILENCE, end);
    gain.linearRampToValueAtTime(0, end + TAIL);
    nodes.push(envelope);

    if (spec.pan) {
      const panner = this.ctx.createStereoPanner();
      panner.pan.value = spec.pan;
      nodes.push(panner);
    }

    nodes.reduce((from, to) => from.connect(to));
    const { gate } = this;
    nodes.at(-1)?.connect(spec.wet ? gate.wet : gate.dry);

    this.live++;
    gate.sources.set(source, at);
    source.onended = () => {
      this.live--;
      for (const node of nodes) node.disconnect();
      gate.sources.delete(source);
      if (gate !== this.gate && gate.sources.size === 0) {
        gate.dry.disconnect();
        gate.wet.disconnect();
      }
    };
    source.stop(end + TAIL * 2);
  }

  private createGate(): Gate {
    const dry = this.ctx.createGain();
    dry.connect(this.output.dry);
    const wet = this.ctx.createGain();
    wet.connect(this.output.wet);
    return { dry, wet, sources: new Map() };
  }

  private createSource(
    at: number,
    end: number,
    spec: VoiceSpec
  ): AudioScheduledSourceNode {
    if (spec.wave === 'noise') {
      const source = this.ctx.createBufferSource();
      source.buffer = this.noise;
      source.loop = true;
      // A random offset, so that repeated hits do not sound the same.
      source.start(at, Math.random() * this.noise.duration);
      return source;
    }
    const source = this.ctx.createOscillator();
    source.type = spec.wave;
    source.frequency.setValueAtTime(spec.freq ?? 440, at);
    if (spec.toFreq) {
      const slideEnd = spec.glide ? at + spec.glide : end;
      source.frequency.exponentialRampToValueAtTime(spec.toFreq, slideEnd);
    }
    if (spec.detune) source.detune.value = spec.detune;
    source.start(at);
    return source;
  }
}
