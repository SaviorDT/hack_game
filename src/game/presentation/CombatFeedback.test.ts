import { describe, expect, it } from 'vitest'
import {
  CombatFeedback,
  ATTACK_ANIMATION_DURATION_MS,
  BLOOD_BURST_DURATION_MS,
  DAMAGE_FLASH_DURATION_MS,
  DAMAGE_FLICKER_INTERVAL_MS,
  DAMAGE_RED_DURATION_MS,
  DAMAGE_TINT,
  PLAYER_DEAD_TEXTURE_KEY,
  PLAYER_DEATH_DURATION_MS,
} from './CombatFeedback.ts'
import { DAMAGE_KNOCKBACK_DISTANCE, DAMAGE_KNOCKBACK_DURATION_MS } from '../domain/Damage.ts'
import { CombatService } from '../domain/CombatService.ts'
import { applyDamage } from '../domain/Damage.ts'
import { BasicWorldObject } from '../domain/BasicWorldObject.ts'
import { createInitialWorldState } from '../content/roomWorldState.ts'
import type { CharacterCombatState } from '../domain/CharacterState.ts'
import { SIMULATION_TICK_MS } from '../simulation/TickSimulationEngine.ts'

function setup() {
  const state = createInitialWorldState()
  const player = state.worldObjects.find(o => o.id === 'player')!.state as CharacterCombatState
  const guard = state.worldObjects.find(o => o.id === 'guard_a')!.state as CharacterCombatState
  guard.x = player.x + 10
  guard.y = player.y
  const feedback = new CombatFeedback()
  feedback.update(state)
  return { state, player, guard, feedback, combat: new CombatService() }
}

describe('CombatFeedback', () => {
  it('records a successful strike once, with blood directed away from the attacker', () => {
    const { state, player, guard, feedback, combat } = setup()
    expect(combat.attack(state, 'guard_a').status).toBe('hit')
    expect(guard.facing).toBe('left')
    feedback.update(state)
    expect(feedback.attacks.has('guard_a')).toBe(true)
    expect(feedback.damage.has('player')).toBe(true)
    expect(feedback.bursts).toHaveLength(1)
    expect(feedback.bursts[0].direction).toBe(-1)
    expect(player.damageSequence).toBe(1)
    expect(combat.attack(state, 'guard_a').status).toBe('cooling-down')
    feedback.update(state)
    expect(feedback.bursts).toHaveLength(1)
  })

  it('does not replay historical hits when a saved world is first observed', () => {
    const { state, combat } = setup()
    combat.attack(state, 'guard_a')
    const feedback = new CombatFeedback()
    feedback.update(state)
    expect(feedback.bursts).toHaveLength(0)
    expect(feedback.attacks.size).toBe(0)
  })

  it('uses simulation time while playing, and clears effects after a lethal hit ends play', () => {
    const { state, player, combat, feedback } = setup()
    player.health = 1
    combat.attack(state, 'guard_a')
    state.outcome = 'game-over'
    feedback.update(state, 16)
    expect(player.alive).toBe(false)
    expect(feedback.bursts).toHaveLength(1)
    feedback.update(state, 400)
    expect(feedback.bursts).toHaveLength(0)
    expect(feedback.attacks.size).toBe(0)
    expect(feedback.damage.size).toBe(0)
  })

  it('holds effects while simulation is paused, and resets on teardown', () => {
    const { state, combat, feedback } = setup()
    combat.attack(state, 'guard_a')
    feedback.update(state)
    feedback.update(state, 500)
    expect(feedback.attacks.get('guard_a')).toBe(0)
    state.simulationTick += 30
    feedback.update(state)
    expect(feedback.bursts).toHaveLength(0)
    feedback.clear()
    expect(feedback.attacks.size).toBe(0)
  })

  it('tracks damage for target dummies and expires using exported timing constants', () => {
    expect(ATTACK_ANIMATION_DURATION_MS).toBeGreaterThan(0)
    expect(DAMAGE_FLASH_DURATION_MS).toBeGreaterThan(0)
    expect(DAMAGE_RED_DURATION_MS).toBeGreaterThan(0)
    expect(DAMAGE_FLICKER_INTERVAL_MS).toBeGreaterThan(0)
    expect(BLOOD_BURST_DURATION_MS).toBeGreaterThan(0)
    expect(DAMAGE_TINT).toBeGreaterThan(0)

    const { state, feedback } = setup()
    const dummy = new BasicWorldObject(
      'dummy2',
      state.currentRoomId ?? 'room',
      { name: 'dummy', role: 'object', kind: 'dummy' },
      [],
      { x: 500, y: 400, width: 100, height: 150, health: 200, maxHealth: 200, alive: true } as never,
    )
    state.worldObjects.push(dummy)
    feedback.update(state)

    applyDamage(dummy, 30, { fromX: 400, fromY: 400 })
    feedback.update(state)
    expect(feedback.damage.has('dummy2')).toBe(true)

    state.simulationTick += Math.ceil(DAMAGE_FLASH_DURATION_MS / SIMULATION_TICK_MS)
    feedback.update(state)
    expect(feedback.damage.has('dummy2')).toBe(false)
  })

  it('knocks back defeated player, switches to dead sprite after knockback, and gates game-over readiness', () => {
    expect(PLAYER_DEATH_DURATION_MS).toBeGreaterThan(DAMAGE_KNOCKBACK_DURATION_MS)
    const { state, player, guard, combat, feedback } = setup()
    player.x = 400
    player.y = 300
    guard.x = 420
    guard.y = 300
    player.health = 1
    combat.attack(state, 'guard_a')
    state.outcome = 'game-over'

    feedback.update(state, 16)
    expect(feedback.isGameOverReady(state)).toBe(false)
    expect(feedback.getPlayerDeathView()).toEqual({ x: 400, y: 300, textureKey: undefined })

    feedback.update(state, DAMAGE_KNOCKBACK_DURATION_MS / 2)
    const midKnockback = feedback.getPlayerDeathView()!
    expect(midKnockback.x).toBeLessThan(400)
    expect(midKnockback.x).toBeGreaterThan(400 - DAMAGE_KNOCKBACK_DISTANCE)
    expect(midKnockback.textureKey).toBeUndefined()
    expect(feedback.isGameOverReady(state)).toBe(false)

    feedback.update(state, DAMAGE_KNOCKBACK_DURATION_MS / 2)
    const fallen = feedback.getPlayerDeathView()!
    expect(fallen.x).toBeCloseTo(400 - DAMAGE_KNOCKBACK_DISTANCE, 1)
    expect(fallen.textureKey).toBe(PLAYER_DEAD_TEXTURE_KEY)
    expect(feedback.isGameOverReady(state)).toBe(false)

    feedback.update(state, PLAYER_DEATH_DURATION_MS - DAMAGE_KNOCKBACK_DURATION_MS)
    expect(feedback.isGameOverReady(state)).toBe(true)
    expect(feedback.getPlayerDeathView()?.textureKey).toBe(PLAYER_DEAD_TEXTURE_KEY)

    state.outcome = 'playing'
    player.alive = true
    feedback.update(state, 16)
    expect(feedback.getPlayerDeathView()).toBeUndefined()
  })
})
