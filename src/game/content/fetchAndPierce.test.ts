import { describe, expect, it } from 'vitest'
import { createRoomSession } from './createRoomSession.ts'
import { createGameWorldState } from './tutorialRooms.ts'
import { ROOM_OBJECTS } from './room.ts'
import {
  FETCH_BOULDER,
  FETCH_PIERCE_IDS,
  FETCH_PLATE,
  PIERCE_DUMMIES,
  PIERCE_AMBUSH_DUMMY,
  PIERCE_DUMMY_HEALTH,
  PIERCE_GUARDS,
} from './fetchAndPierce.ts'
import { PIERCE_DUMMY_DELAY_MS, PIERCE_GUARD_DELAY_MS } from './ambushConstants.ts'
import { isDormant } from '../domain/Dormant.ts'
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

describe('fetch', () => {
  it('shows no hint banner', () => {
    const session = gameIn(FETCH_PIERCE_IDS.fetch)
    expect(session.getWorldState().rooms.find((room) => room.id === FETCH_PIERCE_IDS.fetch)!.hint).toBeUndefined()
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

  it('takes the three dummies in the row down with one dagger thrown at the player, who catches it', () => {
    const session = gameIn(FETCH_PIERCE_IDS.pierce)
    expect(session.submitCommand('acc dagger hacker').status).toBe('success')
    runFor(session, 3000)
    for (const dummy of PIERCE_DUMMIES) {
      expect(body(session, dummy.id).health).toBeLessThanOrEqual(0)
    }
    expect(body(session, 'piercedagger').equippedBy).toBe('player')
    // The dummy that then appears behind the player still holds the Exit shut.
    expect(exitOpen(session)).toBe(false)
  })

  it('leaves the Exit shut when aimed at a dummy, which brings no fourth dummy out', () => {
    const far = gameIn(FETCH_PIERCE_IDS.pierce)
    far.submitCommand('acc dagger dummy1')
    runFor(far, 3000)
    for (const dummy of PIERCE_DUMMIES) expect(body(far, dummy.id).health).toBeLessThanOrEqual(0)
    expect(exitOpen(far)).toBe(false)

    const near = gameIn(FETCH_PIERCE_IDS.pierce)
    near.submitCommand('acc dagger dummy3')
    runFor(near, 3000)
    expect(body(near, 'piercedummy1').health).toBe(PIERCE_DUMMY_HEALTH)
    expect(exitOpen(near)).toBe(false)
  })

  const dormant = (session: GameSession, id: string) =>
    isDormant(session.getWorldState().worldObjects.find((object) => object.id === id)!)
  const guardIds = PIERCE_GUARDS.map(({ id }) => id)
  /** Throws the dagger at the hacker and runs until they catch it. */
  function catchDagger(session: GameSession): void {
    session.submitCommand('acc dagger hacker')
    const holder = () => (body(session, 'piercedagger') as unknown as { equippedBy: string | null }).equippedBy
    for (let t = 0; t < 5000 && holder() !== 'player'; t += SIMULATION_TICK_MS) session.update(SIMULATION_TICK_MS)
    expect(holder()).toBe('player')
  }

  it('springs nothing when the dagger is thrown at a dummy', () => {
    const session = gameIn(FETCH_PIERCE_IDS.pierce)
    session.submitCommand('acc dagger dummy1')
    runFor(session, PIERCE_DUMMY_DELAY_MS + PIERCE_GUARD_DELAY_MS + 3000)
    for (const id of [PIERCE_AMBUSH_DUMMY.id, ...guardIds]) expect(dormant(session, id)).toBe(true)
  })

  it('puts a dummy behind the hacker after they catch the dagger, then the guards in their row', () => {
    const session = gameIn(FETCH_PIERCE_IDS.pierce)
    catchDagger(session)
    expect(dormant(session, PIERCE_AMBUSH_DUMMY.id)).toBe(true)
    runFor(session, PIERCE_DUMMY_DELAY_MS + 2 * SIMULATION_TICK_MS)
    const player = body(session, 'player')
    const dummy = body(session, PIERCE_AMBUSH_DUMMY.id)
    expect(dormant(session, PIERCE_AMBUSH_DUMMY.id)).toBe(false)
    expect(dummy.x).toBeLessThan(player.x)
    expect(dummy.y).toBe(player.y)

    runFor(session, PIERCE_GUARD_DELAY_MS - 100)
    for (const id of guardIds) expect(dormant(session, id)).toBe(true)
    runFor(session, 200)
    for (const { id, x, y } of PIERCE_GUARDS) {
      expect(dormant(session, id)).toBe(false)
      // They have only just set off.
      expect(Math.hypot(body(session, id).x - x, body(session, id).y - y)).toBeLessThan(body(session, id).speed * 0.2)
    }
  })

  it('sends the guards after the player at once, wherever the player stands', () => {
    const session = gameIn(FETCH_PIERCE_IDS.pierce)
    catchDagger(session)
    runFor(session, PIERCE_DUMMY_DELAY_MS + PIERCE_GUARD_DELAY_MS + 100)
    const distance = (id: string) =>
      Math.hypot(body(session, id).x - body(session, 'player').x, body(session, id).y - body(session, 'player').y)
    const before = guardIds.map(distance)
    runFor(session, 1000)
    guardIds.forEach((id, index) => expect(distance(id)).toBeLessThan(before[index]))
  })

  it('takes all three guards down with one dagger thrown along their row', () => {
    const session = gameIn(FETCH_PIERCE_IDS.pierce)
    catchDagger(session)
    runFor(session, PIERCE_DUMMY_DELAY_MS + PIERCE_GUARD_DELAY_MS + 100)
    walkTo(session, 420, body(session, 'pierceguard2').y)
    expect(session.submitCommand('acc dagger guard_c').status).toBe('success')
    runFor(session, 3000)
    for (const id of guardIds) expect(body(session, id).health).toBeLessThanOrEqual(0)
  })

  it('opens the Exit once the dummy behind the hacker is stabbed', () => {
    const session = gameIn(FETCH_PIERCE_IDS.pierce)
    catchDagger(session)
    runFor(session, PIERCE_DUMMY_DELAY_MS + 100)
    session.attack()
    runFor(session, 500)
    expect(body(session, PIERCE_AMBUSH_DUMMY.id).health).toBeLessThanOrEqual(0)
    expect(exitOpen(session)).toBe(true)
  })
})
