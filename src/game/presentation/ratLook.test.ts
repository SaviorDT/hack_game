import { describe, expect, it } from 'vitest'
import {
  RAT_ATTACK_POSE_MS,
  RAT_ATTACK_TEXTURE_KEY,
  RAT_DAZED_TEXTURE_KEY,
  RAT_TEXTURE_KEY,
  RAT_TEXTURE_URLS,
  ratTexture,
} from './ratLook.ts'

const still = { moving: false, tick: 0, attackAge: undefined, dazed: false, dying: false }

describe('rat look', () => {
  it('lunges right after a bite, then goes back to standing', () => {
    expect(ratTexture({ ...still, attackAge: 0 })).toBe(RAT_ATTACK_TEXTURE_KEY)
    expect(ratTexture({ ...still, attackAge: RAT_ATTACK_POSE_MS })).toBe(RAT_TEXTURE_KEY)
    expect(RAT_ATTACK_POSE_MS).toBeGreaterThan(0)
  })

  it('runs through both step frames while it moves', () => {
    const frames = new Set(Array.from({ length: 28 }, (_, tick) => ratTexture({ ...still, moving: true, tick })))
    expect(frames).toEqual(new Set([RAT_TEXTURE_KEY, 'rat-step-a', 'rat-step-b']))
    for (const frame of frames) expect(RAT_TEXTURE_URLS).toHaveProperty(frame)
  })

  it('slumps with stars overhead while dazed, even if it is still sliding or just bit', () => {
    expect(ratTexture({ ...still, moving: true, attackAge: 0, dazed: true })).toBe(RAT_DAZED_TEXTURE_KEY)
    expect(RAT_TEXTURE_URLS).toHaveProperty(RAT_DAZED_TEXTURE_KEY)
  })

  it('stands still while dying, even mid-bite', () => {
    expect(ratTexture({ moving: true, tick: 7, attackAge: 0, dazed: true, dying: true })).toBe(RAT_TEXTURE_KEY)
  })
})
