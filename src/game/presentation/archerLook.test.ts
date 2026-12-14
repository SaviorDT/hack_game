import { describe, expect, it } from 'vitest'
import { ARCHER_SHOT_POSE_MS, archerTexture } from './archerLook.ts'
import { SIMULATION_TICK_MS } from '../simulation/tickConstants.ts'

describe('archer shooting poses', () => {
  it('shows release, recovery and idle from the actual firing tick', () => {
    const state = { lastShotTick: 10 }
    expect(archerTexture(state, 10, false)).toBe('archer-release')
    const recoverTick = 10 + Math.ceil(ARCHER_SHOT_POSE_MS.release / SIMULATION_TICK_MS)
    expect(archerTexture(state, recoverTick, false)).toBe('archer-recover')
    const idleTick = 10 + Math.ceil((ARCHER_SHOT_POSE_MS.release + ARCHER_SHOT_POSE_MS.recover) / SIMULATION_TICK_MS)
    expect(archerTexture(state, idleTick, false)).toBe('archer')
    expect(archerTexture({ lastShotTick: idleTick }, idleTick, false)).toBe('archer-release')
  })

  it('does not invent a shot for cancelled windups, old saves or future timestamps', () => {
    expect(archerTexture({ preAttacking: true }, 10, false)).toBe('archer-pre-attack')
    expect(archerTexture({ preAttacking: false }, 10, false)).toBe('archer')
    expect(archerTexture({ lastShotTick: 20 }, 10, false)).toBe('archer')
    expect(archerTexture({ lastShotTick: 10 }, 10, true)).toBe('archer')
  })
})
