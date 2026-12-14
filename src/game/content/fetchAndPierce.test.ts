import { describe, expect, it } from 'vitest'
import { createRoomSession } from './createRoomSession.ts'
import { createGameWorldState } from './tutorialRooms.ts'
import { ROOM_OBJECTS } from './room.ts'
import { TUTORIAL_ROOM_IDS } from './tutorialRoomIds.ts'
import { HOME_AREA_IDS } from './homeArea.ts'
import {
  FETCH_BOULDER,
  FETCH_HINT,
  FETCH_PIERCE_IDS,
  FETCH_PLATE,
  PIERCE_DUMMIES,
  PIERCE_DUMMY_HEALTH,
} from './fetchAndPierce.ts'
import type { GameSession } from '../application/GameSession.ts'
import { isExitOpen } from '../domain/RoomTravel.ts'
import { SIMULATION_TICK_MS } from '../simulation/TickSimulationEngine.ts'

const bindings = { up: ['w'], down: ['s'], left: ['a'], right: ['d'] }
const memoryStorage = { getItem: () => null, setItem: () => undefined } as unknown as Storage

function gameIn(roomId: string): GameSession {
  return createRoomSession({ movementBindings: bindings, storage: memoryStorage, worldState: createGameWorldState(ROOM_OBJECTS, roomId) })
}

function body(session: GameSession, id: string): Record<string, number & unknown> {
  return session.getWorldState().worldObjects.find((object) => object.id === id)!.state as never
}

function runFor(session: GameSession, ms: number): void {
  for (let t = 0; t < ms; t += SIMULATION_TICK_MS) session.update(SIMULATION_TICK_MS)
}

function walkTo(session: GameSession, x: number, y: number): void {
  const player = body(session, 'player')
  for (let frame = 0; frame < 600; frame++) {
    const dx = x - player.x
    const dy = y - player.y
    if (Math.hypot(dx, dy) < 12) break
    for (const [key, on] of [['d', dx > 6], ['a', dx < -6], ['s', dy > 6], ['w', dy < -6]] as const) {
      if (on) session.keyDown(key)
      else session.keyUp(key)
    }
    session.update(SIMULATION_TICK_MS)
  }
  for (const key of ['w', 'a', 's', 'd']) session.keyUp(key)
}

function exitOpen(session: GameSession): boolean {
  const state = session.getWorldState()
  const room = state.rooms.find((candidate) => candidate.id === state.currentRoomId)!
  return isExitOpen(state, room, room.exits[0])
}

describe('fetch and pierce', () => {
  it('come after tutorial2 and lead into storage', () => {
    const state = createGameWorldState()
    const exitOf = (id: string) => state.rooms.find((room) => room.id === id)!.exits[0].targetRoomId
    expect(exitOf(TUTORIAL_ROOM_IDS.throw)).toBe(FETCH_PIERCE_IDS.fetch)
    expect(exitOf(FETCH_PIERCE_IDS.fetch)).toBe(FETCH_PIERCE_IDS.pierce)
    expect(exitOf(FETCH_PIERCE_IDS.pierce)).toBe(HOME_AREA_IDS.storage)
  })
})

describe('fetch', () => {
  it('hints at throwing the boulder at yourself', () => {
    const session = gameIn(FETCH_PIERCE_IDS.fetch)
    expect(session.getWorldState().rooms.find((room) => room.id === FETCH_PIERCE_IDS.fetch)!.hint).toBe(FETCH_HINT)
    expect(FETCH_HINT).toContain('acc boulder hacker')
  })

  it('does not let the player push the boulder by walking into it', () => {
    const session = gameIn(FETCH_PIERCE_IDS.fetch)
    walkTo(session, 1300, 400)
    walkTo(session, 1380, FETCH_BOULDER.y)
    expect({ x: body(session, FETCH_BOULDER.id).x, y: body(session, FETCH_BOULDER.id).y }).toEqual({ x: FETCH_BOULDER.x, y: FETCH_BOULDER.y })
  })

  // it('stops a boulder thrown straight at the plate at the wall', () => {
  //   const session = gameIn(FETCH_PIERCE_IDS.fetch)
  //   expect(session.submitCommand('acc boulder plate').status).toBe('success')
  //   runFor(session, 3000)
  //   expect(body(session, FETCH_BOULDER.id).x).toBeGreaterThan(960)
  //   expect(exitOpen(session)).toBe(false)
  // })

  it('brings the boulder through the gap to the player, and from there onto the plate', () => {
    const session = gameIn(FETCH_PIERCE_IDS.fetch)
    walkTo(session, 930, 600)
    expect(session.submitCommand('acc boulder hacker').status).toBe('success')
    runFor(session, 2500)
    expect(body(session, FETCH_BOULDER.id).x).toBeLessThan(900)
    expect(body(session, 'player').health).toBe(body(session, 'player').maxHealth)
    walkTo(session, 700, 420)
    expect(session.submitCommand('acc boulder plate').status).toBe('success')
    runFor(session, 2500)
    expect(Math.hypot(body(session, FETCH_BOULDER.id).x - FETCH_PLATE.x, body(session, FETCH_BOULDER.id).y - FETCH_PLATE.y)).toBeLessThan(30)
    expect(exitOpen(session)).toBe(true)
  })
})

describe('pierce', () => {
  it('has no hint: its layout teaches it', () => {
    const state = createGameWorldState(ROOM_OBJECTS, FETCH_PIERCE_IDS.pierce)
    expect(state.rooms.find((room) => room.id === FETCH_PIERCE_IDS.pierce)?.hint).toBeUndefined()
  })

  it('takes all three dummies down with one dagger thrown at the player, who catches it', () => {
    const session = gameIn(FETCH_PIERCE_IDS.pierce)
    expect(session.submitCommand('acc dagger hacker').status).toBe('success')
    runFor(session, 3000)
    for (const dummy of PIERCE_DUMMIES) {
      expect(body(session, dummy.id).health).toBeLessThanOrEqual(0)
    }
    expect(body(session, 'piercedagger').equippedBy).toBe('player')
    expect(exitOpen(session)).toBe(true)
  })

  it('also works aimed at the dummy furthest from the dagger, but not at the nearest', () => {
    const far = gameIn(FETCH_PIERCE_IDS.pierce)
    far.submitCommand('acc dagger dummy1')
    runFor(far, 3000)
    expect(exitOpen(far)).toBe(true)

    const near = gameIn(FETCH_PIERCE_IDS.pierce)
    near.submitCommand('acc dagger dummy3')
    runFor(near, 3000)
    expect(body(near, 'piercedummy1').health).toBe(PIERCE_DUMMY_HEALTH)
    expect(exitOpen(near)).toBe(false)
  })
})
