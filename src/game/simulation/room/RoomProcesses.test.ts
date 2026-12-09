import { describe, expect, it } from 'vitest'
import { createInitialWorldState } from '../../content/roomWorldState.ts'
import { WORLD_OBJECT_IDS, ROOM_LAYOUT } from '../../content/roomConstants.ts'
import { TickSimulationEngine, SIMULATION_TICK_MS } from '../TickSimulationEngine.ts'
import { ROOM_PROCESSES } from './RoomProcesses.ts'
import { ENEMY_PRE_ATTACK_CONFIG } from '../../content/enemyAttackConstants.ts'
import { getMutableWorldObjectState, type MutableWorldObjectState } from '../../domain/WorldObjectState.ts'
import { ShapeCollisionWorld } from '../../domain/CollisionWorld.ts'
import { DAMAGE_KNOCKBACK_DISTANCE, DAMAGE_KNOCKBACK_DURATION_MS } from '../../domain/Damage.ts'
import { CombatService } from '../../domain/CombatService.ts'
import { DEFAULT_DRAG, DEFAULT_FRICTION } from '../physicsConstants.ts'

describe('RoomProcesses collisionbox overlap prevention', () => {
  const collisionWorld = new ShapeCollisionWorld()

  it('prevents player from walking into or through a boulder', () => {
    const state = createInitialWorldState()
    const player = state.worldObjects.find((o) => o.id === WORLD_OBJECT_IDS.player)!
    const boulder = state.worldObjects.find((o) => o.id === WORLD_OBJECT_IDS.boulder)!

    const playerState = getMutableWorldObjectState<MutableWorldObjectState>(player)
    const boulderState = getMutableWorldObjectState<MutableWorldObjectState>(boulder)

    // Position player just to the left of the boulder, which is pushed along instead of walked through
    boulderState.x = 740
    boulderState.y = 280
    playerState.x = 650
    playerState.y = 280
    playerState.vx = 0
    playerState.vy = 0
    playerState.moveX = 1 // moving right toward boulder
    playerState.moveY = 0

    const engine = new TickSimulationEngine(ROOM_PROCESSES)

    // Advance 10 ticks (10 * 16.67ms)
    for (let i = 0; i < 10; i++) {
      engine.advance(state, 16.67)
    }

    const playerBox = {
      x: playerState.x as number,
      y: playerState.y as number,
      width: playerState.width as number,
      height: playerState.height as number,
    }
    const boulderBox = {
      x: boulderState.x as number,
      y: boulderState.y as number,
      width: boulderState.width as number,
      height: boulderState.height as number,
    }

    expect(collisionWorld.overlaps(playerBox, boulderBox)).toBe(false)
  })

  it('cannot push the heavy boulder (mass 100) by running into it', () => {
    const state = createInitialWorldState()
    const player = state.worldObjects.find((o) => o.id === WORLD_OBJECT_IDS.player)!
    const boulder = state.worldObjects.find((o) => o.id === WORLD_OBJECT_IDS.boulder)!
    const playerState = getMutableWorldObjectState<MutableWorldObjectState>(player)
    const boulderState = getMutableWorldObjectState<MutableWorldObjectState>(boulder)
    boulderState.x = 740
    boulderState.y = 280
    playerState.x = 450
    playerState.y = 280
    playerState.moveX = 1
    playerState.moveY = 0

    const engine = new TickSimulationEngine(ROOM_PROCESSES)
    for (let i = 0; i < 90; i++) {
      engine.advance(state, 16.67)
    }

    expect(boulderState.x as number).toBeLessThan(740 + 20)
    expect(playerState.x as number).toBeLessThan(boulderState.x as number)
  })

  it('prevents player from walking into or through a guard', () => {
    const state = createInitialWorldState()
    const player = state.worldObjects.find((o) => o.id === WORLD_OBJECT_IDS.player)!
    const guard = state.worldObjects.find((o) => o.id === WORLD_OBJECT_IDS.guard)!

    const playerState = getMutableWorldObjectState<MutableWorldObjectState>(player)
    const guardState = getMutableWorldObjectState<MutableWorldObjectState>(guard)

    // Position guard to the right of player
    guardState.x = 550
    guardState.y = 439
    playerState.x = 450
    playerState.y = 439
    playerState.moveX = 1
    playerState.moveY = 0

    const engine = new TickSimulationEngine(ROOM_PROCESSES)

    for (let i = 0; i < 20; i++) {
      engine.advance(state, 16.67)
    }

    const playerBox = {
      x: playerState.x as number,
      y: playerState.y as number,
      width: playerState.width as number,
      height: playerState.height as number,
    }
    const guardBox = {
      x: guardState.x as number,
      y: guardState.y as number,
      width: guardState.width as number,
      height: guardState.height as number,
    }

    expect(collisionWorld.overlaps(playerBox, guardBox)).toBe(false)
  })

  it('allows player to walk over dagger to pick it up because weapons have no collisionbox', () => {
    const state = createInitialWorldState()
    const player = state.worldObjects.find((o) => o.id === WORLD_OBJECT_IDS.player)!
    const dagger = state.worldObjects.find((o) => o.id === WORLD_OBJECT_IDS.dagger)!

    const playerState = getMutableWorldObjectState<MutableWorldObjectState>(player)
    const daggerState = getMutableWorldObjectState<MutableWorldObjectState>(dagger)

    // Place dagger ahead of player
    daggerState.x = playerState.x as number + 30
    daggerState.y = playerState.y as number

    playerState.moveX = 1
    playerState.moveY = 0

    const engine = new TickSimulationEngine(ROOM_PROCESSES)
    engine.advance(state, 100)

    // Player picks up dagger without movement being blocked
    expect(playerState.weaponId).toBe('dagger')
    expect(daggerState.equippedBy).toBe('player')
  })

  it('prevents guard from overlapping player when pursuing', () => {
    const state = createInitialWorldState()
    const player = state.worldObjects.find((o) => o.id === WORLD_OBJECT_IDS.player)!
    const guard = state.worldObjects.find((o) => o.id === WORLD_OBJECT_IDS.guard)!

    const playerState = getMutableWorldObjectState<MutableWorldObjectState>(player)
    const guardState = getMutableWorldObjectState<MutableWorldObjectState>(guard)

    // Put player in right half so guard chases
    playerState.x = ROOM_LAYOUT.rightHalfStartX + 50
    playerState.y = 365
    playerState.moveX = 0
    playerState.moveY = 0

    guardState.x = playerState.x as number + 150
    guardState.y = 365

    const engine = new TickSimulationEngine(ROOM_PROCESSES)

    // Step long enough for guard to reach player
    for (let i = 0; i < 60; i++) {
      engine.advance(state, 16.67)
    }

    const playerBox = {
      x: playerState.x as number,
      y: playerState.y as number,
      width: playerState.width as number,
      height: playerState.height as number,
    }
    const guardBox = {
      x: guardState.x as number,
      y: guardState.y as number,
      width: guardState.width as number,
      height: guardState.height as number,
    }

    expect(collisionWorld.overlaps(playerBox, guardBox)).toBe(false)
  })

  it('keeps guards from attacking each other while the player is out of reach', () => {
    const state = createInitialWorldState()
    const guards = state.worldObjects.filter((o) => o.metadata.role === 'enemy' || o.metadata.role === 'guard')
    expect(guards.length).toBeGreaterThanOrEqual(2)
    const player = state.worldObjects.find((o) => o.id === WORLD_OBJECT_IDS.player)!
    const playerState = getMutableWorldObjectState<MutableWorldObjectState>(player)
    playerState.x = ROOM_LAYOUT.rightHalfStartX + 50
    playerState.y = 100
    playerState.moveX = 0
    playerState.moveY = 0

    // Stack the guards side by side, within Reach of each other.
    guards.forEach((guard, index) => {
      const guardState = getMutableWorldObjectState<MutableWorldObjectState>(guard)
      guardState.x = 1400
      guardState.y = 500 + index * 40
      guardState.vx = 0
      guardState.vy = 0
    })
    const healthBefore = guards.map((g) => getMutableWorldObjectState<MutableWorldObjectState>(g).health)

    const engine = new TickSimulationEngine(ROOM_PROCESSES)
    for (let i = 0; i < 20; i++) {
      engine.advance(state, 16.67)
    }

    guards.forEach((guard, index) => {
      expect(getMutableWorldObjectState<MutableWorldObjectState>(guard).health).toBe(healthBefore[index])
    })
  })

  it('prevents guard from overlapping boulder when pursuing player', () => {
    const state = createInitialWorldState()
    const player = state.worldObjects.find((o) => o.id === WORLD_OBJECT_IDS.player)!
    const guard = state.worldObjects.find((o) => o.id === WORLD_OBJECT_IDS.guard)!
    const boulder = state.worldObjects.find((o) => o.id === WORLD_OBJECT_IDS.boulder)!

    const playerState = getMutableWorldObjectState<MutableWorldObjectState>(player)
    const guardState = getMutableWorldObjectState<MutableWorldObjectState>(guard)
    const boulderState = getMutableWorldObjectState<MutableWorldObjectState>(boulder)

    // Align player on left of boulder, guard on right of boulder
    boulderState.x = 1100
    boulderState.y = 365
    playerState.x = 1000
    playerState.y = 365
    guardState.x = 1250
    guardState.y = 365

    const engine = new TickSimulationEngine(ROOM_PROCESSES)

    for (let i = 0; i < 40; i++) {
      engine.advance(state, 16.67)
    }

    const guardBox = {
      x: guardState.x as number,
      y: guardState.y as number,
      width: guardState.width as number,
      height: guardState.height as number,
    }
    const boulderBox = {
      x: boulderState.x as number,
      y: boulderState.y as number,
      width: boulderState.width as number,
      height: boulderState.height as number,
    }

    expect(collisionWorld.overlaps(guardBox, boulderBox)).toBe(false)
  })
})

describe('RoomProcesses braking only below the top speed', () => {
  const FRICTION = DEFAULT_FRICTION
  const DRAG = DEFAULT_DRAG
  const DT = 1000 / 60 / 1000

  function setup() {
    const state = createInitialWorldState()
    const get = (id: string) => getMutableWorldObjectState<MutableWorldObjectState>(
      state.worldObjects.find((o) => o.id === id)!,
    )
    for (const id of ['boulder', 'guard_a', 'guard_b', 'guard_c']) {
      get(id).alive = false
    }
    const player = get(WORLD_OBJECT_IDS.player)
    player.x = 300
    player.y = 300
    player.moveX = 0
    player.moveY = 0
    return { state, player, get, engine: new TickSimulationEngine(ROOM_PROCESSES) }
  }

  it('does not brake a player who was knocked faster than maxSpeed: only friction and drag slow it', () => {
    const { state, player, engine } = setup()
    player.vx = 800

    engine.advance(state, 16.67)

    expect(player.vx as number).toBeCloseTo(800 * (1 - (DRAG + FRICTION) * DT), 3)
  })

  it('does not turn a knocked player around with turnaroundAcceleration either', () => {
    const { state, player, engine } = setup()
    player.vx = 800
    player.moveX = -1

    engine.advance(state, 16.67)

    expect(player.vx as number).toBeCloseTo(800 * (1 - (DRAG + FRICTION) * DT), 3)
  })

  it('brakes the player again once friction has slowed it below maxSpeed', () => {
    const { state, player, engine } = setup()
    player.vx = 800

    for (let i = 0; i < 90; i++) engine.advance(state, 16.67)

    expect(player.vx as number).toBe(0)
  })

  it('keeps speed within maxSpeed on diagonal transitions and applies friction on release in accel mode', () => {
    const { state, player, engine } = setup()
    player.speed = {
      acceleration: 5000,
      frictionAcceleration: 10000,
      turnaroundAcceleration: 10000,
      maxSpeed: 500,
      movementMode: 'acceleration',
    }

    // Reach full speed going left
    player.moveX = -1
    player.moveY = 0
    for (let i = 0; i < 10; i++) engine.advance(state, 16.67)
    expect(Math.hypot(player.vx as number, player.vy as number)).toBeCloseTo(500, 1)

    // Add up (diagonal) — total speed must never exceed maxSpeed
    player.moveX = -Math.SQRT1_2
    player.moveY = -Math.SQRT1_2
    for (let i = 0; i < 10; i++) {
      engine.advance(state, 16.67)
      expect(Math.hypot(player.vx as number, player.vy as number)).toBeLessThanOrEqual(500.05)
    }

    // Release both — frictionAcceleration (10000 px/s^2) immediately brakes to 0 within ~4 ticks
    player.moveX = 0
    player.moveY = 0
    for (let i = 0; i < 4; i++) engine.advance(state, 16.67)
    expect(Math.hypot(player.vx as number, player.vy as number)).toBe(0)
  })

  it('does not brake a knocked idle guard until it is below its own speed', () => {
    const { state, get, engine } = setup()
    const guard = get(WORLD_OBJECT_IDS.guard)
    guard.alive = true
    guard.x = 1500
    guard.y = 300
    guard.vx = 800

    engine.advance(state, 16.67)

    expect(guard.vx as number).toBeCloseTo(800 * (1 - (DRAG + FRICTION) * DT), 3)
  })

  it('knocks back a damaged character across knockback duration without walking cancelling it', () => {
    const { state, player, get, engine } = setup()
    const guard = get(WORLD_OBJECT_IDS.guard)
    guard.alive = true
    guard.x = 340
    guard.y = 300
    player.x = 300
    player.y = 300
    player.moveX = 1 // holding right toward the guard

    new CombatService().attack(state, WORLD_OBJECT_IDS.guard)
    const ticks = Math.round(DAMAGE_KNOCKBACK_DURATION_MS / (1000 / 60))
    for (let i = 0; i < ticks; i++) engine.advance(state, 1000 / 60)

    expect(player.x as number).toBeLessThanOrEqual(300 - DAMAGE_KNOCKBACK_DISTANCE * 0.85)
    expect(player.knockbackMs).toBe(0)
  })
})

describe('enemy pre-attack wind-up', () => {
  const DT = SIMULATION_TICK_MS

  function advanceMs(engine: TickSimulationEngine, state: ReturnType<typeof createInitialWorldState>, ms: number) {
    const ticks = Math.ceil(ms / DT)
    for (let i = 0; i < ticks; i++) engine.advance(state, DT)
  }

  it('holds guard in preAttacking before striking, and swings with cooldown if player dodges out of reach', () => {
    const state = createInitialWorldState()
    const get = (id: string) => getMutableWorldObjectState<MutableWorldObjectState>(
      state.worldObjects.find((o) => o.id === id)!,
    )
    for (const id of ['boulder', 'guard_b', 'guard_c']) get(id).alive = false
    const player = get(WORLD_OBJECT_IDS.player)
    const guard = get(WORLD_OBJECT_IDS.guard)
    player.x = 1200
    player.y = 365
    guard.x = 1200 + (player.width as number) / 2 + (guard.width as number) / 2 + 2
    guard.y = 365

    const engine = new TickSimulationEngine(ROOM_PROCESSES)
    engine.advance(state, DT)
    expect(guard.preAttacking).toBe(true)
    expect(player.health).toBe(100)

    // Still winding up right before guardMeleeMs elapses.
    const halfWindUp = Math.max(0, ENEMY_PRE_ATTACK_CONFIG.guardMeleeMs - 2 * DT)
    if (halfWindUp > 0) {
      advanceMs(engine, state, halfWindUp)
      expect(guard.preAttacking).toBe(true)
      expect(player.health).toBe(100)
    }

    // Player dodges far out of reach mid-windup; guard still commits to the swing and goes on cooldown.
    player.x = 980
    advanceMs(engine, state, 3 * DT)
    expect(guard.preAttacking).toBe(false)
    expect(player.health).toBe(100)
    expect(guard.attackSequence).toBe(1)
    expect(guard.attackCooldownMs as number).toBeGreaterThan(0)
  })

  it('cancels guard preAttacking when knocked back and hits normally when target stays in reach', () => {
    const state = createInitialWorldState()
    const get = (id: string) => getMutableWorldObjectState<MutableWorldObjectState>(
      state.worldObjects.find((o) => o.id === id)!,
    )
    for (const id of ['boulder', 'guard_b', 'guard_c']) get(id).alive = false
    const player = get(WORLD_OBJECT_IDS.player)
    const guard = get(WORLD_OBJECT_IDS.guard)
    player.x = 1200
    player.y = 365
    guard.x = 1200 + (player.width as number) / 2 + (guard.width as number) / 2 + 2
    guard.y = 365

    const engine = new TickSimulationEngine(ROOM_PROCESSES)
    engine.advance(state, DT)
    expect(guard.preAttacking).toBe(true)

    guard.knockbackMs = 100
    engine.advance(state, DT)
    expect(guard.preAttacking).toBe(false)

    guard.knockbackMs = 0
    advanceMs(engine, state, ENEMY_PRE_ATTACK_CONFIG.guardMeleeMs + 2 * DT)
    expect(guard.preAttacking).toBe(false)
    expect(player.health as number).toBeLessThan(100)
  })

  it('holds archer in preAttacking before loosing an arrow, and cancels if player leaves range', () => {
    const state = createInitialWorldState([
      { id: 'player', role: 'player', x: 900, y: 365, displayWidth: 94, displayHeight: 94, maxHealth: 100, colliderWidth: 50, colliderHeight: 71 },
      { id: 'arch', role: 'enemy', kind: 'archer', x: 1600, y: 365, displayWidth: 176, displayHeight: 176, maxHealth: 100, speed: 0, mass: 1000 },
    ])
    const arch = getMutableWorldObjectState<MutableWorldObjectState>(state.worldObjects.find((o) => o.id === 'arch')!)
    const player = getMutableWorldObjectState<MutableWorldObjectState>(state.worldObjects.find((o) => o.id === 'player')!)
    const arrows = state.worldObjects.filter((o) => o.metadata.kind === 'arrow')

    const engine = new TickSimulationEngine(ROOM_PROCESSES)
    engine.advance(state, DT)
    expect(arch.preAttacking).toBe(true)
    expect(arrows.every((a) => (a.state as { alive: boolean }).alive === false)).toBe(true)

    // Move player out of range (> 1300 px) mid-draw -> cancels windup without firing.
    player.x = 200
    engine.advance(state, DT)
    expect(arch.preAttacking).toBe(false)
    expect(arrows.every((a) => (a.state as { alive: boolean }).alive === false)).toBe(true)

    // Return in range and wait past archerShotMs -> arrow looses and preAttacking clears.
    player.x = 900
    advanceMs(engine, state, ENEMY_PRE_ATTACK_CONFIG.archerShotMs + 2 * DT)
    expect(arch.preAttacking).toBe(false)
    expect(arrows.some((a) => (a.state as { alive: boolean }).alive === true)).toBe(true)
  })

  it('moves at constant velocity and stops directly on release when movementMode is constant', () => {
    const state = createInitialWorldState([
      {
        id: 'player',
        role: 'player',
        x: 400,
        y: 365,
        displayWidth: 94,
        displayHeight: 94,
        maxHealth: 100,
        speed: {
          acceleration: 500,
          frictionAcceleration: 500,
          turnaroundAcceleration: 500,
          maxSpeed: 300,
          movementMode: 'constant',
        },
      },
    ])
    const player = getMutableWorldObjectState<MutableWorldObjectState>(state.worldObjects.find((o) => o.id === 'player')!)
    const engine = new TickSimulationEngine(ROOM_PROCESSES)

    player.moveX = 1
    player.moveY = 0
    engine.advance(state, DT)
    expect(player.vx as number).toBeCloseTo(300, 1)
    expect(player.vy as number).toBeCloseTo(0, 1)

    player.moveX = 0
    player.moveY = 0
    engine.advance(state, DT)
    expect(player.vx as number).toBeCloseTo(0, 1)
    expect(player.vy as number).toBeCloseTo(0, 1)

    // Tapping one direction then adding a second (diagonal) keeps speed at maxSpeed and still stops to 0 on release.
    player.moveX = -1
    player.moveY = 0
    engine.advance(state, DT)
    expect(Math.hypot(player.vx as number, player.vy as number)).toBeCloseTo(300, 1)

    player.moveX = -Math.SQRT1_2
    player.moveY = -Math.SQRT1_2
    engine.advance(state, DT)
    expect(Math.hypot(player.vx as number, player.vy as number)).toBeCloseTo(300, 1)

    player.moveX = 0
    player.moveY = 0
    engine.advance(state, DT)
    expect(player.vx as number).toBeCloseTo(0, 1)
    expect(player.vy as number).toBeCloseTo(0, 1)
  })
})
