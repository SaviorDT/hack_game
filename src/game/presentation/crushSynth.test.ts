import { describe, expect, it } from 'vitest'
import { renderCrushSamples } from './crushSynth.ts'

describe('renderCrushSamples', () => {
  const step = { startHz: 700, holdHz: 1000, offsetSec: 0, durationSec: 0.02, gain: 1 }

  it('holds each value until the next low-rate tick', () => {
    const samples = renderCrushSamples(step, 8000)
    expect(samples).toHaveLength(160)
    for (let i = 0; i < samples.length; i += 8) {
      expect(new Set(samples.slice(i, i + 8)).size).toBe(1)
    }
  })

  it('folds a pitch above half the hold rate back to a lower one', () => {
    // 700 Hz sampled at 1000 Hz aliases to 300 Hz: the same wave, inverted in phase.
    const high = renderCrushSamples(step, 8000)
    const low = renderCrushSamples({ ...step, startHz: 1700 }, 8000)
    expect(low).toEqual(high)
  })
})
