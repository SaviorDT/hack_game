import { describe, expect, it } from 'vitest'
import { createInitialWorldState } from '../content/roomWorldState.ts'
import { isSwingingEquippedWeapon } from './AttackPose.ts'

function setup() {
  const state = createInitialWorldState()
  const player = state.worldObjects.find((o) => o.metadata.role === 'player')!
  const weapon = state.worldObjects.find((o) => o.metadata.role === 'weapon')!.state as Record<string, unknown>
  return { state, playerId: player.id, weapon }
}

describe('isSwingingEquippedWeapon', () => {
  it('is true while a weapon the holder equips is mid-swing', () => {
    const { state, playerId, weapon } = setup()
    Object.assign(weapon, { equippedBy: playerId, attackDurationMs: 100, attackElapsedMs: 40 })
    expect(isSwingingEquippedWeapon(state, playerId)).toBe(true)
  })

  it('is false once the swing ends or when the weapon is not swinging', () => {
    const { state, playerId, weapon } = setup()
    Object.assign(weapon, { equippedBy: playerId, attackDurationMs: 0, attackElapsedMs: 0 })
    expect(isSwingingEquippedWeapon(state, playerId)).toBe(false)
    Object.assign(weapon, { attackDurationMs: 100, attackElapsedMs: 100 })
    expect(isSwingingEquippedWeapon(state, playerId)).toBe(false)
  })

  it('ignores a swinging weapon held by someone else, so unarmed attacks never pose', () => {
    const { state, playerId, weapon } = setup()
    Object.assign(weapon, { equippedBy: 'guard_a', attackDurationMs: 100, attackElapsedMs: 0 })
    expect(isSwingingEquippedWeapon(state, playerId)).toBe(false)
  })
})
