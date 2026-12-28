/**
 * A small stand-in for the Web Audio API, for the tests. It makes no sound:
 * it counts nodes and keeps what the engine scheduled.
 */

type ParamEvent =
  | { kind: 'set' | 'linear' | 'exponential'; value: number; at: number }
  | { kind: 'target'; value: number; at: number; timeConstant: number };

export class FakeParam {
  readonly events: ParamEvent[] = [];

  constructor(public value: number) {}

  setValueAtTime(value: number, at: number): this {
    return this.add({ kind: 'set', value, at });
  }
  linearRampToValueAtTime(value: number, at: number): this {
    return this.add({ kind: 'linear', value, at });
  }
  exponentialRampToValueAtTime(value: number, at: number): this {
    // The real API throws for these values.
    if (value <= 0) throw new RangeError('An exponential ramp cannot reach 0.');
    return this.add({ kind: 'exponential', value, at });
  }
  setTargetAtTime(value: number, at: number, timeConstant: number): this {
    return this.add({ kind: 'target', value, at, timeConstant });
  }

  /** The value after all events, when enough time passed. */
  get finalValue(): number {
    return this.events.at(-1)?.value ?? this.value;
  }

  private add(event: ParamEvent): this {
    if (!Number.isFinite(event.value) || !Number.isFinite(event.at)) {
      throw new TypeError('An audio param needs finite numbers.');
    }
    this.events.push(event);
    return this;
  }
}

export class FakeNode {
  readonly outputs = new Set<FakeNode>();

  constructor(protected readonly ctx: FakeAudioContext) {
    ctx.nodes.add(this);
  }

  connect(target: FakeNode): FakeNode {
    this.outputs.add(target);
    return target;
  }
  disconnect(): void {
    this.outputs.clear();
    this.ctx.nodes.delete(this);
  }
}

export class FakeGain extends FakeNode {
  readonly gain = new FakeParam(1);
}

export class FakeFilter extends FakeNode {
  type: BiquadFilterType = 'lowpass';
  readonly frequency = new FakeParam(350);
  readonly Q = new FakeParam(1);
}

export class FakePanner extends FakeNode {
  readonly pan = new FakeParam(0);
}

export class FakeConvolver extends FakeNode {
  buffer: FakeBuffer | null = null;
}

export class FakeCompressor extends FakeNode {
  readonly threshold = new FakeParam(-24);
  readonly knee = new FakeParam(30);
  readonly ratio = new FakeParam(12);
  readonly attack = new FakeParam(0.003);
  readonly release = new FakeParam(0.25);
}

export class FakeSource extends FakeNode {
  onended: (() => void) | null = null;
  startAt = Infinity;
  stopAt = Infinity;

  start(at: number): void {
    if (at < this.ctx.currentTime)
      throw new Error('A note starts in the past.');
    this.startAt = at;
    this.ctx.sources.add(this);
    this.ctx.startedSources++;
  }
  stop(at: number): void {
    this.stopAt = at;
  }
}

export class FakeOscillator extends FakeSource {
  type: OscillatorType = 'sine';
  readonly frequency = new FakeParam(440);
  readonly detune = new FakeParam(0);
}

export class FakeBufferSource extends FakeSource {
  buffer: FakeBuffer | null = null;
  loop = false;
}

export class FakeBuffer {
  private readonly channels: Float32Array[];

  constructor(
    channelCount: number,
    readonly length: number,
    readonly sampleRate: number
  ) {
    this.channels = Array.from(
      { length: channelCount },
      () => new Float32Array(length)
    );
  }
  get duration(): number {
    return this.length / this.sampleRate;
  }
  getChannelData(channel: number): Float32Array {
    return this.channels[channel] ?? new Float32Array(0);
  }
}

export class FakeAudioContext {
  /** All contexts, in the order in which the engine made them. */
  static readonly instances: FakeAudioContext[] = [];

  /** Nodes that nobody disconnected yet. */
  readonly nodes = new Set<FakeNode>();
  /** Sources that started and did not end yet. */
  readonly sources = new Set<FakeSource>();
  startedSources = 0;
  readonly sampleRate = 8000;
  currentTime = 0;
  state: AudioContextState = 'suspended';
  readonly destination = new FakeNode(this);

  constructor() {
    FakeAudioContext.instances.push(this);
  }

  /** Moves the clock and ends the sources whose time is over. */
  advance(seconds: number): void {
    if (this.state !== 'running') return;
    this.currentTime += seconds;
    for (const source of this.sources) {
      if (source.stopAt > this.currentTime) continue;
      this.sources.delete(source);
      source.onended?.();
    }
  }

  createGain = () => new FakeGain(this);
  createBiquadFilter = () => new FakeFilter(this);
  createStereoPanner = () => new FakePanner(this);
  createConvolver = () => new FakeConvolver(this);
  createDynamicsCompressor = () => new FakeCompressor(this);
  createOscillator = () => new FakeOscillator(this);
  createBufferSource = () => new FakeBufferSource(this);
  createBuffer = (channels: number, length: number, sampleRate: number) =>
    new FakeBuffer(channels, length, sampleRate);

  resume = async (): Promise<void> => {
    this.state = 'running';
  };
  suspend = async (): Promise<void> => {
    this.state = 'suspended';
  };
  close = async (): Promise<void> => {
    this.state = 'closed';
  };
}
