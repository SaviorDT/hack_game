import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createRoomSession } from './createRoomSession.ts'
import { createGameWorldState } from './tutorialRooms.ts'
import { ROOM_OBJECTS } from './room.ts'
import { HOME_AREA_IDS } from './homeArea.ts'
import {
  NEST_DAGGER_ID,
  NEST_DAGGER_POSITION,
  NEST_HINT,
  NEST_PLATE_ID,
  NEST_PLATE_POSITION,
  NEST_RATS,
  REFLECT_ARCHERS,
  REFLECT_PILLARS,
  SWARM_DUMMY_HEALTH,
  SWARM_HINT,
  SWARM_ROWS,
  WILDCARD_ROOM_IDS,
  swarmDummyId,
  swarmKnifeId,
} from './wildcardRooms.ts'
import { ARCHER_CONFIG } from './archerConstants.ts'
import type { GameSession } from '../application/GameSession.ts'
import type { WorldObject } from '../domain/WorldObject.ts'
import { isExitOpen } from '../domain/RoomTravel.ts'
import { getRoomDirectoryEntries } from '../commands/RoomDirectory.ts'
import { SIMULATION_TICK_MS } from '../simulation/TickSimulationEngine.ts'

const bindings = { up: ['w'], down: ['s'], left: ['a'], right: ['d'] }
const memoryStorage = { getItem: () => null, setItem: () => undefined } as unknown as Storage

function gameIn(roomId: string): GameSession {
  return createRoomSession({ movementBindings: bindings, storage: memoryStorage, worldState: createGameWorldState(ROOM_OBJECTS, roomId) })
}

// Loose typing: tests read and set numbers, flags and ids on object state.
function body(session: GameSession, id: string): Record<string, any> {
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

function flyingArrows(session: GameSession): WorldObject[] {
  return session.getWorldState().worldObjects.filter(
    (object) => object.metadata.kind === 'arrow' && object.roomId === session.getWorldState().currentRoomId && body(session, object.id).alive,
  )
}

/** Steps until an archer has loosed an arrow (or the time runs out). */
function untilAnArrowFlies(session: GameSession, ms = 5000): WorldObject[] {
  for (let t = 0; t < ms && flyingArrows(session).length === 0; t += SIMULATION_TICK_MS) session.update(SIMULATION_TICK_MS)
  return flyingArrows(session)
}

describe('swarm', () => {
  it('hints at the Wildcard and holds three knives, each behind a dummy', () => {
    const session = gameIn(WILDCARD_ROOM_IDS.swarm)
    const room = session.getWorldState().rooms.find((candidate) => candidate.id === WILDCARD_ROOM_IDS.swarm)!
    expect(room.hint).toBe(SWARM_HINT)
    SWARM_ROWS.forEach((y, index) => {
      expect(session.getWorldState().worldObjects.find((o) => o.id === swarmKnifeId(index))!.metadata.name).toBe(`knife${index + 1}`)
      expect(body(session, swarmDummyId(index))).toMatchObject({ y, health: SWARM_DUMMY_HEALTH })
      expect(body(session, swarmDummyId(index)).x).toBeLessThan(body(session, swarmKnifeId(index)).x)
    })
    expect(exitOpen(session)).toBe(false)
  })

  it('opens once one Wildcard throw has pulled every knife through its dummy', () => {
    const session = gameIn(WILDCARD_ROOM_IDS.swarm)
    const result = session.submitCommand('acc knife* hacker')
    expect(result.status).toBe('success')
    runFor(session, 3000)
    SWARM_ROWS.forEach((_, index) => expect(body(session, swarmDummyId(index)).alive).toBe(false))
    expect(body(session, 'player').health).toBe(body(session, 'player').maxHealth)
    expect(exitOpen(session)).toBe(true)
  })

  it('takes one command per knife without the Wildcard', () => {
    const session = gameIn(WILDCARD_ROOM_IDS.swarm)
    expect(session.submitCommand('acc knife1 hacker').status).toBe('success')
    runFor(session, 3000)
    expect(body(session, swarmDummyId(0)).alive).toBe(false)
    expect(SWARM_ROWS.filter((_, index) => body(session, swarmDummyId(index)).alive !== false).length).toBeGreaterThan(0)
    expect(exitOpen(session)).toBe(false)
  })
})

/** A small deterministic generator, so the rats scurry the same way every run. */
function seededRandom(seed: number): () => number {
  let value = seed
  return () => {
    value = (value * 1664525 + 1013904223) % 4294967296
    return value / 4294967296
  }
}

/** Game time the player takes to type `acc dagger a`: about 2 s of real time at Command Mode's quarter speed. */
const TYPING_GAME_MS = 500

describe('nest', () => {
  beforeEach(() => {
    vi.spyOn(Math, 'random').mockImplementation(seededRandom(7))
  })
  afterEach(() => {
    vi.restoreAllMocks()
  })

  const ratsAlive = (session: GameSession) => NEST_RATS.filter(({ id }) => body(session, id).alive).length
  const anyRatThrown = (session: GameSession) => NEST_RATS.some(({ id }) => body(session, id).thrown)

  /** Picks up the dagger, throws every rat onto `a`, waits for the pile to land and the command to be typed. */
  function herdTheRats(session: GameSession): void {
    walkTo(session, NEST_DAGGER_POSITION.x, NEST_DAGGER_POSITION.y)
    expect(body(session, NEST_DAGGER_ID).equippedBy).toBe('player')
    expect(session.submitCommand('acc rat* A').status).toBe('success')
    for (let t = 0; t < 3000 && anyRatThrown(session); t += SIMULATION_TICK_MS) session.update(SIMULATION_TICK_MS)
    expect(anyRatThrown(session)).toBe(false)
    // Typing the next command takes a moment, even in Command Mode's slowed time.
    runFor(session, TYPING_GAME_MS)
  }

  it('hints at the combo and holds six rats, a plate named a and one dagger', () => {
    const session = gameIn(WILDCARD_ROOM_IDS.nest)
    const state = session.getWorldState()
    const room = state.rooms.find((candidate) => candidate.id === WILDCARD_ROOM_IDS.nest)!
    expect(room.hint).toBe(NEST_HINT)
    const rats = state.worldObjects.filter((o) => o.roomId === room.id && o.metadata.kind === 'rat')
    expect(rats.map((o) => o.metadata.name)).toEqual(NEST_RATS.map(({ name }) => name))
    expect(state.worldObjects.find((o) => o.id === NEST_PLATE_ID)!.metadata).toMatchObject({ name: 'a', kind: 'plate' })
    expect(state.worldObjects.filter((o) => o.roomId === room.id && o.metadata.role === 'weapon')).toHaveLength(1)
    expect(exitOpen(session)).toBe(false)
  })

  it('comes after swarm and leads on to reflect', () => {
    const state = gameIn(WILDCARD_ROOM_IDS.nest).getWorldState()
    const exitOf = (roomId: string) => state.rooms.find((candidate) => candidate.id === roomId)!.exits[0].targetRoomId
    expect(exitOf(WILDCARD_ROOM_IDS.swarm)).toBe(WILDCARD_ROOM_IDS.nest)
    expect(exitOf(WILDCARD_ROOM_IDS.nest)).toBe(WILDCARD_ROOM_IDS.reflect)
  })

  it('keeps the rats scurrying about while the player stays away', () => {
    const session = gameIn(WILDCARD_ROOM_IDS.nest)
    const start = NEST_RATS.map(({ id }) => ({ x: body(session, id).x, y: body(session, id).y }))
    runFor(session, 3000)
    const moved = NEST_RATS.filter(({ id }, index) => Math.hypot(body(session, id).x - start[index].x, body(session, id).y - start[index].y) > 50)
    expect(moved.length).toBeGreaterThan(NEST_RATS.length / 2)
    expect(body(session, 'player').health).toBe(body(session, 'player').maxHealth)
  })

  it('opens once acc rat* a has piled the rats on the plate and acc dagger a has gone through them', () => {
    const session = gameIn(WILDCARD_ROOM_IDS.nest)
    herdTheRats(session)
    // The rats pile up against each other on the player's side of the plate, in the dagger's way.
    for (const { id } of NEST_RATS) {
      expect(body(session, id).x).toBeGreaterThan(body(session, 'player').x)
      expect(body(session, id).x).toBeLessThan(NEST_PLATE_POSITION.x + body(session, id).width)
    }
    expect(session.submitCommand('acc dagger a').status).toBe('success')
    runFor(session, 2000)
    expect(ratsAlive(session)).toBe(0)
    expect(exitOpen(session)).toBe(true)
  })

  it('does not clear the room with the dagger alone', () => {
    const session = gameIn(WILDCARD_ROOM_IDS.nest)
    walkTo(session, NEST_DAGGER_POSITION.x, NEST_DAGGER_POSITION.y)
    expect(session.submitCommand('acc dagger a').status).toBe('success')
    runFor(session, 2000)
    expect(ratsAlive(session)).toBeGreaterThan(0)
    expect(exitOpen(session)).toBe(false)
  })
})

describe('arrows and acc', () => {
  it('keeps an arrow out of the listing until it flies, then lists it by name', () => {
    const session = gameIn(WILDCARD_ROOM_IDS.reflect)
    const state = () => session.getWorldState()
    const room = () => state().rooms.find((candidate) => candidate.id === WILDCARD_ROOM_IDS.reflect)!
    expect(getRoomDirectoryEntries(state(), room(), true).some((entry) => entry.startsWith('arrow'))).toBe(false)
    walkTo(session, 500, 390)
    const [arrow] = untilAnArrowFlies(session)
    expect(arrow.metadata.name).toMatch(/^arrow\d+$/)
    expect(getRoomDirectoryEntries(state(), room(), true)).toContain(arrow.metadata.name)
  })

  it('sends a flying arrow back: it hurts its own archer, not the player, and is gone after', () => {
    const session = gameIn(WILDCARD_ROOM_IDS.reflect)
    // Only archer1 shoots, so every arrow in the air is the one sent back.
    body(session, 'reflectarcher2').passive = true
    body(session, 'reflectarcher3').passive = true
    walkTo(session, 500, 390)
    const [arrow] = untilAnArrowFlies(session)
    const shooter = REFLECT_ARCHERS.find(({ id }) => body(session, arrow.id).shooterId === id)!
    expect(session.submitCommand(`acc ${arrow.metadata.name} ${shooter.name}`).status).toBe('success')
    const playerHealth = body(session, 'player').health
    for (let t = 0; t < 2000 && body(session, shooter.id).health === 100; t += SIMULATION_TICK_MS) session.update(SIMULATION_TICK_MS)
    expect(body(session, shooter.id).health).toBe(100 - ARCHER_CONFIG.arrowDamage)
    // Landed, it is Destroyed: neither drawn nor named until its archer looses it again.
    expect(body(session, arrow.id)).toMatchObject({ alive: false, destroyed: true })
    expect(body(session, 'player').health).toBe(playerHealth)
  })

  it('stops a thrown arrow at the first Character in its way', () => {
    const session = gameIn(WILDCARD_ROOM_IDS.reflect)
    walkTo(session, 500, 390)
    untilAnArrowFlies(session)
    // archer1 stands in front of the Exit: arrows thrown at the Exit beyond it strike archer1 first.
    expect(session.submitCommand('acc arrow* gate').status).toBe('success')
    runFor(session, 2000)
    expect(body(session, 'reflectarcher1').health).toBeLessThan(100)
    expect(flyingArrows(session).filter((arrow) => body(session, arrow.id).redirected)).toHaveLength(0)
  })
})

describe('reflect', () => {
  it('holds three archers and no weapon, with no hint', () => {
    const session = gameIn(WILDCARD_ROOM_IDS.reflect)
    const room = session.getWorldState().rooms.find((candidate) => candidate.id === WILDCARD_ROOM_IDS.reflect)!
    expect(room.hint).toBeUndefined() // the arrows' own labels give it away
    expect(session.getWorldState().worldObjects.filter((o) => o.roomId === room.id && o.metadata.role === 'weapon')).toHaveLength(0)
    expect(REFLECT_ARCHERS.map(({ id }) => body(session, id).alive)).toEqual([true, true, true])
    expect(room.walls).toHaveLength(REFLECT_PILLARS.length)
  })

  it('brings archer1 into range a few steps in, and the other two only further across', () => {
    const session = gameIn(WILDCARD_ROOM_IDS.reflect)
    const inRange = (x: number) => REFLECT_ARCHERS.filter((archer) => Math.hypot(archer.x - x, archer.y - 390) <= ARCHER_CONFIG.rangePx).map(({ name }) => name)
    expect(inRange(body(session, 'player').x)).toEqual([])
    expect(inRange(350)).toEqual(['archer1'])
    expect(inRange(500)).toEqual(['archer1', 'archer2', 'archer3'])
  })

  it('leaves the entrance out of every archer\'s range', () => {
    const session = gameIn(WILDCARD_ROOM_IDS.reflect)
    runFor(session, 4000)
    expect(flyingArrows(session)).toHaveLength(0)
    expect(body(session, 'player').health).toBe(body(session, 'player').maxHealth)
  })

  it('gives cover: behind the middle pillar, archer1\'s arrows hit the stone', () => {
    const session = gameIn(WILDCARD_ROOM_IDS.reflect)
    body(session, 'reflectarcher2').passive = true
    body(session, 'reflectarcher3').passive = true
    walkTo(session, 820, 390)
    runFor(session, 4000)
    expect(body(session, 'player').health).toBe(body(session, 'player').maxHealth)
  })

  it('opens once every archer has fallen to the arrows sent back at it', () => {
    const session = gameIn(WILDCARD_ROOM_IDS.reflect)
    walkTo(session, 500, 390)
    for (let t = 0; t < 30000 && REFLECT_ARCHERS.some(({ id }) => body(session, id).alive); t += SIMULATION_TICK_MS) {
      const target = REFLECT_ARCHERS.find(({ id }) => body(session, id).alive)!
      if (flyingArrows(session).some((arrow) => !body(session, arrow.id).redirected)) {
        expect(session.submitCommand(`acc arrow* ${target.name}`).status).toBe('success')
      }
      session.update(SIMULATION_TICK_MS)
    }
    expect(REFLECT_ARCHERS.map(({ id }) => body(session, id).alive)).toEqual([false, false, false])
    expect(body(session, 'player').alive).toBe(true)
    expect(exitOpen(session)).toBe(true)
    // Around the middle pillar, then straight to the Exit.
    for (const [x, y] of [[700, 300], [1000, 300], [1000, 390], [1770, 365]]) walkTo(session, x, y)
    expect(session.getWorldState().currentRoomId).toBe(HOME_AREA_IDS.gate)
  })
})
