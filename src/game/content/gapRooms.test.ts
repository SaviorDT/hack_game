import { describe, expect, it } from 'vitest'
import { createRoomSession } from './createRoomSession.ts'
import { createGameWorldState } from './tutorialRooms.ts'
import { ROOM_OBJECTS } from './room.ts'
import { GAP_GUARD_SPEED, GAP_LAYOUT, GAP_POST_Y, GAP_ROOM_IDS } from './gapRooms.ts'
import { GAME_MV_CONFIG, DEFAULT_MV_SPEED } from '../commands/mvConstants.ts'
import type { GameSession } from '../application/GameSession.ts'
import { SIMULATION_TICK_MS } from '../simulation/TickSimulationEngine.ts'

const memoryStorage = { getItem: () => null, setItem: () => undefined } as unknown as Storage

function gameInGap(): GameSession {
  return createRoomSession({
    movementBindings: { up: ['w'], down: ['s'], left: ['a'], right: ['d'] },
    storage: memoryStorage,
    worldState: createGameWorldState(ROOM_OBJECTS, GAP_ROOM_IDS.guards),
  })
}

function player(session: GameSession): { x: number; y: number; alive: boolean } {
  return session.getWorldState().worldObjects.find((object) => object.id === 'player')!.state as never
}

function runFor(session: GameSession, ms: number): void {
  for (let t = 0; t < ms && session.getWorldState().currentRoomId === GAP_ROOM_IDS.guards; t += SIMULATION_TICK_MS) {
    session.update(SIMULATION_TICK_MS)
  }
}

describe('gap', () => {
  // Level with the doorways, where a player walking in from the room before arrives; the doorway start is the
  // hardest, since the guards are already closing in.
  const startXs = { entrance: 250, doorway: GAP_LAYOUT.left - 60 }

  for (const [where, x] of Object.entries(startXs)) {
    it(`a self-throw from the ${where} outruns the guards and lands on the Exit`, () => {
      const session = gameInGap()
      Object.assign(player(session), { x, y: 365 })
      runFor(session, 700)
      expect(session.submitCommand('acc hacker next').status).toBe('success')
      runFor(session, 3000)
      expect(player(session).alive).toBe(true)
      expect(session.getWorldState().currentRoomId).not.toBe(GAP_ROOM_IDS.guards)
    })
  }

  it('does it at the ordinary throw speed: the guards stand at the edge, at their own speed', () => {
    expect(GAME_MV_CONFIG.mv_speed).toBe(DEFAULT_MV_SPEED)
    const guards = gameInGap().getWorldState().worldObjects.filter((object) => object.id.startsWith('gapguard'))
    expect(guards).toHaveLength(6)
    for (const guard of guards) {
      const state = guard.state as { y: number; speed: number }
      expect([GAP_POST_Y.top, GAP_POST_Y.bottom]).toContain(state.y)
      expect(state.speed).toBe(GAP_GUARD_SPEED)
    }
  })

  it('still stops a player who walks through', () => {
    const session = gameInGap()
    Object.assign(player(session), { x: 250, y: 365 })
    session.keyDown('d')
    for (let t = 0; t < 6000 && player(session).alive && session.getWorldState().currentRoomId === GAP_ROOM_IDS.guards; t += SIMULATION_TICK_MS) {
      session.update(SIMULATION_TICK_MS)
    }
    session.keyUp('d')
    expect(player(session).alive).toBe(false)
  })
})
