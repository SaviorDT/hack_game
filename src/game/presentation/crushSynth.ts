import type { CrushStep } from './soundConstants.ts'

/**
 * Renders a naive square wave that is only re-sampled `holdHz` times a second and held in between.
 * Nothing is band-limited, so pitches above `holdHz / 2` fold back as aliases.
 */
export function renderCrushSamples(step: CrushStep, sampleRate: number): Float32Array<ArrayBuffer> {
  const length = Math.max(1, Math.floor(sampleRate * step.durationSec))
  const samples = new Float32Array(length)
  const endHz = step.endHz ?? step.startHz
  let held = 0
  let heldTick = -1
  for (let i = 0; i < length; i++) {
    const tick = Math.floor((i * step.holdHz) / sampleRate)
    if (tick !== heldTick) {
      heldTick = tick
      const time = tick / step.holdHz
      // Phase of a linear sweep from startHz to endHz.
      const cycles = step.startHz * time + ((endHz - step.startHz) * time * time) / (2 * step.durationSec)
      held = cycles % 1 < 0.5 ? 1 : -1
    }
    samples[i] = held
  }
  return samples
}
