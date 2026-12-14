import { describe, expect, it } from 'vitest'
import { BasicWorldObject } from './BasicWorldObject.ts'
import type { CharacterCombatState } from './CharacterState.ts'
import {
  applyDamage,
  DAMAGE_KNOCKBACK_DISTANCE,
  DAMAGE_KNOCKBACK_DURATION_MS,
  knockbackSpeedForDistance,
} from './Damage.ts'
import { getMutableWorldObjectState } from './WorldObjectState.ts'

function character(id: string, role: string, x: number, y: number, extra: Record<string, unknown> = {}) {
  return new BasicWorldObject(
    id,
    'room',
    { role, ...extra },
    [],
    {
      x,
      y,
      width: 50,
      height: 70,
      health: 100,
      maxHealth: 100,
      alive: true,
      discovered: true,
      weaponId: null,
      attackCooldownMs: 0,
      facing: 'right',
      vx: 0,
      vy: 0,
    } as never,
  )
}

describe('applyDamage', () => {
  it('decrements health, increments damageSequence, and knocks back any alive character using DAMAGE_KNOCKBACK_DISTANCE', () => {
    expect(DAMAGE_KNOCKBACK_DISTANCE).toBeGreaterThan(0)
    expect(DAMAGE_KNOCKBACK_DURATION_MS).toBeGreaterThan(0)

    const guard = character('guard_a', 'enemy', 200, 100, {})
    const state = getMutableWorldObjectState<CharacterCombatState & { vx: number; vy: number }>(guard)
    state.mass = 1000 // even heavy STANDS_FIRM characters knock back

    const hit = applyDamage(guard, 35, { fromX: 100, fromY: 100 })

    expect(hit).toBe(true)
    expect(state.health).toBe(65)
    expect(state.alive).toBe(true)
    expect(state.damageSequence).toBe(1)
    expect(state.lastDamageFromX).toBe(100)
    expect(state.lastDamageFromY).toBe(100)
    expect(state.vx).toBeCloseTo(knockbackSpeedForDistance(DAMAGE_KNOCKBACK_DISTANCE), 6)
    expect(state.vy).toBeCloseTo(0, 6)
    expect(state.knockbackMs).toBe(DAMAGE_KNOCKBACK_DURATION_MS)
  })

  it('knocks back a Target Dummy away from the hit', () => {
    const dummy = character('dummy2', 'object', 200, 100, { kind: 'dummy' })
    const state = getMutableWorldObjectState<CharacterCombatState & { vx: number; vy: number }>(dummy)

    expect(applyDamage(dummy, 20, { fromX: 100, fromY: 100 })).toBe(true)
    expect(state.health).toBe(80)
    expect(state.damageSequence).toBe(1)
    expect(state.vx).toBeCloseTo(knockbackSpeedForDistance(DAMAGE_KNOCKBACK_DISTANCE), 6)
    expect(state.knockbackMs).toBe(DAMAGE_KNOCKBACK_DURATION_MS)
  })

  it('records damage direction when provided for dead-center lethal hits', () => {
    const dummy = character('dummy2', 'object', 200, 100, { kind: 'dummy' })
    const state = getMutableWorldObjectState<CharacterCombatState>(dummy)

    expect(applyDamage(dummy, 200, { fromX: 200, fromY: 100, dirX: 300, dirY: -400 })).toBe(true)
    expect(state.alive).toBe(false)
    expect(state.lastDamageDirX).toBe(300)
    expect(state.lastDamageDirY).toBe(-400)
  })
})
