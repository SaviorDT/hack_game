import { describe, expect, it, vi } from 'vitest'
import { SoundEngine } from './SoundEngine.ts'
import {
  SOUND_COOLDOWN_SEC,
  SOUND_MASTER_VOLUME,
  SOUND_RECIPES,
  type SoundId,
} from './soundConstants.ts'

function createFakeAudioContext(state: AudioContextState = 'running') {
  const oscillators: Array<{
    type: OscillatorType
    frequency: { setValueAtTime: ReturnType<typeof vi.fn>; exponentialRampToValueAtTime: ReturnType<typeof vi.fn> }
    connect: ReturnType<typeof vi.fn>
    start: ReturnType<typeof vi.fn>
    stop: ReturnType<typeof vi.fn>
  }> = []
  const bufferSources: Array<{
    buffer: AudioBuffer | null
    connect: ReturnType<typeof vi.fn>
    start: ReturnType<typeof vi.fn>
    stop: ReturnType<typeof vi.fn>
  }> = []
  const resume = vi.fn().mockResolvedValue(undefined)

  const ctx = {
    state,
    currentTime: 10,
    sampleRate: 44100,
    destination: {},
    resume,
    createOscillator: vi.fn(() => {
      const osc = {
        type: 'sine' as OscillatorType,
        frequency: {
          setValueAtTime: vi.fn(),
          exponentialRampToValueAtTime: vi.fn(),
        },
        connect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
      }
      oscillators.push(osc)
      return osc
    }),
    createGain: vi.fn(() => ({
      gain: {
        setValueAtTime: vi.fn(),
        exponentialRampToValueAtTime: vi.fn(),
      },
      connect: vi.fn(),
    })),
    createBuffer: vi.fn((_channels: number, length: number) => ({
      getChannelData: () => new Float32Array(length),
    })),
    createConvolver: vi.fn(() => ({ buffer: null, connect: vi.fn() })),
    createBufferSource: vi.fn(() => {
      const src = {
        buffer: null as AudioBuffer | null,
        connect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
      }
      bufferSources.push(src)
      return src
    }),
  } as unknown as AudioContext

  return { ctx, oscillators, bufferSources, resume }
}

describe('SoundEngine', () => {
  it('is a silent no-op when AudioContext is unavailable', () => {
    const engine = new SoundEngine(() => null)
    expect(() => engine.play('uiConfirm')).not.toThrow()
    expect(SOUND_MASTER_VOLUME).toBeGreaterThan(0)
  })

  it('starts unmuted by default and schedules nodes', () => {
    const fake = createFakeAudioContext('suspended')
    const engine = new SoundEngine(() => fake.ctx)

    expect(engine.isMuted()).toBe(false)
    engine.play('hitEnemy')

    expect(fake.resume).toHaveBeenCalledTimes(1)
    expect(fake.oscillators).toHaveLength(SOUND_RECIPES.hitEnemy.tones?.length ?? 0)
    expect(fake.oscillators[0].type).toBe(SOUND_RECIPES.hitEnemy.tones?.[0].wave)
    expect(fake.oscillators[0].start).toHaveBeenCalledTimes(1)
    expect(fake.oscillators[0].stop).toHaveBeenCalledTimes(1)
    expect(fake.bufferSources).toHaveLength(SOUND_RECIPES.hitEnemy.noises?.length ?? 0)
  })

  it('respects mute and zero master volume without creating audio nodes', () => {
    const fake = createFakeAudioContext()
    const engine = new SoundEngine(() => fake.ctx)

    engine.setMuted(true)
    engine.play('uiMove')
    expect(fake.oscillators).toHaveLength(0)

    engine.setMuted(false)
    engine.setMasterVolume(0)
    engine.play('uiMove')
    expect(fake.oscillators).toHaveLength(0)

    engine.setMasterVolume(0.5)
    engine.play('uiMove')
    expect(fake.oscillators).toHaveLength(1)
  })

  it('can play every declared SoundId without throwing', () => {
    const fake = createFakeAudioContext()
    const engine = new SoundEngine(() => fake.ctx)
    engine.setMuted(false)
    const ids = Object.keys(SOUND_RECIPES) as SoundId[]

    for (const id of ids) {
      expect(() => engine.play(id)).not.toThrow()
    }
    expect(fake.oscillators.length).toBeGreaterThanOrEqual(ids.length)
  })

  it('routes only typing cues through one shared reverb', () => {
    const fake = createFakeAudioContext()
    const engine = new SoundEngine(() => fake.ctx)

    engine.play('uiMove')
    expect(fake.ctx.createConvolver).not.toHaveBeenCalled()

    engine.play('keyType')
    engine.play('keyBackspace')
    expect(fake.ctx.createConvolver).toHaveBeenCalledTimes(1)
  })

  it('deduplicates rapid duplicate combat cues within cooldown while allowing rapid typing cues', () => {
    const fake = createFakeAudioContext()
    const engine = new SoundEngine(() => fake.ctx)

    engine.play('hitEnemy')
    const afterFirst = fake.oscillators.length
    engine.play('hitEnemy')
    expect(fake.oscillators.length).toBe(afterFirst)

    ;(fake.ctx as unknown as { currentTime: number }).currentTime += SOUND_COOLDOWN_SEC + 0.001
    engine.play('hitEnemy')
    expect(fake.oscillators.length).toBeGreaterThan(afterFirst)

    const beforeType = fake.oscillators.length
    engine.play('keyType')
    engine.play('keyType')
    expect(fake.oscillators.length).toBeGreaterThan(beforeType + 1)
  })
})
