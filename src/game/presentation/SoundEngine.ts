import { loadSoundEnabled } from '../application/gameSettings.ts'
import { renderCrushSamples } from './crushSynth.ts'
import {
  DEFAULT_SOUND_MUTED,
  REVERB_DECAY_POWER,
  REVERB_DURATION_SEC,
  SOUND_COOLDOWN_EXEMPT_IDS,
  SOUND_COOLDOWN_SEC,
  SOUND_ENV_FLOOR,
  SOUND_MASTER_VOLUME,
  SOUND_PITCH_JITTER_IDS,
  SOUND_PITCH_JITTER_RANGE,
  SOUND_RECIPES,
  type CrushStep,
  type NoiseStep,
  type SoundId,
  type ToneStep,
} from './soundConstants.ts'

export interface SoundPlayer {
  play(id: SoundId): void
}

type AudioContextConstructor = new () => AudioContext
export type AudioContextFactory = () => AudioContext | null

function createDefaultAudioContext(): AudioContext | null {
  if (typeof globalThis === 'undefined') return null
  const scope = globalThis as unknown as {
    AudioContext?: AudioContextConstructor
    webkitAudioContext?: AudioContextConstructor
  }
  const Ctor = scope.AudioContext ?? scope.webkitAudioContext
  if (!Ctor) return null
  try {
    return new Ctor()
  } catch {
    return null
  }
}

export class SoundEngine implements SoundPlayer {
  private context: AudioContext | null = null
  private noiseBuffer: AudioBuffer | null = null
  private reverb: ConvolverNode | null = null
  private readonly lastPlayedAt = new Map<SoundId, number>()
  private muted = DEFAULT_SOUND_MUTED
  private masterVolume = SOUND_MASTER_VOLUME
  private readonly createContext: AudioContextFactory

  constructor(createContext: AudioContextFactory = createDefaultAudioContext) {
    this.createContext = createContext
  }

  play(id: SoundId): void {
    if (this.muted || this.masterVolume <= 0) return
    const recipe = SOUND_RECIPES[id]
    if (!recipe) return
    const ctx = this.ensureContext()
    if (!ctx) return

    const now = ctx.currentTime
    if (!SOUND_COOLDOWN_EXEMPT_IDS.has(id)) {
      const last = this.lastPlayedAt.get(id)
      if (last !== undefined && now >= last && now - last < SOUND_COOLDOWN_SEC) {
        return
      }
      this.lastPlayedAt.set(id, now)
    }

    const pitchScale = SOUND_PITCH_JITTER_IDS.has(id)
      ? 1 + (Math.random() * 2 - 1) * SOUND_PITCH_JITTER_RANGE
      : 1

    const outputs = this.createOutputs(ctx, recipe.reverbSend)

    if (recipe.tones) {
      for (const step of recipe.tones) {
        this.scheduleTone(ctx, step, now, pitchScale, outputs)
      }
    }
    if (recipe.noises) {
      for (const step of recipe.noises) {
        this.scheduleNoise(ctx, step, now, outputs)
      }
    }
    if (recipe.crushes) {
      for (const step of recipe.crushes) {
        this.scheduleCrush(ctx, step, now, outputs)
      }
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted
  }

  isMuted(): boolean {
    return this.muted
  }

  setMasterVolume(volume: number): void {
    this.masterVolume = Math.max(0, Math.min(1, volume))
  }

  getMasterVolume(): number {
    return this.masterVolume
  }

  private ensureContext(): AudioContext | null {
    if (!this.context) {
      this.context = this.createContext()
    }
    if (!this.context) return null
    if (this.context.state === 'suspended') {
      void this.context.resume?.().catch(() => {})
    }
    return this.context
  }

  /** The dry destination, plus a send into the reverb for recipes that ask for one. */
  private createOutputs(ctx: AudioContext, reverbSend: number | undefined): readonly AudioNode[] {
    const reverb = reverbSend ? this.getReverb(ctx) : null
    if (!reverb) return [ctx.destination]
    const send = ctx.createGain()
    send.gain.value = reverbSend as number
    send.connect(reverb)
    return [ctx.destination, send]
  }

  private getReverb(ctx: AudioContext): ConvolverNode | null {
    if (this.reverb) return this.reverb
    if (typeof ctx.createConvolver !== 'function') return null
    const sampleRate = ctx.sampleRate || 44100
    const length = Math.max(1, Math.floor(sampleRate * REVERB_DURATION_SEC))
    const impulse = ctx.createBuffer(2, length, sampleRate)
    for (let channel = 0; channel < 2; channel++) {
      const data = impulse.getChannelData(channel)
      for (let i = 0; i < length; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** REVERB_DECAY_POWER
      }
    }
    const convolver = ctx.createConvolver()
    convolver.buffer = impulse
    convolver.connect(ctx.destination)
    this.reverb = convolver
    return convolver
  }

  private scheduleTone(ctx: AudioContext, step: ToneStep, baseTime: number, pitchScale: number, outputs: readonly AudioNode[]): void {
    const start = baseTime + step.offsetSec
    const end = start + step.durationSec
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()

    osc.type = step.wave
    const startHz = Math.max(20, step.startHz * pitchScale)
    osc.frequency.setValueAtTime(startHz, start)
    if (step.endHz !== undefined && step.endHz !== step.startHz) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, step.endHz * pitchScale), end)
    }

    const peak = Math.max(SOUND_ENV_FLOOR, step.gain * this.masterVolume)
    gain.gain.setValueAtTime(peak, start)
    gain.gain.exponentialRampToValueAtTime(SOUND_ENV_FLOOR, end)

    osc.connect(gain)
    for (const output of outputs) gain.connect(output)
    osc.start(start)
    osc.stop(end + 0.005)
  }

  private scheduleNoise(ctx: AudioContext, step: NoiseStep, baseTime: number, outputs: readonly AudioNode[]): void {
    const buffer = this.getNoiseBuffer(ctx)
    if (buffer) this.scheduleBuffer(ctx, buffer, step, baseTime, outputs)
  }

  private scheduleCrush(ctx: AudioContext, step: CrushStep, baseTime: number, outputs: readonly AudioNode[]): void {
    if (typeof ctx.createBuffer !== 'function') return
    const sampleRate = ctx.sampleRate || 44100
    const samples = renderCrushSamples(step, sampleRate)
    const buffer = ctx.createBuffer(1, samples.length, sampleRate)
    buffer.getChannelData(0).set(samples)
    this.scheduleBuffer(ctx, buffer, step, baseTime, outputs)
  }

  private scheduleBuffer(
    ctx: AudioContext,
    buffer: AudioBuffer,
    step: NoiseStep,
    baseTime: number,
    outputs: readonly AudioNode[],
  ): void {
    const start = baseTime + step.offsetSec
    const end = start + step.durationSec
    const source = ctx.createBufferSource()
    const gain = ctx.createGain()

    source.buffer = buffer
    const peak = Math.max(SOUND_ENV_FLOOR, step.gain * this.masterVolume)
    gain.gain.setValueAtTime(peak, start)
    gain.gain.exponentialRampToValueAtTime(SOUND_ENV_FLOOR, end)

    source.connect(gain)
    for (const output of outputs) gain.connect(output)
    source.start(start)
    source.stop(end + 0.005)
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer | null {
    if (this.noiseBuffer) return this.noiseBuffer
    if (typeof ctx.createBuffer !== 'function') return null
    const sampleRate = ctx.sampleRate || 44100
    const length = Math.max(1, Math.floor(sampleRate * 0.25))
    const buffer = ctx.createBuffer(1, length, sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1
    }
    this.noiseBuffer = buffer
    return buffer
  }
}

export const gameSoundEngine = new SoundEngine()
gameSoundEngine.setMuted(!loadSoundEnabled())
