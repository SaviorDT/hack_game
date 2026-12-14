import type { AccFeedbackStage } from '../commands/accPreview.ts'

/** Music sample rate (Hz) once command mode opens. Tunable. */
export const COMMAND_MUSIC_SAMPLE_HZ = 8192
/** Music sample rate (Hz) once a drafted `acc` names its source (A). Tunable. */
export const ACC_SOURCE_MUSIC_SAMPLE_HZ = 7168
/** Music sample rate (Hz) once a drafted `acc` names its target (B). Tunable. */
export const ACC_TARGET_MUSIC_SAMPLE_HZ = 6144

const STAGE_SAMPLE_HZ: Record<AccFeedbackStage, number | undefined> = {
  off: undefined,
  command: COMMAND_MUSIC_SAMPLE_HZ,
  source: ACC_SOURCE_MUSIC_SAMPLE_HZ,
  target: ACC_TARGET_MUSIC_SAMPLE_HZ,
}

/**
 * The sample rate the music is degraded to, or `undefined` for the clean track: command mode crushes it, and each
 * finished `acc` argument crushes it further.
 */
export function musicDegradeHz(stage: AccFeedbackStage): number | undefined {
  return STAGE_SAMPLE_HZ[stage]
}

const PROCESSOR_NAME = 'music-sample-hold'

// Sample-and-hold: a new input sample is taken only `holdHz` times a second and held in between, with no
// anti-alias filter, so the music both loses its top end and aliases. `holdHz` at or above the context rate passes through.
const PROCESSOR_SOURCE = `
class MusicSampleHold extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [{ name: 'holdHz', defaultValue: 1e9, minValue: 1, automationRate: 'k-rate' }]
  }
  constructor() { super(); this.phase = 1; this.held = [] }
  process(inputs, outputs, parameters) {
    const input = inputs[0]
    const output = outputs[0]
    const step = Math.min(1, parameters.holdHz[0] / sampleRate)
    const length = output[0] ? output[0].length : 0
    let phase = this.phase
    for (let c = 0; c < output.length; c++) {
      const src = input[c] || input[0]
      const dst = output[c]
      let held = this.held[c] || 0
      phase = this.phase
      for (let i = 0; i < length; i++) {
        phase += step
        if (phase >= 1) { phase -= 1; held = src ? src[i] : 0 }
        dst[i] = held
      }
      this.held[c] = held
    }
    this.phase = phase
    return true
  }
}
registerProcessor('${PROCESSOR_NAME}', MusicSampleHold)
`

/**
 * A Web Audio stage that lowers the sample rate of whatever is routed through `input`. Until its worklet loads (or
 * where AudioWorklet is missing) the input passes straight through, clean.
 */
export class SampleRateCrusher {
  readonly input: GainNode
  private worklet: AudioWorkletNode | undefined
  private holdHz: number | undefined
  private destroyed = false
  private readonly context: BaseAudioContext
  private readonly destination: AudioNode

  constructor(context: BaseAudioContext, destination: AudioNode) {
    this.context = context
    this.destination = destination
    this.input = context.createGain()
    this.input.connect(destination)
    void this.loadWorklet()
  }

  /** Degrades to `hz`, or passes the music through clean when `undefined`. */
  setSampleRate(hz: number | undefined): void {
    if (hz === this.holdHz) return
    this.holdHz = hz
    this.applyHoldHz()
  }

  destroy(): void {
    this.destroyed = true
    this.input.disconnect()
    this.worklet?.disconnect()
    this.worklet = undefined
  }

  private async loadWorklet(): Promise<void> {
    const audioWorklet = this.context.audioWorklet
    if (!audioWorklet || typeof AudioWorkletNode === 'undefined') return
    try {
      const url = URL.createObjectURL(new Blob([PROCESSOR_SOURCE], { type: 'application/javascript' }))
      await audioWorklet.addModule(url)
      URL.revokeObjectURL(url)
      if (this.destroyed) return
      const worklet = new AudioWorkletNode(this.context, PROCESSOR_NAME, { outputChannelCount: [2] })
      this.input.disconnect()
      this.input.connect(worklet).connect(this.destination)
      this.worklet = worklet
      this.applyHoldHz()
    } catch {
      // No worklet: the music keeps playing clean.
    }
  }

  private applyHoldHz(): void {
    const hz = this.holdHz ?? this.context.sampleRate
    this.worklet?.parameters.get('holdHz')?.setValueAtTime(hz, this.context.currentTime)
  }
}
