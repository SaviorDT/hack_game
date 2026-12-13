import { describe, expect, it } from 'vitest'
import {
  DEFAULT_GLITCH_IMPULSE_COLOR_RATE_MULTIPLIER,
  DEFAULT_GLITCH_IMPULSE_DURATION_MS,
  DEFAULT_GLITCH_IMPULSE_END_DURATION_MS,
  DEFAULT_GLITCH_IMPULSE_HORIZONTAL_SHIFT_MULTIPLIER,
  DEFAULT_GLITCH_IMPULSE_MULTIPLIER,
  DEFAULT_GLITCH_IMPULSE_START_DURATION_MS,
  DEFAULT_GLITCH_MAX_HORIZONTAL_SHIFT,
  DEFAULT_GLITCH_SHAKE_BLOCK_SIZE,
  DEFAULT_GLITCH_SHAKE_BLOCK_SIZE_MAX,
  DEFAULT_GLITCH_SHAKE_BLOCK_SIZE_MIN,
  DEFAULT_GLITCH_SHAKE_COLOR_RATE,
  DEFAULT_GLITCH_SHAKE_POWER,
  DEFAULT_GLITCH_SHAKE_POWER_MAX,
  DEFAULT_GLITCH_SHAKE_POWER_MIN,
  DEFAULT_GLITCH_SHAKE_RATE,
  DEFAULT_GLITCH_SHAKE_SPEED,
  DEFAULT_GLITCH_TIME_SECTIONS,
  DEFAULT_GLITCH_TIME_SECTION_DURATION_SEC,
  DEFAULT_GLITCH_TIME_SECTION_MODE,
  GLITCH_FADE_IN_MS,
  GLITCH_FADE_OUT_MS,
  RESET_GLITCH_BLOCK_SIZE_MAX,
  RESET_GLITCH_BLOCK_SIZE_MIN,
  RESET_GLITCH_COLOR_RATE,
  RESET_GLITCH_DURATION_MS,
  RESET_GLITCH_SHAKE_POWER_MAX,
  RESET_GLITCH_SHAKE_POWER_MIN,
  RESET_GLITCH_SHAKE_SPEED,
  resolveGlitchTimeSection,
  resolveHorizontalShiftScale,
} from './glitchShaderConstants.ts'

describe('glitchShaderConstants', () => {
  it('exports positive numeric ranges and constants for human tuning without pinning exact values', () => {
    expect(typeof DEFAULT_GLITCH_SHAKE_POWER.min).toBe('number')
    expect(typeof DEFAULT_GLITCH_SHAKE_POWER.max).toBe('number')
    expect(DEFAULT_GLITCH_SHAKE_POWER.min).toBeGreaterThan(0)
    expect(DEFAULT_GLITCH_SHAKE_POWER.max).toBeGreaterThanOrEqual(DEFAULT_GLITCH_SHAKE_POWER.min)

    expect(typeof DEFAULT_GLITCH_SHAKE_POWER_MIN).toBe('number')
    expect(typeof DEFAULT_GLITCH_SHAKE_POWER_MAX).toBe('number')
    expect(DEFAULT_GLITCH_SHAKE_POWER_MIN).toBe(DEFAULT_GLITCH_SHAKE_POWER.min)
    expect(DEFAULT_GLITCH_SHAKE_POWER_MAX).toBe(DEFAULT_GLITCH_SHAKE_POWER.max)

    expect(typeof DEFAULT_GLITCH_SHAKE_RATE).toBe('number')
    expect(DEFAULT_GLITCH_SHAKE_RATE).toBeGreaterThan(0)
    expect(DEFAULT_GLITCH_SHAKE_RATE).toBeLessThanOrEqual(1.0)

    expect(typeof DEFAULT_GLITCH_SHAKE_SPEED).toBe('number')
    expect(DEFAULT_GLITCH_SHAKE_SPEED).toBeGreaterThan(0)

    expect(typeof DEFAULT_GLITCH_SHAKE_BLOCK_SIZE.min).toBe('number')
    expect(typeof DEFAULT_GLITCH_SHAKE_BLOCK_SIZE.max).toBe('number')
    expect(DEFAULT_GLITCH_SHAKE_BLOCK_SIZE.min).toBeGreaterThan(0)
    expect(DEFAULT_GLITCH_SHAKE_BLOCK_SIZE.max).toBeGreaterThanOrEqual(DEFAULT_GLITCH_SHAKE_BLOCK_SIZE.min)

    expect(typeof DEFAULT_GLITCH_SHAKE_BLOCK_SIZE_MIN).toBe('number')
    expect(typeof DEFAULT_GLITCH_SHAKE_BLOCK_SIZE_MAX).toBe('number')
    expect(DEFAULT_GLITCH_SHAKE_BLOCK_SIZE_MIN).toBe(DEFAULT_GLITCH_SHAKE_BLOCK_SIZE.min)
    expect(DEFAULT_GLITCH_SHAKE_BLOCK_SIZE_MAX).toBe(DEFAULT_GLITCH_SHAKE_BLOCK_SIZE.max)

    expect(typeof DEFAULT_GLITCH_SHAKE_COLOR_RATE).toBe('number')

    expect(typeof DEFAULT_GLITCH_MAX_HORIZONTAL_SHIFT).toBe('number')
    expect(DEFAULT_GLITCH_MAX_HORIZONTAL_SHIFT).toBeGreaterThan(0)
    expect(resolveHorizontalShiftScale(DEFAULT_GLITCH_MAX_HORIZONTAL_SHIFT)).toBe(1)
    expect(resolveHorizontalShiftScale(DEFAULT_GLITCH_MAX_HORIZONTAL_SHIFT * 2)).toBeCloseTo(2)
    expect(resolveHorizontalShiftScale(-1)).toBe(0)

    expect(typeof GLITCH_FADE_IN_MS).toBe('number')
    expect(GLITCH_FADE_IN_MS).toBeGreaterThan(0)

    expect(typeof GLITCH_FADE_OUT_MS).toBe('number')
    expect(GLITCH_FADE_OUT_MS).toBeGreaterThan(0)

    expect(typeof DEFAULT_GLITCH_IMPULSE_MULTIPLIER).toBe('number')
    expect(DEFAULT_GLITCH_IMPULSE_MULTIPLIER).toBeGreaterThan(1)
    expect(typeof DEFAULT_GLITCH_IMPULSE_COLOR_RATE_MULTIPLIER).toBe('number')
    expect(DEFAULT_GLITCH_IMPULSE_COLOR_RATE_MULTIPLIER).toBeGreaterThan(1)
    expect(typeof DEFAULT_GLITCH_IMPULSE_HORIZONTAL_SHIFT_MULTIPLIER).toBe('number')
    expect(DEFAULT_GLITCH_IMPULSE_HORIZONTAL_SHIFT_MULTIPLIER).toBeGreaterThan(1)

    expect(typeof DEFAULT_GLITCH_IMPULSE_START_DURATION_MS).toBe('number')
    expect(DEFAULT_GLITCH_IMPULSE_START_DURATION_MS).toBeGreaterThan(0)
    expect(typeof DEFAULT_GLITCH_IMPULSE_END_DURATION_MS).toBe('number')
    expect(DEFAULT_GLITCH_IMPULSE_END_DURATION_MS).toBeGreaterThan(0)
    expect(typeof DEFAULT_GLITCH_IMPULSE_DURATION_MS).toBe('number')
    expect(DEFAULT_GLITCH_IMPULSE_DURATION_MS).toBeGreaterThan(0)

    expect(typeof RESET_GLITCH_DURATION_MS).toBe('number')
    expect(RESET_GLITCH_DURATION_MS).toBeGreaterThan(0)
    expect(RESET_GLITCH_SHAKE_POWER_MIN).toBeGreaterThan(0)
    expect(RESET_GLITCH_SHAKE_POWER_MAX).toBeGreaterThanOrEqual(RESET_GLITCH_SHAKE_POWER_MIN)
    expect(RESET_GLITCH_BLOCK_SIZE_MIN).toBeGreaterThan(0)
    expect(RESET_GLITCH_BLOCK_SIZE_MAX).toBeGreaterThanOrEqual(RESET_GLITCH_BLOCK_SIZE_MIN)
    expect(RESET_GLITCH_COLOR_RATE).toBeGreaterThan(0)
    expect(RESET_GLITCH_SHAKE_SPEED).toBeGreaterThan(0)
  })

  it('exports valid time section duration, presets, and mode', () => {
    expect(typeof DEFAULT_GLITCH_TIME_SECTION_DURATION_SEC).toBe('number')
    expect(DEFAULT_GLITCH_TIME_SECTION_DURATION_SEC).toBeGreaterThan(0)

    expect(Array.isArray(DEFAULT_GLITCH_TIME_SECTIONS)).toBe(true)
    expect(DEFAULT_GLITCH_TIME_SECTIONS.length).toBeGreaterThan(0)

    for (const section of DEFAULT_GLITCH_TIME_SECTIONS) {
      expect(typeof section.name).toBe('string')
      expect(section.power.min).toBeGreaterThan(0)
      expect(section.power.max).toBeGreaterThanOrEqual(section.power.min)
      expect(section.blockSize.min).toBeGreaterThan(0)
      expect(section.blockSize.max).toBeGreaterThanOrEqual(section.blockSize.min)
    }

    expect(['cycle', 'random']).toContain(DEFAULT_GLITCH_TIME_SECTION_MODE)
  })

  it('resolves time sections correctly for given timestamps and modes', () => {
    const section0 = resolveGlitchTimeSection(0)
    expect(section0).toBeDefined()
    expect(section0.power.min).toBeGreaterThan(0)

    // In cycle mode, time advances sequentially through sections
    const cycle0 = resolveGlitchTimeSection(0, DEFAULT_GLITCH_TIME_SECTIONS, 1.0, 'cycle')
    const cycle1 = resolveGlitchTimeSection(1.0, DEFAULT_GLITCH_TIME_SECTIONS, 1.0, 'cycle')
    expect(cycle0).toBe(DEFAULT_GLITCH_TIME_SECTIONS[0])
    expect(cycle1).toBe(DEFAULT_GLITCH_TIME_SECTIONS[1 % DEFAULT_GLITCH_TIME_SECTIONS.length])

    // Fallback when empty sections are provided
    const fallback = resolveGlitchTimeSection(0, [])
    expect(fallback.power).toEqual(DEFAULT_GLITCH_SHAKE_POWER)
    expect(fallback.blockSize).toEqual(DEFAULT_GLITCH_SHAKE_BLOCK_SIZE)
  })
})
