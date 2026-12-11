import { describe, expect, it } from 'vitest'
import { createRoomSession } from '../content/createRoomSession.ts'
import { ROOM_IDS, ROOM_LAYOUT, WORLD_OBJECT_IDS } from '../content/roomConstants.ts'
import type { CharacterState } from '../domain/CharacterState.ts'
import { getMutableWorldObjectState } from '../domain/WorldObjectState.ts'
import { INPUT_BINDINGS } from '../presentation/InputBindings.ts'
import { SIMULATION_TICK_MS } from '../simulation/TickSimulationEngine.ts'
import { getDaggerAttackDurationMs, WEAPON_ATTACK_VISUAL_CONFIG } from '../content/weaponConstants.ts'
import type { GameSession } from './GameSession.ts'

const bindings = {
  up: ['w', 'arrowup'],
  down: ['s', 'arrowdown'],
  left: ['a', 'arrowleft'],
  right: ['d', 'arrowright'],
}

const memoryStorage = { getItem: () => null, setItem: () => undefined } as unknown as Storage

function newSession(): GameSession {
  return createRoomSession({ movementBindings: bindings, storage: memoryStorage })
}

function stateOf(session: GameSession, id: string): CharacterState {
  const worldObject = session.getWorldState().worldObjects.find((candidate) => candidate.id === id)
  if (!worldObject) {
    throw new Error(`Missing ${id}`)
  }
  return getMutableWorldObjectState<CharacterState>(worldObject)
}

function playerMaxSpeed(session: GameSession): number {
  const player = stateOf(session, 'player')
  if (typeof player.speed === 'object' && player.speed !== null) {
    return (player.speed as { maxSpeed: number }).maxSpeed
  }
  return typeof player.speed === 'number' ? player.speed : 240
}

function runFor(session: GameSession, ms: number): void {
  const frames = Math.round(ms / SIMULATION_TICK_MS)
  for (let frame = 0; frame < frames; frame += 1) {
    session.update(SIMULATION_TICK_MS)
  }
}

describe('player movement', () => {
  it('accelerates up to max speed while a movement key is held', () => {
    const session = newSession()
    const maxSpeed = playerMaxSpeed(session)
    session.keyDown('d')

    runFor(session, 1000)

    const player = stateOf(session, 'player')
    expect(player.vx).toBe(maxSpeed)
    const midX = player.x

    runFor(session, 200)
    expect(stateOf(session, 'player').x - midX).toBeCloseTo(maxSpeed * 0.2, 0)
  })

  it('does not leave the room', () => {
    const session = newSession()
    session.keyDown('a')
    session.keyDown('w')

    runFor(session, 5000)

    const player = stateOf(session, 'player')
    expect(player.x - player.width / 2).toBeGreaterThanOrEqual(ROOM_LAYOUT.left)
    expect(player.y - player.height / 2).toBeGreaterThanOrEqual(ROOM_LAYOUT.top)
  })

  it('keeps moving at a slowed time scale in command mode after Enter while holding a key', () => {
    const session = newSession()
    const maxSpeed = playerMaxSpeed(session)
    session.keyDown('d')
    runFor(session, 1000)
    const startX = stateOf(session, 'player').x
    session.toggleInputMode()
    session.keyUp('d')

    runFor(session, 1000)

    expect(stateOf(session, 'player').x - startX).toBeCloseTo(maxSpeed * 0.25, 0)
  })

  it('decelerates to a stop via friction acceleration when movement keys are released', () => {
    const session = newSession()
    const maxSpeed = playerMaxSpeed(session)
    session.keyDown('d')
    runFor(session, 1000)
    expect(stateOf(session, 'player').vx).toBe(maxSpeed)

    session.keyUp('d')
    runFor(session, 100)
    expect((stateOf(session, 'player').vx as number)).toBeLessThan(maxSpeed)

    runFor(session, 1000)
    expect(stateOf(session, 'player').vx).toBe(0)
  })

  it('reverses direction with turnaround acceleration', () => {
    const session = newSession()
    const maxSpeed = playerMaxSpeed(session)
    session.keyDown('d')
    runFor(session, 1000)
    expect(stateOf(session, 'player').vx).toBe(maxSpeed)

    session.keyUp('d')
    session.keyDown('a')

    runFor(session, 80)
    expect((stateOf(session, 'player').vx as number)).toBeLessThan(maxSpeed)
    // Checked soon after reversing: a longer run would reach the room's left wall, which zeroes vx.
    runFor(session, 150)
    expect((stateOf(session, 'player').vx as number)).toBeLessThan(0)
  })

  it('stops after returning to movement mode', () => {
    const session = newSession()
    session.keyDown('d')
    session.toggleInputMode()
    session.keyUp('d')
    session.toggleInputMode()
    const x = stateOf(session, 'player').x

    runFor(session, 500)

    expect(stateOf(session, 'player').x).toBe(x)
  })

  it('enters the next room and congratulates the player on reaching the exit', () => {
    const session = newSession()
    const player = stateOf(session, 'player')
    player.x = ROOM_LAYOUT.exit.x - 100
    player.y = ROOM_LAYOUT.exit.y
    session.keyDown('d')

    runFor(session, 1000)

    expect(session.getWorldState().currentRoomId).toBe(ROOM_IDS.end)
    expect(session.getWorldState().outcome).toBe('congratulations')
  })
})

describe('pick-up and attack', () => {
  it('automatically picks up the undiscovered dagger when moving into reach on tick', () => {
    const session = newSession()
    const player = stateOf(session, 'player')
    const dagger = stateOf(session, 'dagger')
    dagger.discovered = false
    player.x = dagger.x
    player.y = dagger.y

    session.update(SIMULATION_TICK_MS)

    expect(player.weaponId).toBe('dagger')
    expect(dagger.discovered).toBe(true)
    expect(dagger.equippedBy).toBe('player')
  })

  it('picks up the undiscovered dagger when standing next to it', () => {
    const session = newSession()
    const player = stateOf(session, 'player')
    const dagger = stateOf(session, 'dagger')
    dagger.discovered = false
    player.x = dagger.x
    player.y = dagger.y

    session.pickUp()

    expect(player.weaponId).toBe('dagger')
    expect(dagger.discovered).toBe(true)
  })

  it('ignores pick-up and attack in command mode', () => {
    const session = newSession()
    const player = stateOf(session, 'player')
    const dagger = stateOf(session, 'dagger')
    player.x = dagger.x
    player.y = dagger.y
    session.toggleInputMode()

    session.pickUp()

    expect(player.weaponId).toBeNull()
  })

  it('defeats a guard with repeated dagger hits spaced by the cooldown', () => {
    const session = newSession()
    const player = stateOf(session, 'player')
    const guard = stateOf(session, 'guard_a')
    player.weaponId = 'dagger'
    guard.x = player.x + player.width + 5
    guard.y = player.y

    for (let hit = 0; hit < 10 && guard.alive !== false; hit += 1) {
      guard.x = player.x + player.width + 5
      session.attack()
      runFor(session, 500)
    }

    expect(guard.health).toBe(0)
    expect(guard.alive).toBe(false)
  })
})

describe('guard', () => {
  it('chases the player in the right half and ends the game when the player runs out of health', () => {
    const session = newSession()
    const player = stateOf(session, 'player')
    player.x = ROOM_LAYOUT.rightHalfStartX + 200
    player.y = ROOM_LAYOUT.guardStart.y

    runFor(session, 15000)

    expect(player.health).toBe(0)
    expect(session.getWorldState().outcome).toBe('game-over')
  })

  it('stays put while the player is in the left half', () => {
    const session = newSession()
    const guard = stateOf(session, 'guard_a')
    const start = { x: guard.x, y: guard.y }

    runFor(session, 2000)

    expect({ x: guard.x, y: guard.y }).toEqual(start)
    expect(stateOf(session, WORLD_OBJECT_IDS.player).health).toBe(100)
  })

  it('does not discover guard when guard starts moving/chasing; only becomes discovered when attacked by player', () => {
    const session = newSession()
    const guard = stateOf(session, 'guard_a')
    guard.discovered = false
    const player = stateOf(session, 'player')
    player.x = ROOM_LAYOUT.rightHalfStartX + 100
    player.y = ROOM_LAYOUT.guardStart.y
    const startX = guard.x

    // Run simulation for 500ms: guard starts chasing and moves
    runFor(session, 500)
    expect(guard.x).toBeLessThan(startX)
    expect(guard.chasing).toBe(true)
    // Guard must NOT be discovered simply by moving
    expect(guard.discovered).toBe(false)

    // Player attacks guard within reach
    guard.x = player.x + 10
    guard.y = player.y
    session.attack()
    // Now guard IS discovered because player interacted with it (attacked by player)
    expect(guard.discovered).toBe(true)
  })
})

describe('commands', () => {
  it('rejects unknown commands like cd and help', () => {
    expect(newSession().submitCommand('cd wheel/')).toMatchObject({
      status: 'rejected',
      feedback: { text: 'Unknown command: cd' },
    })
    expect(newSession().submitCommand('help')).toMatchObject({
      status: 'rejected',
      feedback: { text: 'Unknown command: help' },
    })
  })

  it('returns to movement mode after a command, even a rejected one', () => {
    const session = newSession()
    session.toggleInputMode()
    session.submitCommand('nonsense')

    expect(session.inputMode).toBe('movement')
  })

  it('slows time only while in command mode', () => {
    const session = newSession()
    const guard = stateOf(session, 'guard_a')
    const player = stateOf(session, 'player')
    player.x = ROOM_LAYOUT.rightHalfStartX + 100
    player.y = guard.y
    const startX = guard.x

    session.toggleInputMode()
    runFor(session, 1000)
    const slowDistance = startX - guard.x

    session.submitCommand('acc dagger guard_a')
    runFor(session, 1000)
    const fastDistance = startX - slowDistance - guard.x

    // 250 ms of game time at 210 px/s, less the short time the guard needs to pick up speed
    expect(slowDistance).toBeGreaterThan(210 * 0.25 * 0.8)
    expect(slowDistance).toBeLessThanOrEqual(210 * 0.25)
    expect(fastDistance).toBeGreaterThan(slowDistance * 3)
  })

  it('has room objects discovered by default and completes them in tab completion', () => {
    const session = newSession()
    const dagger = stateOf(session, 'dagger')
    const guard = stateOf(session, 'guard_a')
    const guard_b = stateOf(session, 'guard_b')
    const guard_c = stateOf(session, 'guard_c')

    expect(dagger.discovered).toBe(true)
    expect(guard.discovered).toBe(true)
    expect(guard_b.discovered).toBe(true)
    expect(guard_c.discovered).toBe(true)

    const candidates = session.getCommandCompletionCandidates('acc d', 5)
    expect(candidates).toContain('dagger')
  })

  it('does not expose mv renaming through the in-game session', () => {
    const session = newSession()
    const renameResult = session.submitCommand('mv dagger sword')
    expect(renameResult.status).toBe('rejected')
    expect(renameResult.feedback).toEqual({ kind: 'popup', text: 'Unknown command: mv' })
  })

  it('includes player label "hacker" in tab completion candidates', () => {
    const session = newSession()

    // hacker should be tab-completable at command position
    const cmdCandidates = session.getCommandCompletionCandidates('ha', 2)
    expect(cmdCandidates).toContain('hacker')

    // hacker should be tab-completable when typing arguments to acc
    const argCandidates = session.getCommandCompletionCandidates('acc dagger h', 11)
    expect(argCandidates).toContain('hacker')

    const accCandidates = session.getCommandCompletionCandidates('acc h', 5)
    expect(accCandidates).toContain('hacker')
    const mouseCandidates = session.getCommandCompletionCandidates('acc dagger $', 12)
    expect(mouseCandidates).toContain('$mouse')
  })


  it('does not allow the hidden mv executor to rename the player in-game', () => {
    const session = newSession()
    const renameResult = session.submitCommand('mv hacker neo')
    expect(renameResult.status).toBe('rejected')
    expect(renameResult.feedback).toEqual({ kind: 'popup', text: 'Unknown command: mv' })
  })

  it('throws an object towards target with speed across simulation ticks until arrival', () => {
    const session = newSession()
    const dagger = stateOf(session, 'dagger')
    const guard = stateOf(session, 'guard_a')
    const startX = dagger.x

    const result = session.submitCommand('acc dagger guard_a')
    expect(result.status).toBe('success')
    expect(result.feedback).toEqual([{ kind: 'popup', text: 'Threw dagger to guard_a.' }])

    // Run for 1000ms: at default speed 300 px/s, dagger should move ~300 px towards guard
    runFor(session, 1000)
    expect(dagger.x).toBeGreaterThan(startX + 200)
    expect((dagger as unknown as Record<string, unknown>).thrown).toBeDefined()

    // Run until arrival at guard (guard is knocked back on impact while dagger settles at impact point)
    runFor(session, 5000)
    expect(guard.health).toBeLessThan(200)
    expect(dagger.x).toBeGreaterThan(startX + 200)
    expect(dagger.y).toBe(guard.y)
    expect((dagger as unknown as Record<string, unknown>).thrown).toBeNull()
    expect(guard.discovered).toBe(true)
  })

  it('accelerates a thrown object from rest across simulation ticks', () => {
    const session = newSession()
    const dagger = stateOf(session, 'dagger')

    session.submitCommand('acc dagger guard_a')
    const daggerRecord = dagger as unknown as Record<string, unknown>
    expect(daggerRecord.thrown).toMatchObject({ targetObjectId: 'guard_a' })
    expect(Math.hypot((dagger.vx as number) ?? 0, (dagger.vy as number) ?? 0)).toBe(0)

    session.update(SIMULATION_TICK_MS)
    const first = Math.hypot(dagger.vx as number, dagger.vy as number)
    expect(first).toBeGreaterThan(0)

    session.update(SIMULATION_TICK_MS)
    expect(Math.hypot(dagger.vx as number, dagger.vy as number)).toBeGreaterThan(first)
  })

  it('unequips weapon when thrown only when it exits pickup reach', () => {
    const session = newSession()
    const player = stateOf(session, 'player')
    const dagger = stateOf(session, 'dagger')

    // Start with player at dagger position and equipped
    player.x = dagger.x
    player.y = dagger.y
    player.weaponId = 'dagger'
    dagger.equippedBy = 'player'

    // Throw dagger to guard
    const result = session.submitCommand('acc dagger guard_a')
    expect(result.status).toBe('success')
    // Still within pickup reach right after throwing
    expect(player.weaponId).toBe('dagger')
    expect((dagger as unknown as Record<string, unknown>).equippedBy).toBe('player')

    // After 1 tick, dagger has accelerated slightly but is still within reach
    session.update(SIMULATION_TICK_MS)
    expect(player.weaponId).toBe('dagger')
    expect((dagger as unknown as Record<string, unknown>).equippedBy).toBe('player')

    // Advance ticks until dagger exits pickup reach (> 10px)
    for (let i = 0; i < 15; i++) {
      session.update(SIMULATION_TICK_MS)
    }
    expect(player.weaponId).toBeNull()
    expect((dagger as unknown as Record<string, unknown>).equippedBy).toBeNull()
  })

  it('throws player to exit zone and triggers congratulations upon reaching exit', () => {
    const session = newSession()
    // Thrown characters are blocked by solid objects, so clear the path first.
    for (const id of ['guard_a', 'guard_b', 'guard_c', 'boulder']) {
      ; (stateOf(session, id) as unknown as { alive: boolean }).alive = false
    }
    const result = session.submitCommand('acc hacker end')
    expect(result.status).toBe('success')

    // Run until player reaches the end exit
    runFor(session, 6000)
    expect(session.getWorldState().currentRoomId).toBe(ROOM_IDS.end)
    expect(session.getWorldState().outcome).toBe('congratulations')
  })

  it('hides mv in the in-game command service', () => {
    const session = newSession()
    const result = session.submitCommand('mv dagger sword')
    expect(result.status).toBe('rejected')
    expect(result.feedback).toEqual({ kind: 'popup', text: 'Unknown command: mv' })
  })
})

describe('render position', () => {
  it('blends between ticks so motion stays smooth at sub-tick frame times', () => {
    const session = newSession()
    const player = stateOf(session, 'player')
    const startX = player.x
    session.keyDown('d')

    session.update(SIMULATION_TICK_MS * 1.5)

    const renderPos = session.getRenderPosition('player')?.x
    expect(renderPos).toBeDefined()
    expect(renderPos!).toBeGreaterThan(startX)
    expect(renderPos!).toBeLessThan(player.x)
  })
})

describe('input bindings and mode switching', () => {
  it('INPUT_BINDINGS movement includes WASD and no arrow keys', () => {
    expect(INPUT_BINDINGS.movement.up).toEqual(['w'])
    expect(INPUT_BINDINGS.movement.down).toEqual(['s'])
    expect(INPUT_BINDINGS.movement.left).toEqual(['a'])
    expect(INPUT_BINDINGS.movement.right).toEqual(['d'])

    const allMovementKeys = [
      ...INPUT_BINDINGS.movement.up,
      ...INPUT_BINDINGS.movement.down,
      ...INPUT_BINDINGS.movement.left,
      ...INPUT_BINDINGS.movement.right,
    ]
    expect(allMovementKeys).not.toContain('arrowup')
    expect(allMovementKeys).not.toContain('arrowdown')
    expect(allMovementKeys).not.toContain('arrowleft')
    expect(allMovementKeys).not.toContain('arrowright')
  })

  it('INPUT_BINDINGS attack includes j and no mouse buttons', () => {
    expect(INPUT_BINDINGS.attack.keys).toContain('j')
    expect(INPUT_BINDINGS.attack.mouseButtons).toEqual([])
  })

  it('INPUT_BINDINGS binds shift to enter command mode and empty exitCommandMode', () => {
    expect(INPUT_BINDINGS.enterCommandMode).toContain('shift')
    expect(INPUT_BINDINGS.exitCommandMode).toEqual([])
  })

  it('GameSession can enter and exit command mode explicitly', () => {
    const session = newSession()
    expect(session.inputMode).toBe('movement')

    session.enterCommandMode()
    expect(session.inputMode).toBe('command')

    session.enterMovementMode()
    expect(session.inputMode).toBe('movement')
  })
})

describe('saved state', () => {
  function storageStub(): Storage {
    const items = new Map<string, string>()
    return {
      getItem: (key: string) => items.get(key) ?? null,
      setItem: (key: string, value: string) => void items.set(key, value),
      removeItem: (key: string) => void items.delete(key),
    } as unknown as Storage
  }

  it('reports no saved state until a save is written, and load does nothing', () => {
    const session = createRoomSession({ movementBindings: bindings, storage: storageStub() })
    expect(session.hasSavedState()).toBe(false)
    expect(session.loadSavedState()).toBe(false)
  })

  it('restores the saved world, resumes playing in movement mode', () => {
    const storage = storageStub()
    const session = createRoomSession({ movementBindings: bindings, storage })
    stateOf(session, 'player').x = 321
    session.saveCurrentState()

    stateOf(session, 'player').x = 999
    session.getWorldState().outcome = 'game-over'
    session.enterCommandMode()

    expect(session.hasSavedState()).toBe(true)
    expect(session.loadSavedState()).toBe(true)
    expect(stateOf(session, 'player').x).toBe(321)
    expect(session.getWorldState().outcome).toBe('playing')
    expect(session.inputMode).toBe('movement')
  })

  it('keeps Recorded Commands when the Save Slot record is restored', () => {
    const session = createRoomSession({ movementBindings: bindings, storage: storageStub() })
    session.saveCurrentState()
    session.setCommandSlot(8, 'acc dagger guard_a')

    session.loadSavedState()

    expect(session.getCommandSlot(8)).toBe('acc dagger guard_a')
  })

  it('keeps command history submitted in the level when the Save Slot record is restored', () => {
    const storage = storageStub()
    const session = createRoomSession({ movementBindings: bindings, storage })
    session.saveCurrentState()

    session.submitCommand('acc dagger guard_a')
    session.submitCommand('mv crate 100 100')

    expect(session.loadSavedState()).toBe(true)
    expect(session.getWorldState().commandHistory).toEqual([
      'acc dagger guard_a',
      'mv crate 100 100',
    ])

    // Also survives scene restart (a fresh session loading from the same storage)
    const restartedSession = createRoomSession({ movementBindings: bindings, storage })
    expect(restartedSession.loadSavedState()).toBe(true)
    expect(restartedSession.getWorldState().commandHistory).toEqual([
      'acc dagger guard_a',
      'mv crate 100 100',
    ])
  })

  it('restores the simulation tick with the saved world, and leaves the record in place', () => {
    const storage = storageStub()
    const session = createRoomSession({ movementBindings: bindings, storage })
    session.getWorldState().simulationTick = 40
    session.saveCurrentState()
    const record = storage.getItem('hack-game.save')

    session.getWorldState().simulationTick = 500
    session.loadSavedState()

    expect(session.getWorldState().simulationTick).toBe(40)
    expect(storage.getItem('hack-game.save')).toBe(record)
  })

  it('treats corrupt save data as no save', () => {
    const storage = storageStub()
    storage.setItem('hack-game.save', '{not json')
    const session = createRoomSession({ movementBindings: bindings, storage })
    expect(session.hasSavedState()).toBe(false)
  })

  it('treats a save from an older schema (with mv_attr and no physics fields) as no save', () => {
    const storage = storageStub()
    const session = createRoomSession({ movementBindings: bindings, storage })
    session.saveCurrentState()
    const record = JSON.parse(storage.getItem('hack-game.save') as string)
    storage.setItem('hack-game.save', JSON.stringify({ ...record, schemaVersion: 1 }))

    expect(session.hasSavedState()).toBe(false)
    expect(session.loadSavedState()).toBe(false)
  })
})

describe('player facing and turning', () => {
  it('defaults to facing right', () => {
    const session = newSession()
    const player = stateOf(session, 'player')
    expect(player.facing).toBe('right')
  })

  it('turns player left when pressing left arrow', () => {
    const session = newSession()
    session.keyDown('arrowleft')
    expect(stateOf(session, 'player').facing).toBe('left')
  })

  it('turns player right when pressing right arrow', () => {
    const session = newSession()
    session.keyDown('arrowleft')
    expect(stateOf(session, 'player').facing).toBe('left')

    session.keyDown('arrowright')
    expect(stateOf(session, 'player').facing).toBe('right')
  })

  it('preserves facing direction when pressing up or down arrow', () => {
    const session = newSession()
    session.keyDown('arrowleft')
    expect(stateOf(session, 'player').facing).toBe('left')

    session.keyDown('arrowup')
    expect(stateOf(session, 'player').facing).toBe('left')

    session.keyDown('arrowdown')
    expect(stateOf(session, 'player').facing).toBe('left')
  })

  it('keeps facing direction after releasing arrow key', () => {
    const session = newSession()
    session.keyDown('arrowleft')
    expect(stateOf(session, 'player').facing).toBe('left')

    session.keyUp('arrowleft')
    expect(stateOf(session, 'player').facing).toBe('left')

    session.update(SIMULATION_TICK_MS)
    expect(stateOf(session, 'player').facing).toBe('left')
  })

  it('switches facing when pressing and releasing opposing keys', () => {
    const session = newSession()
    session.keyDown('arrowleft')
    expect(stateOf(session, 'player').facing).toBe('left')

    // While holding left, press right
    session.keyDown('arrowright')
    expect(stateOf(session, 'player').facing).toBe('right')

    // Release right while left is still held -> turns back to left
    session.keyUp('arrowright')
    expect(stateOf(session, 'player').facing).toBe('left')
  })

  it('does not turn player when typing arrow keys in command mode', () => {
    const session = newSession()
    expect(stateOf(session, 'player').facing).toBe('right')

    session.enterCommandMode()
    session.keyDown('arrowleft')
    // Cursor navigation in command mode should not turn character
    expect(stateOf(session, 'player').facing).toBe('right')
  })

  it('tracks holder position for equipped dagger in domain simulation', () => {
    const session = newSession()
    const player = stateOf(session, 'player')
    const dagger = stateOf(session, 'dagger')
    player.x = dagger.x
    player.y = dagger.y

    // Pick up dagger
    session.update(SIMULATION_TICK_MS)
    expect(player.weaponId).toBe('dagger')
    expect(dagger.equippedBy).toBe('player')

    // In domain state, equipped dagger tracks holder coordinates
    expect(dagger.x).toBe(player.x)
    expect(dagger.y).toBe(player.y)

    // Turning left or right preserves domain tracking
    session.keyDown('arrowleft')
    session.update(SIMULATION_TICK_MS)
    expect(dagger.x).toBe(player.x)
    expect(dagger.y).toBe(player.y)
  })

  it('translates dagger position during attack animation in domain simulation', () => {
    const session = newSession()
    const player = stateOf(session, 'player')
    const dagger = stateOf(session, 'dagger')
    player.x = dagger.x
    player.y = dagger.y

    // Pick up dagger
    session.update(SIMULATION_TICK_MS)
    expect(player.weaponId).toBe('dagger')
    expect(dagger.x).toBe(player.x)

    // Face right and attack
    session.keyDown('arrowright')
    session.update(SIMULATION_TICK_MS)
    session.attack()

    const peakTimeMs = WEAPON_ATTACK_VISUAL_CONFIG.daggerStartupMs + WEAPON_ATTACK_VISUAL_CONFIG.daggerHoldMs
    const peakFrames = Math.max(1, Math.ceil(peakTimeMs / SIMULATION_TICK_MS))
    runFor(session, peakFrames * SIMULATION_TICK_MS)
    expect(dagger.x).toBe(player.x + 30)

    // The animation lasts for Startup + hold + Recover.
    runFor(session, getDaggerAttackDurationMs())
    expect(dagger.x).toBe(player.x)

    // Face left and attack
    session.keyDown('arrowleft')
    session.update(SIMULATION_TICK_MS)
    session.attack()

    runFor(session, peakFrames * SIMULATION_TICK_MS)
    expect(dagger.x).toBe(player.x - 30)

    runFor(session, getDaggerAttackDurationMs())
    expect(dagger.x).toBe(player.x)
  })

  it('manages and records command slots', () => {
    const session = newSession()
    expect(session.getCommandSlots()).toEqual({})

    // Empty history cannot record
    expect(session.recordLastCommandToSlot(8)).toEqual({ success: false })

    // Submit a command to history
    session.submitCommand('acc dagger guard_a')
    expect(session.recordLastCommandToSlot(8)).toEqual({ success: true, command: 'acc dagger guard_a' })
    expect(session.getCommandSlot(8)).toBe('acc dagger guard_a')
    expect(session.getCommandSlots()).toEqual({ 8: 'acc dagger guard_a' })

    // Set slot directly
    session.setCommandSlot(9, 'acc dagger $mouse')
    expect(session.getCommandSlot(9)).toBe('acc dagger $mouse')
    expect(session.getCommandSlots()).toEqual({ 8: 'acc dagger guard_a', 9: 'acc dagger $mouse' })
  })
})
