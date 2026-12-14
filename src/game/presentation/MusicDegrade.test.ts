import { describe, expect, it, vi } from 'vitest'
import {
  ACC_SOURCE_MUSIC_SAMPLE_HZ,
  ACC_TARGET_MUSIC_SAMPLE_HZ,
  COMMAND_MUSIC_SAMPLE_HZ,
  SampleRateCrusher,
  musicDegradeHz,
} from './MusicDegrade.ts'

describe('musicDegradeHz', () => {
  it('keeps the music clean outside command mode', () => {
    expect(musicDegradeHz('off')).toBeUndefined()
  })

  it('crushes on entering command mode, further once A is named, and further again once B is named', () => {
    expect(musicDegradeHz('command')).toBe(COMMAND_MUSIC_SAMPLE_HZ)
    expect(musicDegradeHz('source')).toBe(ACC_SOURCE_MUSIC_SAMPLE_HZ)
    expect(musicDegradeHz('target')).toBe(ACC_TARGET_MUSIC_SAMPLE_HZ)
  })

  it('lowers the rate at every step', () => {
    expect(ACC_SOURCE_MUSIC_SAMPLE_HZ).toBeLessThan(COMMAND_MUSIC_SAMPLE_HZ)
    expect(ACC_TARGET_MUSIC_SAMPLE_HZ).toBeLessThan(ACC_SOURCE_MUSIC_SAMPLE_HZ)
    expect(ACC_TARGET_MUSIC_SAMPLE_HZ).toBeGreaterThan(0)
  })
})

describe('SampleRateCrusher', () => {
  it('passes its input straight to the destination while no AudioWorklet is available', () => {
    const input = { connect: vi.fn(), disconnect: vi.fn() }
    const context = { createGain: vi.fn(() => input), sampleRate: 48000, currentTime: 0 }
    const destination = {}
    const crusher = new SampleRateCrusher(context as never, destination as never)
    expect(crusher.input).toBe(input)
    expect(input.connect).toHaveBeenCalledWith(destination)
    expect(() => crusher.setSampleRate(COMMAND_MUSIC_SAMPLE_HZ)).not.toThrow()
    crusher.destroy()
    expect(input.disconnect).toHaveBeenCalled()
  })
})
