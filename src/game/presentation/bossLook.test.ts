import { describe, expect, it } from 'vitest'
import { BOSS_CONFIG } from '../content/bossConstants.ts'
import { BOSS_ASLEEP_TEXTURE_KEY, BOSS_TEXTURE_KEY, BOSS_TEXTURE_URLS, bossTexture, isBossAsleep } from './bossLook.ts'

describe('boss artwork', () => {
  it.each(['idle', 'step-a', 'step-b', 'pre-attack', 'attack', 'recover'])('uses its own %s frame', (pose) => {
    const texture = bossTexture(`guard-${pose}`, 'chase', false)
    expect(texture).toBe(`boss-${pose}`)
    expect(BOSS_TEXTURE_URLS).toHaveProperty(texture)
  })

  it.each([
    ['retreat', 'boss-pre-attack'], ['dash', 'boss-attack'],
    ['volley', 'boss-attack'], ['recover', 'boss-recover'],
  ])('shows the %s combat phase without a guard frame', (mode, expected) => {
    expect(bossTexture('guard-step-a', mode, false)).toBe(expected)
  })

  it('wakes up within its spawn hold: eye dark for the first wakeMs, then lit', () => {
    expect(BOSS_CONFIG.wakeMs).toBeGreaterThan(0)
    expect(BOSS_CONFIG.wakeMs).toBeLessThan(BOSS_CONFIG.spawnHoldMs)
    expect(isBossAsleep(BOSS_CONFIG.spawnHoldMs)).toBe(true)
    expect(isBossAsleep(BOSS_CONFIG.spawnHoldMs - BOSS_CONFIG.wakeMs + 1)).toBe(true)
    expect(isBossAsleep(BOSS_CONFIG.spawnHoldMs - BOSS_CONFIG.wakeMs)).toBe(false)
    expect(isBossAsleep(0)).toBe(false)
    expect(isBossAsleep(undefined)).toBe(false)
  })

  it('shows the eyeless idle frame while asleep, but not when dying', () => {
    expect(bossTexture('guard-step-a', 'chase', false, true)).toBe(BOSS_ASLEEP_TEXTURE_KEY)
    expect(BOSS_TEXTURE_URLS).toHaveProperty(BOSS_ASLEEP_TEXTURE_KEY)
    expect(bossTexture('guard-idle', 'chase', true, true)).toBe(BOSS_TEXTURE_KEY)
  })

  it('keeps its identity during death and when loading an unknown pose', () => {
    expect(bossTexture('guard-attack', 'dash', true)).toBe(BOSS_TEXTURE_KEY)
    expect(bossTexture('unknown', undefined, false)).toBe(BOSS_TEXTURE_KEY)
  })
})
