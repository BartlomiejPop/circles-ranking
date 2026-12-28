/**
 * The fixed part of the audio graph:
 *
 *   sfx bus ─────────────────────────┐
 *   music bus ─ low-pass ─ duck ─────┴─ master ─ limiter ─ speakers
 *
 * Each bus has a dry and a wet input. The wet one also goes to a reverb.
 */
import type { AudioSettings } from './types';
import type { VoiceOutput } from './voices';

/** The recipes leave headroom, and the limiter adds about 5 dB on top. */
const MASTER_LEVEL = 1;
/**
 * Balance of the music against the effects, at the same volume setting.
 * The music is dense, so its peaks stay under half of the peak of a hit sound.
 */
const MUSIC_TRIM = 0.9;
/** Time constants in seconds: a param is at its new value after about 4 of them. */
const VOLUME_FADE = 0.03;

interface Bus extends VoiceOutput {
  /** The volume of the bus, after the reverb. */
  readonly level: GainNode;
}

export interface AudioGraph {
  readonly sfx: VoiceOutput;
  readonly music: VoiceOutput;
  readonly musicFilter: BiquadFilterNode;
  readonly musicDuck: GainNode;
  /** One second of white noise for drums and sweeps. */
  readonly noise: AudioBuffer;
  applySettings(settings: AudioSettings): void;
}

/** Moves a param to a value without a click, from any value that it has now. */
export function glideTo(
  param: AudioParam,
  value: number,
  at: number,
  timeConstant: number
): void {
  param.setTargetAtTime(value, at, timeConstant);
}

/** Loudness is not linear: the square makes a volume slider feel even. */
const volumeToGain = (volume: number): number =>
  Math.min(Math.max(volume, 0), 1) ** 2;
const musicGain = (volume: number): number => volumeToGain(volume) * MUSIC_TRIM;

export function createGraph(
  ctx: AudioContext,
  settings: AudioSettings
): AudioGraph {
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -12;
  limiter.knee.value = 10;
  limiter.ratio.value = 6;
  limiter.attack.value = 0.003;
  limiter.release.value = 0.2;
  limiter.connect(ctx.destination);

  const master = ctx.createGain();
  master.gain.value = settings.muted ? 0 : MASTER_LEVEL;
  master.connect(limiter);

  const musicDuck = ctx.createGain();
  musicDuck.connect(master);
  const musicFilter = ctx.createBiquadFilter();
  musicFilter.type = 'lowpass';
  musicFilter.frequency.value = 800;
  musicFilter.Q.value = 0.5;
  musicFilter.connect(musicDuck);

  const room = createRoom(ctx);
  const sfx = createBus(ctx, room, 0.22, master);
  sfx.level.gain.value = volumeToGain(settings.sfxVolume);
  const music = createBus(ctx, room, 0.4, musicFilter);
  music.level.gain.value = musicGain(settings.musicVolume);

  return {
    sfx,
    music,
    musicFilter,
    musicDuck,
    noise: createNoise(ctx, 1),
    applySettings({ sfxVolume, musicVolume, muted }) {
      const now = ctx.currentTime;
      const masterLevel = muted ? 0 : MASTER_LEVEL;
      glideTo(master.gain, masterLevel, now, VOLUME_FADE);
      glideTo(sfx.level.gain, volumeToGain(sfxVolume), now, VOLUME_FADE);
      glideTo(music.level.gain, musicGain(musicVolume), now, VOLUME_FADE);
    },
  };
}

function createBus(
  ctx: AudioContext,
  room: AudioBuffer,
  roomLevel: number,
  destination: AudioNode
): Bus {
  const level = ctx.createGain();
  level.connect(destination);
  const dry = ctx.createGain();
  dry.connect(level);

  const wet = ctx.createGain();
  wet.connect(level);
  const reverb = ctx.createConvolver();
  reverb.buffer = room;
  const reverbLevel = ctx.createGain();
  reverbLevel.gain.value = roomLevel;
  wet.connect(reverb).connect(reverbLevel).connect(level);

  return { dry, wet, level };
}

function createNoise(ctx: AudioContext, seconds: number): AudioBuffer {
  const length = Math.ceil(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

/** The echo of a soft, medium room: stereo noise that dies away. */
function createRoom(ctx: AudioContext): AudioBuffer {
  const length = Math.ceil(ctx.sampleRate * 1.4);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const data = buffer.getChannelData(channel);
    let smooth = 0;
    for (let i = 0; i < length; i++) {
      // The running average takes the hiss out of the echo.
      smooth += (Math.random() * 2 - 1 - smooth) * 0.35;
      data[i] = smooth * (1 - i / length) ** 3;
    }
  }
  return buffer;
}
