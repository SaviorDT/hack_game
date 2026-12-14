import { describe, expect, it } from 'vitest'
import { BOSS_TEXTURE_KEY, BOSS_TEXTURE_URLS, bossTexture } from './bossLook.ts'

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

  it('keeps its identity during death and when loading an unknown pose', () => {
    expect(bossTexture('guard-attack', 'dash', true)).toBe(BOSS_TEXTURE_KEY)
    expect(bossTexture('unknown', undefined, false)).toBe(BOSS_TEXTURE_KEY)
  })
})
