import { describe, expect, it } from 'vitest'
import { createInitialWorldState, createRoomObjects } from '../content/roomWorldState.ts'
import { dagger as weaponPiece, targetDummy } from '../content/roomPieces.ts'
import { ROOM_IDS, WORLD_OBJECT_IDS } from '../content/roomConstants.ts'
import { colliderTagsOf, WEAPON_IMPACT_DAMAGE } from '../domain/ColliderTag.ts'
import { getMutableWorldObjectState } from '../domain/WorldObjectState.ts'
import { ContactResolver, IMPACT_COOLDOWN_MS } from './ContactResolver.ts'
import { SIMULATION_TICK_MS, TickSimulationEngine } from './TickSimulationEngine.ts'
import { ROOM_PROCESSES } from './room/RoomProcesses.ts'

type Body = {
  x: number
  y: number
  vx?: number
  vy?: number
  health?: number
  alive?: boolean
  discovered?: boolean
  thrown?: { targetX: number; targetY: number; targetObjectId?: string | null } | null
  [key: string]: unknown
}

const cooldownTicks = Math.ceil(IMPACT_COOLDOWN_MS / SIMULATION_TICK_MS)
const HIT = WEAPON_IMPACT_DAMAGE

function setup() {
  const state = createInitialWorldState()
  const body = (id: string) =>
    getMutableWorldObjectState(state.worldObjects.find((o) => o.id === id)!) as unknown as Body
  const dagger = body(WORLD_OBJECT_IDS.dagger)
  const guard = body(WORLD_OBJECT_IDS.guard)
  // Park the dagger on the guard, with nothing else nearby
  dagger.x = guard.x
  dagger.y = guard.y
  return { state, body, dagger, guard, resolver: new ContactResolver() }
}

function fly(dagger: Body, speed: number): void {
  dagger.vx = speed
  dagger.vy = 0
  dagger.thrown = { targetX: 1700, targetY: dagger.y, targetObjectId: null }
}

describe('Collider Tags', () => {
  it('gives weapons a weapon tag with a fixed Impact Damage and characters a character tag', () => {
    const { state } = setup()
    const tagsOf = (id: string) => colliderTagsOf(state.worldObjects.find((o) => o.id === id)!)
    expect(tagsOf(WORLD_OBJECT_IDS.dagger)).toEqual([{ class: 'weapon', impactDamage: WEAPON_IMPACT_DAMAGE }])
    expect(WEAPON_IMPACT_DAMAGE).toBeGreaterThan(0)
    expect(tagsOf(WORLD_OBJECT_IDS.player)).toEqual([{ class: 'character' }])
    expect(tagsOf(WORLD_OBJECT_IDS.guard)).toEqual([{ class: 'character' }])
  })

  it('gives the boulder an obstacle tag, which hurts nobody', () => {
    const { state, body, guard, resolver } = setup()
    const startHealth = guard.health
    const boulderObj = state.worldObjects.find((o) => o.id === WORLD_OBJECT_IDS.boulder)!
    expect(colliderTagsOf(boulderObj)).toEqual([{ class: 'obstacle' }])

    const boulder = body(WORLD_OBJECT_IDS.boulder)
    boulder.x = guard.x
    boulder.y = guard.y
    boulder.vx = 500
    boulder.vy = 0
    boulder.thrown = { targetX: 1700, targetY: guard.y, targetObjectId: null }
    resolver.resolve(state)
    expect(guard.health).toBe(startHealth)
  })
})

describe('ContactResolver: thrown weapon touching a character', () => {
  it('deals the weapon its fixed Impact Damage', () => {
    const { state, dagger, guard, resolver } = setup()
    guard.health = 100
    fly(dagger, 300)
    resolver.resolve(state)
    expect(guard.health).toBeCloseTo(100 - HIT, 9)
  })

  it.each([0, 50, 300, 2000])('deals the same damage whatever the weapon speed (%i px/s)', (speed) => {
    const { state, dagger, guard, resolver } = setup()
    guard.health = 100
    fly(dagger, speed)
    resolver.resolve(state)
    expect(guard.health).toBeCloseTo(100 - HIT, 9)
  })

  it('keeps fractional health', () => {
    const { state, dagger, guard, resolver } = setup()
    guard.health = HIT + 0.25
    fly(dagger, 300)
    resolver.resolve(state)
    expect(guard.health).toBeCloseTo(0.25, 9)
    expect(guard.alive).not.toBe(false)
  })

  it('hurts a character only once within the Impact Cooldown, even in one Throw', () => {
    const { state, dagger, guard, resolver } = setup()
    guard.health = 100
    fly(dagger, 300)
    resolver.resolve(state)
    state.simulationTick += cooldownTicks - 1
    resolver.resolve(state)
    expect(guard.health).toBeCloseTo(100 - HIT, 9)
  })

  it('hurts the same character again in the same Throw once the Impact Cooldown has passed', () => {
    const { state, dagger, guard, resolver } = setup()
    guard.health = 100
    fly(dagger, 300)
    resolver.resolve(state)
    state.simulationTick += cooldownTicks
    resolver.resolve(state)
    expect(guard.health).toBeCloseTo(100 - 2 * HIT, 9)
  })

  it('does not reset the Impact Cooldown when thrown again', () => {
    const { state, dagger, guard, resolver } = setup()
    guard.health = 100
    fly(dagger, 300)
    resolver.resolve(state)
    fly(dagger, 300)
    resolver.resolve(state)
    expect(guard.health).toBeCloseTo(100 - HIT, 9)
  })

  it('lets another weapon hurt the same character within the Impact Cooldown', () => {
    const { state, dagger, guard, resolver } = setup()
    const [second] = createRoomObjects([weaponPiece('dagger2', dagger.x, dagger.y)], ROOM_IDS.main)
    state.worldObjects.push(second)
    guard.health = 100
    fly(dagger, 300)
    fly(getMutableWorldObjectState(second) as unknown as Body, 300)
    resolver.resolve(state)
    state.simulationTick += 1
    resolver.resolve(state)
    expect(guard.health).toBeCloseTo(100 - 2 * HIT, 9)
  })

  it('starts no cooldown for a touch that does no damage', () => {
    const { state, dagger, guard, resolver } = setup()
    const daggerObject = state.worldObjects.find((o) => o.id === WORLD_OBJECT_IDS.dagger)!
    const metadata = daggerObject.metadata as Record<string, unknown>
    guard.health = 100
    metadata.colliderTags = [{ class: 'weapon', impactDamage: 0 }]
    fly(dagger, 300)
    resolver.resolve(state)
    expect(guard.health).toBe(100)
    metadata.colliderTags = [{ class: 'weapon', impactDamage: HIT }]
    resolver.resolve(state)
    expect(guard.health).toBeCloseTo(100 - HIT, 9)
  })

  it('records damageSequence and knocks back a character away from the flying weapon', () => {
    const { state, dagger, guard, resolver } = setup()
    guard.health = 100
    dagger.x = guard.x - 10
    fly(dagger, 300)
    resolver.resolve(state)
    expect(guard.damageSequence).toBe(1)
    expect(guard.vx as number).toBeGreaterThan(0)
  })

  it('is a trigger: the weapon keeps flying and nothing but Health changes', () => {
    const { state, dagger, guard, resolver } = setup()
    guard.health = 100
    guard.discovered = false
    fly(dagger, 300)
    const x = dagger.x
    resolver.resolve(state)
    expect(dagger.vx).toBe(300)
    expect(dagger.x).toBe(x)
    expect(dagger.thrown).not.toBeNull()
    expect(guard.discovered).toBe(false)
  })

  it('does nothing for a weapon that is not in flight', () => {
    const { state, guard, resolver } = setup()
    guard.health = 100
    resolver.resolve(state)
    expect(guard.health).toBe(100)
  })

  it('does nothing without overlap', () => {
    const { state, dagger, guard, resolver } = setup()
    guard.health = 100
    dagger.x = 200
    dagger.y = 700
    fly(dagger, 300)
    resolver.resolve(state)
    expect(guard.health).toBe(100)
  })

  it('does not hurt defeated characters and marks the defeat at zero Health', () => {
    const { state, dagger, guard, resolver } = setup()
    guard.health = HIT / 2
    fly(dagger, 300)
    resolver.resolve(state)
    expect(guard.health).toBe(0)
    expect(guard.alive).toBe(false)
  })

  it('ends the game when the Player Character is defeated by a thrown weapon', () => {
    const { state, body, dagger, resolver } = setup()
    const player = body(WORLD_OBJECT_IDS.player)
    player.health = HIT / 2
    dagger.x = player.x
    dagger.y = player.y
    fly(dagger, 300)
    resolver.resolve(state)
    expect(player.alive).toBe(false)
    expect(state.outcome).toBe('game-over')
  })

  it('a thrown character (no weapon tag) hurts nobody', () => {
    const { state, body, guard, resolver } = setup()
    const player = body(WORLD_OBJECT_IDS.player)
    guard.health = 100
    player.x = guard.x
    player.y = guard.y
    player.vx = 300
    player.thrown = { targetX: 1700, targetY: player.y, targetObjectId: null }
    resolver.resolve(state)
    expect(guard.health).toBe(100)
  })
})

describe('tick order: move, contacts, then velocity update', () => {
  it('damages a guard on the path by the fixed Impact Damage, once, via a Throw', () => {
    const state = createInitialWorldState()
    const body = (id: string) =>
      getMutableWorldObjectState(state.worldObjects.find((o) => o.id === id)!) as unknown as Body
    const dagger = body(WORLD_OBJECT_IDS.dagger)
    const guard = body(WORLD_OBJECT_IDS.guard)
    const player = body(WORLD_OBJECT_IDS.player)
    // Keep the guard idle and the player away from the line of flight
    player.x = 150
    player.y = 150
    // Start clear of the boulder (centred at x = 800) so the dagger flies straight at the guard
    dagger.x = 1000
    dagger.y = guard.y
    guard.health = 100
    dagger.thrown = { targetX: 1700, targetY: guard.y, targetObjectId: null }

    const engine = new TickSimulationEngine(ROOM_PROCESSES)
    for (let i = 0; i < 600 && guard.health === 100; i++) {
      engine.advance(state, SIMULATION_TICK_MS)
    }
    expect(guard.health).toBeCloseTo(100 - HIT, 9)

    const afterHit = guard.health
    for (let i = 0; i < 60; i++) engine.advance(state, SIMULATION_TICK_MS)
    expect(guard.health).toBe(afterHit)
  })
})

describe('engine without a contact resolver', () => {
  it('lets a thrown dagger fly through a guard without hurting it', () => {
    const state = createInitialWorldState()
    const body = (id: string) =>
      getMutableWorldObjectState(state.worldObjects.find((o) => o.id === id)!) as unknown as Body
    const dagger = body(WORLD_OBJECT_IDS.dagger)
    const guard = body(WORLD_OBJECT_IDS.guard)
    dagger.x = guard.x
    dagger.y = guard.y
    dagger.vx = 500
    dagger.vy = 0
    dagger.thrown = { targetX: 1700, targetY: guard.y, targetObjectId: null }

    const startHealth = guard.health
    const engine = new TickSimulationEngine(ROOM_PROCESSES, undefined, undefined, { contactResolver: null })
    engine.advance(state, SIMULATION_TICK_MS * 3)
    expect(guard.health).toBe(startHealth)
  })
})

describe('ContactResolver: thrown weapon touching a Target Dummy', () => {
  /** Enough to live through two hits, so repeated Impact Damage can be counted. */
  const DUMMY_HEALTH = 3 * HIT

  function setupTarget() {
    const { state, dagger, resolver, body } = setup()
    const [dummyObject] = createRoomObjects(
      [targetDummy('testdummy', dagger.x, dagger.y, { maxHealth: DUMMY_HEALTH })],
      ROOM_IDS.main,
    )
    state.worldObjects.push(dummyObject)
    state.rooms = state.rooms.map((room) =>
      room.id === ROOM_IDS.main ? { ...room, objectIds: [...room.objectIds, dummyObject.id] } : room,
    )
    return { state, dagger, resolver, dummy: body('testdummy') }
  }

  it('hurts it like a Character: by the fixed Impact Damage', () => {
    const { state, dagger, resolver, dummy } = setupTarget()
    fly(dagger, 400)
    resolver.resolve(state)
    expect(dummy.health).toBeCloseTo(DUMMY_HEALTH - HIT, 9)
    expect(dummy.alive).toBe(true)
  })

  it('hurts it again within the same Throw once the Impact Cooldown has passed, not before', () => {
    const { state, dagger, resolver, dummy } = setupTarget()
    fly(dagger, 400)
    resolver.resolve(state)
    state.simulationTick += cooldownTicks - 1
    resolver.resolve(state)
    expect(dummy.health).toBeCloseTo(DUMMY_HEALTH - HIT, 9)
    state.simulationTick += 1
    resolver.resolve(state)
    expect(dummy.health).toBeCloseTo(DUMMY_HEALTH - 2 * HIT, 9)
  })

  it('defeats it at 0 Health and then leaves it alone', () => {
    const { state, dagger, resolver, dummy } = setupTarget()
    dummy.health = HIT / 2
    fly(dagger, 400)
    resolver.resolve(state)
    expect(dummy.health).toBe(0)
    expect(dummy.alive).toBe(false)
    state.simulationTick += cooldownTicks
    resolver.resolve(state)
    expect(dummy.health).toBe(0)
  })

  it('is not hurt by a weapon that is not in flight', () => {
    const { state, resolver, dummy } = setupTarget()
    resolver.resolve(state)
    expect(dummy.health).toBe(DUMMY_HEALTH)
  })
})
