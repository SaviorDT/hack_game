import { describe, expect, it } from 'vitest'
import { createInitialWorldState } from '../../content/roomWorldState.ts'
import { ENEMY_PRE_ATTACK_CONFIG } from '../../content/enemyAttackConstants.ts'
import { getMutableWorldObjectState } from '../../domain/WorldObjectState.ts'
import { SIMULATION_TICK_MS } from '../tickConstants.ts'
import { ArcherProcess } from './RangedProcesses.ts'

function setup() {
  const state = createInitialWorldState([
    { id: 'player', role: 'player', x: 500, y: 300, displayWidth: 176, displayHeight: 176, maxHealth: 100 },
    { id: 'arch', role: 'enemy', kind: 'archer', x: 200, y: 300, displayWidth: 176, displayHeight: 176, maxHealth: 100 },
  ])
  const worldObject = state.worldObjects.find(o => o.id === 'arch')!
  const archer = getMutableWorldObjectState(worldObject)
  const process = new ArcherProcess()
  const tick = () => {
    state.simulationTick++
    process.tick({ state, worldObject, tickDurationMs: SIMULATION_TICK_MS,
      processInstance: { id: 'arch-shot', ownerObjectId: worldObject.id, definitionId: process.definitionId, runtimeState: {} } })
  }
  const windup = () => {
    for (let i = 0; i < Math.ceil(ENEMY_PRE_ATTACK_CONFIG.archerShotMs / SIMULATION_TICK_MS) + 2; i++) tick()
  }
  return { state, archer, tick, windup }
}

describe('archer shot timestamp', () => {
  it('records a shot only after an arrow launches and leaves it unchanged during cooldown', () => {
    const { state, archer, tick, windup } = setup()
    expect(archer.lastShotTick).toBeUndefined()
    windup()
    expect(typeof archer.lastShotTick).toBe('number')
    expect(state.worldObjects.some(o => o.metadata.kind === 'arrow' && getMutableWorldObjectState(o).alive === true)).toBe(true)
    const firstShot = archer.lastShotTick
    tick()
    expect(archer.lastShotTick).toBe(firstShot)
    archer.attackCooldownMs = 0
    windup()
    expect(Number(archer.lastShotTick)).toBeGreaterThan(Number(firstShot))
  })

  it('does not report a shot when a draw is cancelled or all arrows are occupied', () => {
    const { state, archer, tick, windup } = setup()
    archer.preAttacking = true
    archer.passive = true
    tick()
    expect(archer.preAttacking).toBe(false)
    expect(archer.lastShotTick).toBeUndefined()
    archer.passive = false
    for (const arrow of state.worldObjects.filter(o => o.metadata.kind === 'arrow')) getMutableWorldObjectState(arrow).alive = true
    windup()
    expect(archer.lastShotTick).toBeUndefined()
  })
})
