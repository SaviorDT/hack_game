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
  ENEMY_DEATH_PARTICLE_CONFIG,
  ENEMY_DEATH_TIMING_CONFIG,
  DEATH_CAMERA_SHAKE_CONFIG,
  HIT_CAMERA_SHAKE_CONFIG,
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

  it('knocks back defeated guards, archers, and target dummies before shattering into particles and queuing micro-shake', () => {
    expect(ENEMY_DEATH_TIMING_CONFIG.standardKnockbackMs).toBeGreaterThan(0)
    expect(ENEMY_DEATH_TIMING_CONFIG.standardKnockbackDistance).toBeGreaterThan(0)
    expect(ENEMY_DEATH_PARTICLE_CONFIG.standardDurationMs).toBeGreaterThan(0)
    expect(DEATH_CAMERA_SHAKE_CONFIG.standardKill.intensity).toBeGreaterThan(0)

    const { state, feedback } = setup()
    const archer = new BasicWorldObject(
      'archer1',
      state.currentRoomId ?? 'room',
      { name: 'archer', role: 'enemy', kind: 'archer' },
      [],
      { x: 600, y: 300, width: 110, height: 160, displayWidth: 176, displayHeight: 176, health: 30, maxHealth: 100, alive: true, facing: 'left' } as never,
    )
    const dummy = new BasicWorldObject(
      'dummy2',
      state.currentRoomId ?? 'room',
      { name: 'dummy', role: 'object', kind: 'dummy' },
      [],
      { x: 800, y: 300, width: 110, height: 160, displayWidth: 176, displayHeight: 176, health: 20, maxHealth: 100, alive: true, facing: 'left' } as never,
    )
    state.worldObjects.push(archer, dummy)
    feedback.update(state)

    applyDamage(archer, 50, { fromX: 500, fromY: 300 })
    applyDamage(dummy, 50, { fromX: 700, fromY: 300 })
    state.simulationTick += 1
    feedback.update(state)

    expect(feedback.getEnemyDeathView('archer1')).toBeDefined()
    expect(feedback.getEnemyDeathView('dummy2')).toBeDefined()
    expect(feedback.shatterParticles).toHaveLength(0)

    const shakes = feedback.consumeCameraShakes()
    expect(shakes).toHaveLength(2)
    expect(shakes[0].intensity).toBe(DEATH_CAMERA_SHAKE_CONFIG.standardKill.intensity)
    expect(feedback.consumeCameraShakes()).toHaveLength(0)

    // Mid-knockback: still visible and displaced away from damage source
    const halfTicks = Math.max(1, Math.floor((ENEMY_DEATH_TIMING_CONFIG.standardKnockbackMs / 2) / SIMULATION_TICK_MS))
    state.simulationTick += halfTicks
    feedback.update(state)
    expect(feedback.getEnemyDeathView('archer1')!.x).toBeGreaterThan(600)
    expect(feedback.getEnemyDeathView('dummy2')!.x).toBeGreaterThan(800)

    // Complete knockback -> breaks into shatter particles
    const remainingTicks = Math.ceil(ENEMY_DEATH_TIMING_CONFIG.standardKnockbackMs / SIMULATION_TICK_MS)
    state.simulationTick += remainingTicks
    feedback.update(state)
    expect(feedback.getEnemyDeathView('archer1')).toBeUndefined()
    expect(feedback.getEnemyDeathView('dummy2')).toBeUndefined()
    expect(feedback.shatterParticles.length).toBeGreaterThanOrEqual(ENEMY_DEATH_PARTICLE_CONFIG.standardCount * 2)

    // Shatter particles expire after standardDurationMs
    state.simulationTick += Math.ceil(ENEMY_DEATH_PARTICLE_CONFIG.standardDurationMs / SIMULATION_TICK_MS) + 1
    feedback.update(state)
    expect(feedback.shatterParticles).toHaveLength(0)
  })

  it('scales shatter particle sizes when ENEMY_DEATH_PARTICLE_CONFIG.particleSize is adjusted', () => {
    const originalSize = ENEMY_DEATH_PARTICLE_CONFIG.particleSize
    try {
      const { state, feedback } = setup()
      ENEMY_DEATH_PARTICLE_CONFIG.particleSize = originalSize * 2
      const guardObj = state.worldObjects.find((o) => o.id === 'guard_a')!
      const guardState = guardObj.state as CharacterCombatState
      applyDamage(guardObj, 999, { fromX: guardState.x - 50, fromY: guardState.y })
      expect(guardState.alive).toBe(false)

      state.simulationTick += 1
      feedback.update(state)
      state.simulationTick += Math.ceil(ENEMY_DEATH_TIMING_CONFIG.standardKnockbackMs / SIMULATION_TICK_MS) + 1
      feedback.update(state)

      expect(feedback.shatterParticles.length).toBeGreaterThan(0)
      const maxSize = Math.max(...feedback.shatterParticles.map((p) => p.size))
      expect(maxSize).toBeGreaterThanOrEqual(ENEMY_DEATH_PARTICLE_CONFIG.particleSize)
    } finally {
      ENEMY_DEATH_PARTICLE_CONFIG.particleSize = originalSize
    }
  })

  it('runs a multi-stage overload sequence with staggered bursts and stronger camera shake for Boss deaths', () => {
    expect(ENEMY_DEATH_TIMING_CONFIG.bossShudderMs).toBeGreaterThan(0)
    expect(DEATH_CAMERA_SHAKE_CONFIG.bossShatter.intensity).toBeGreaterThan(DEATH_CAMERA_SHAKE_CONFIG.standardKill.intensity)

    const { state, feedback } = setup()
    const boss = new BasicWorldObject(
      'warden',
      state.currentRoomId ?? 'room',
      { name: 'warden', role: 'enemy', kind: 'boss' },
      [],
      { x: 1000, y: 400, width: 165, height: 240, displayWidth: 264, displayHeight: 264, health: 40, maxHealth: 300, alive: true, facing: 'left' } as never,
    )
    state.worldObjects.push(boss)
    feedback.update(state)

    applyDamage(boss, 100, { fromX: 900, fromY: 400 })
    state.simulationTick += 1
    feedback.update(state)

    const initialShakes = feedback.consumeCameraShakes()
    expect(initialShakes).toHaveLength(1)
    expect(initialShakes[0].intensity).toBe(DEATH_CAMERA_SHAKE_CONFIG.bossKillHit.intensity)

    // Advance into overload shudder phase
    const intoShudderTicks = Math.ceil((ENEMY_DEATH_TIMING_CONFIG.bossKnockbackMs + ENEMY_DEATH_TIMING_CONFIG.bossShudderMs / 2) / SIMULATION_TICK_MS)
    state.simulationTick += intoShudderTicks
    feedback.update(state)

    const shudderView = feedback.getEnemyDeathView('warden')
    expect(shudderView).toBeDefined()
    expect(shudderView!.isOverloading).toBe(true)
    expect(feedback.bursts.length).toBeGreaterThan(1)

    // Advance past full Boss death duration -> dramatic shatter + stronger shake
    const finishTicks = Math.ceil(ENEMY_DEATH_TIMING_CONFIG.bossShudderMs / SIMULATION_TICK_MS) + 2
    state.simulationTick += finishTicks
    feedback.update(state)

    expect(feedback.getEnemyDeathView('warden')).toBeUndefined()
    expect(feedback.shatterParticles.length).toBeGreaterThanOrEqual(ENEMY_DEATH_PARTICLE_CONFIG.bossCount)
    const shatterShakes = feedback.consumeCameraShakes()
    expect(shatterShakes.some((s) => s.intensity === DEATH_CAMERA_SHAKE_CONFIG.bossShatter.intensity)).toBe(true)
  })

  it('does not replay death feedback for already-dead enemies in loaded saves, and clears on reset or revive', () => {
    const { state, guard, feedback } = setup()
    guard.alive = false
    guard.health = 0

    const freshFeedback = new CombatFeedback()
    freshFeedback.update(state)
    expect(freshFeedback.getEnemyDeathView('guard_a')).toBeUndefined()
    expect(freshFeedback.shatterParticles).toHaveLength(0)
    expect(freshFeedback.consumeCameraShakes()).toHaveLength(0)

    // Reviving clears any active death state; clear() empties particles and shakes
    guard.alive = true
    guard.health = 100
    feedback.update(state)
    applyDamage(state.worldObjects.find((o) => o.id === 'guard_a')!, 200, { fromX: guard.x - 20, fromY: guard.y })
    state.simulationTick += 1
    feedback.update(state)
    expect(feedback.getEnemyDeathView('guard_a')).toBeDefined()

    guard.alive = true
    feedback.update(state)
    expect(feedback.getEnemyDeathView('guard_a')).toBeUndefined()

    feedback.clear()
    expect(feedback.shatterParticles).toHaveLength(0)
    expect(feedback.consumeCameraShakes()).toHaveLength(0)
  })

  it('queues camera shake using HIT_CAMERA_SHAKE_CONFIG only when the player is hit in the current room', () => {
    expect(HIT_CAMERA_SHAKE_CONFIG.playerHit.durationMs).toBeGreaterThan(0)
    expect(HIT_CAMERA_SHAKE_CONFIG.playerHit.intensity).toBeGreaterThan(0)

    const { state, feedback } = setup()
    const playerObj = state.worldObjects.find((o) => o.id === 'player')!
    const guardObj = state.worldObjects.find((o) => o.id === 'guard_a')!

    // Non-lethal hit on an enemy does not induce hit camera shake
    applyDamage(guardObj, 10, { fromX: 0, fromY: 0 })
    state.simulationTick += 1
    feedback.update(state)
    expect(feedback.consumeCameraShakes()).toHaveLength(0)

    // Hit on player induces playerHit camera shake
    applyDamage(playerObj, 10, { fromX: 500, fromY: 0 })
    state.simulationTick += 1
    feedback.update(state)
    const shakes = feedback.consumeCameraShakes()
    expect(shakes).toHaveLength(1)
    expect(shakes[0]).toEqual({
      durationMs: HIT_CAMERA_SHAKE_CONFIG.playerHit.durationMs,
      intensity: HIT_CAMERA_SHAKE_CONFIG.playerHit.intensity,
      roomId: state.currentRoomId,
    })

    // Lethal hit on player also induces playerHit camera shake
    applyDamage(playerObj, 999, { fromX: 500, fromY: 0 })
    state.outcome = 'game-over'
    feedback.update(state, 16)
    const lethalShakes = feedback.consumeCameraShakes()
    expect(lethalShakes).toHaveLength(1)
    expect(lethalShakes[0].intensity).toBe(HIT_CAMERA_SHAKE_CONFIG.playerHit.intensity)
  })

  it('spawns metallic shatter particles when a weapon is destroyed in the current room', () => {
    const { state, feedback } = setup()
    const dagger = state.worldObjects.find((o) => o.metadata.role === 'weapon')!
    const daggerState = dagger.state as { alive?: boolean }

    expect(feedback.shatterParticles).toHaveLength(0)

    daggerState.alive = false
    state.simulationTick += 1
    feedback.update(state)

    expect(feedback.shatterParticles.length).toBeGreaterThan(0)
    expect(feedback.shatterParticles.every((p) => p.roomId === state.currentRoomId)).toBe(true)
  })
})
