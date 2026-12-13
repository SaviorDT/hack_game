import { describe, expect, it } from 'vitest'
import { createGameWorldState } from '../content/tutorialRooms.ts'
import { getMutableWorldObjectState, type MutableWorldObjectState } from '../domain/WorldObjectState.ts'
import { TickSimulationEngine, SIMULATION_TICK_MS } from './TickSimulationEngine.ts'
import { ROOM_PROCESSES } from './room/RoomProcesses.ts'

/** Ten seconds of game time in the `gate` room with the player standing still. */
function guardAttacks(playerX: number, playerY: number): number[] {
  const state = createGameWorldState()
  state.currentRoomId = 'gate'
  const find = (id: string) => state.worldObjects.find((worldObject) => worldObject.id === id)!
  const stateOf = (id: string) => getMutableWorldObjectState<MutableWorldObjectState>(find(id))
  ;(find('player') as { roomId: string }).roomId = 'gate'
  Object.assign(stateOf('player'), { x: playerX, y: playerY, health: 100_000 })
  // Its arrows hurt guards too, and would kill one that walks into the line of fire.
  stateOf('gatearcher').passive = true

  const engine = new TickSimulationEngine(ROOM_PROCESSES)
  for (let elapsed = 0; elapsed < 10_000; elapsed += SIMULATION_TICK_MS) {
    engine.advance(state, SIMULATION_TICK_MS)
  }
  return ['gateguard', 'gateguard_b'].map((id) => (stateOf(id).attackSequence as number | undefined) ?? 0)
}

describe('guard pursuit around the gate room block', () => {
  it.each([
    [1000, 415],
    [1000, 300],
    [1000, 500],
    [980, 120],
    [1100, 650],
    [1240, 415],
  ])('gets a guard to a player at %i, %i', (x, y) => {
    expect(guardAttacks(x, y).some((attacks) => attacks > 0)).toBe(true)
  })
})
