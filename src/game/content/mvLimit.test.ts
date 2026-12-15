import { describe, expect, it } from 'vitest'
import { createRoomSession } from './createRoomSession.ts'
import { generateRoomSource } from './roomSerializer.ts'
// import { ROOM_LAYOUT, WORLD_OBJECT_IDS } from './roomConstants.ts'
import { WORLD_OBJECT_IDS } from './roomConstants.ts'
import { createInitialWorldState } from './roomWorldState.ts'
import type { GameSession } from '../application/GameSession.ts'
import { BasicWorldObject } from '../domain/BasicWorldObject.ts'
import { PickUpService } from '../domain/PickUpService.ts'
import { generatePrefabSource } from '../domain/prefabSerializer.ts'
import { SIMULATION_TICK_MS } from '../simulation/TickSimulationEngine.ts'

const bindings = { up: ['w'], down: ['s'], left: ['a'], right: ['d'] }
const memoryStorage = { getItem: () => null, setItem: () => undefined } as unknown as Storage

type Body = { x: number; y: number; vx?: number; alive?: boolean; destroyed?: boolean; mvLimit?: number; weaponId?: string | null; equippedBy?: string | null }

function newSession(allowMouseTarget = false): GameSession {
  return createRoomSession({ movementBindings: bindings, storage: memoryStorage, allowMouseTarget })
}

function body(session: GameSession, id: string): Body {
  return session.getWorldState().worldObjects.find((worldObject) => worldObject.id === id)!.state as unknown as Body
}

function runFor(session: GameSession, ms: number): void {
  for (let frame = 0; frame < Math.round(ms / SIMULATION_TICK_MS); frame++) session.update(SIMULATION_TICK_MS)
}

describe('Weapon destruction and Mv Limit in play', () => {
  it('destroys a dagger when it collides with its acc target (including an enemy)', () => {
    const session = newSession()
    expect(session.submitCommand('acc dagger guard_a').status).toBe('success')
    expect(body(session, WORLD_OBJECT_IDS.dagger).mvLimit).toBe(-1)
    expect(body(session, WORLD_OBJECT_IDS.dagger).destroyed).toBeUndefined() // still in flight

    runFor(session, 2000)

    expect(body(session, WORLD_OBJECT_IDS.dagger)).toMatchObject({ destroyed: true, alive: false })
  })

  it('destroys a dagger on the tick it kills its target', () => {
    const session = newSession()
    const dagger = body(session, WORLD_OBJECT_IDS.dagger)
    const guard = body(session, WORLD_OBJECT_IDS.guard) as Body & { health: number }
    guard.health = 0.1
    dagger.x = guard.x - 200
    dagger.y = guard.y
    expect(session.submitCommand('acc dagger guard_a').status).toBe('success')

    for (let tick = 0; tick < 200 && guard.alive !== false; tick++) runFor(session, SIMULATION_TICK_MS)

    expect(guard.alive).toBe(false)
    expect(dagger.destroyed).toBe(true)
  })

  it('destroys a dagger when it first overlaps a targeted pressure plate, short of its centre', () => {
    const state = createInitialWorldState()
    const room = state.rooms.find((candidate) => candidate.id === state.currentRoomId)!
    const plate = new BasicWorldObject(
      'plate', room.id,
      { name: 'plate', role: 'object', kind: 'plate', colliderTags: [{ class: 'floor' }] }, [],
      { x: 650, y: 600, width: 80, height: 80, alive: true, discovered: true },
    )
    state.worldObjects.push(plate)
    state.rooms[state.rooms.indexOf(room)] = { ...room, objectIds: [...room.objectIds, 'plate'] }
    const session = createRoomSession({ movementBindings: bindings, storage: memoryStorage, worldState: state })
    const dagger = body(session, WORLD_OBJECT_IDS.dagger)
    dagger.x = 400
    dagger.y = 600
    expect(session.submitCommand('acc dagger plate').status).toBe('success')

    runFor(session, 2000)

    expect(dagger.destroyed).toBe(true)
    expect(dagger.x).toBeLessThan(650)
  })

  it('destroys a dagger as soon as its Throw collides with an obstacle, short of the target', () => {
    const session = newSession()
    const dagger = body(session, WORLD_OBJECT_IDS.dagger)
    const boulder = body(session, WORLD_OBJECT_IDS.boulder)
    // The boulder sits between the dagger and the guard.
    dagger.x = 400
    dagger.y = 500
    boulder.x = 700
    boulder.y = 500
    expect(session.submitCommand('acc dagger guard_a').status).toBe('success')

    runFor(session, 3000)

    expect(dagger.destroyed).toBe(true)
    expect(dagger.x).toBeLessThan(boulder.x)
  })

  // Commented out: `acc $mouse` is hidden in game (allowMouseTarget is off by default).
  // it('destroys a dagger when its acc to $mouse arrives with no collision', () => {
  //   const session = newSession()
  //   const dagger = body(session, WORLD_OBJECT_IDS.dagger)
  //   dagger.x = 400
  //   dagger.y = 600
  //   const target = { x: 900, y: 600 }
  //   expect(session.submitCommand('acc dagger $mouse', { mouse: target }).status).toBe('success')
  //   runFor(session, 40)
  //   expect(dagger.destroyed).toBeUndefined()
  //   runFor(session, 2000)
  //   expect(dagger.destroyed).toBe(true)
  //   expect(Math.hypot(dagger.x - target.x, dagger.y - target.y)).toBeLessThan(20)
  // })

  // it('flies out of the room to $mouse and breaks on arrival', () => {
  //   const session = newSession()
  //   const dagger = body(session, WORLD_OBJECT_IDS.dagger)
  //   dagger.x = ROOM_LAYOUT.right - 200
  //   dagger.y = 600
  //   expect(session.submitCommand('acc dagger $mouse', { mouse: { x: ROOM_LAYOUT.right + 400, y: 600 } }).status).toBe('success')
  //   runFor(session, 2000)
  //   expect(dagger.x).toBeGreaterThan(ROOM_LAYOUT.right)
  //   expect(dagger.destroyed).toBe(true)
  // })

  // it('passes through player and non-target enemies, breaking only on arrival', () => {
  //   const session = newSession()
  //   const dagger = body(session, WORLD_OBJECT_IDS.dagger)
  //   const player = body(session, WORLD_OBJECT_IDS.player)
  //   const guard = body(session, WORLD_OBJECT_IDS.guard)
  //   dagger.x = 300
  //   dagger.y = 600
  //   player.x = 500
  //   player.y = 600
  //   player.weaponId = 'occupied'
  //   guard.x = 700
  //   guard.y = 600
  //   expect(session.submitCommand('acc dagger $mouse', { mouse: { x: 950, y: 600 } }).status).toBe('success')

  //   runFor(session, 2000)

  //   expect(dagger.x).toBeGreaterThan(900)
  //   expect(dagger.destroyed).toBe(true)
  // })

  it('destroys an acc-thrown dagger when it hits a wall', () => {
    const state = createInitialWorldState()
    const roomIndex = state.rooms.findIndex((candidate) => candidate.id === state.currentRoomId)
    state.rooms[roomIndex] = { ...state.rooms[roomIndex], walls: [{ x: 800, y: 600, width: 40, height: 300 }] }
    const session = createRoomSession({ movementBindings: bindings, storage: memoryStorage, worldState: state, allowMouseTarget: true })
    const dagger = body(session, WORLD_OBJECT_IDS.dagger)
    dagger.x = 400
    dagger.y = 600
    expect(session.submitCommand('acc dagger $mouse', { mouse: { x: 1000, y: 600 } }).status).toBe('success')

    runFor(session, 2000)

    expect(dagger.destroyed).toBe(true)
    expect(dagger.alive).toBe(false)
  })

  it('passes over floor-tagged objects (pressure plates), breaking only on arrival', () => {
    const state = createInitialWorldState()
    const roomIndex = state.rooms.findIndex((candidate) => candidate.id === state.currentRoomId)
    const room = state.rooms[roomIndex]
    const plate = new BasicWorldObject(
      'plate',
      room.id,
      { name: 'plate', role: 'object', kind: 'plate', colliderTags: [{ class: 'floor' }] },
      [],
      { x: 650, y: 600, width: 80, height: 80, alive: true, discovered: true },
    )
    state.worldObjects.push(plate)
    state.rooms[roomIndex] = { ...room, objectIds: [...room.objectIds, 'plate'] }
    const session = createRoomSession({ movementBindings: bindings, storage: memoryStorage, worldState: state, allowMouseTarget: true })
    const dagger = body(session, WORLD_OBJECT_IDS.dagger)
    dagger.x = 400
    dagger.y = 600
    expect(session.submitCommand('acc dagger $mouse', { mouse: { x: 900, y: 600 } }).status).toBe('success')

    runFor(session, 2000)

    expect(dagger.x).toBeGreaterThan(880)
    expect(dagger.destroyed).toBe(true)
  })

  it('does not destroy a resting (non-acc) dagger when an obstacle collides with it', () => {
    const session = newSession(true)
    const dagger = body(session, WORLD_OBJECT_IDS.dagger)
    const boulder = body(session, WORLD_OBJECT_IDS.boulder)
    dagger.x = 700
    dagger.y = 600
    boulder.x = 400
    boulder.y = 600
    expect(session.submitCommand('acc boulder $mouse', { mouse: { x: 900, y: 600 } }).status).toBe('success')

    runFor(session, 2000)

    expect(dagger.destroyed).toBeUndefined()
    expect(dagger.alive).not.toBe(false)
  })

  it('keeps a held dagger acc-ed to the player', () => {
    const session = newSession()
    const player = body(session, WORLD_OBJECT_IDS.player)
    const dagger = body(session, WORLD_OBJECT_IDS.dagger)
    dagger.x = player.x
    dagger.y = player.y
    runFor(session, 100)
    expect(player.weaponId).toBe(WORLD_OBJECT_IDS.dagger)

    expect(session.submitCommand('acc dagger hacker').status).toBe('success')
    runFor(session, 500)

    expect(dagger.destroyed).not.toBe(true)
    expect(player.weaponId).toBe(WORLD_OBJECT_IDS.dagger)
  })

  it('does not let anyone pick up a destroyed dagger', () => {
    const state = createInitialWorldState()
    const player = state.worldObjects.find((o) => o.id === WORLD_OBJECT_IDS.player)!.state as unknown as Body
    const dagger = state.worldObjects.find((o) => o.id === WORLD_OBJECT_IDS.dagger)!.state as unknown as Body
    dagger.x = player.x
    dagger.y = player.y
    dagger.destroyed = true
    dagger.alive = false

    expect(new PickUpService().pickUp(state, WORLD_OBJECT_IDS.player).status).toBe('nothing-in-reach')
  })
})

describe('Mv Limit in saved sources', () => {
  it('writes mvLimit to room.ts and to the prefab source only when it is set', () => {
    const room = generateRoomSource([
      { id: 'a', role: 'weapon', x: 1, y: 2, displayWidth: 10, displayHeight: 10, mvLimit: 3 },
      { id: 'b', role: 'object', x: 1, y: 2, displayWidth: 10, displayHeight: 10 },
    ])
    expect(room.match(/mvLimit: 3,/g)).toHaveLength(1)

    const prefab = generatePrefabSource([
      { id: 'dagger', name: 'Dagger', role: 'weapon', displayWidth: 1, displayHeight: 1, scaleX: 1, scaleY: 1, mvLimit: 2 },
      { id: 'crate', name: 'Crate', role: 'object', displayWidth: 1, displayHeight: 1, scaleX: 1, scaleY: 1 },
    ])
    expect(prefab).toContain('    mvLimit: 2,')
    expect(prefab.match(/ {4}mvLimit:/g)).toHaveLength(1)
  })
})
