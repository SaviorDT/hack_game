import { afterEach, describe, expect, it, vi } from 'vitest'
import { createRoomSession } from './createRoomSession.ts'
import { ARENA_DEFINITION, ARENA_IDS, ARENA_PLATES } from './arena.ts'
import { BLADES_PER_BOSS, BLADES_PER_WAVE, BLADE_NAME_RULES, BOSS_CONFIG } from './bossConstants.ts'
import { ROOM_LAYOUT } from './roomConstants.ts'
import { createGameWorldState } from './tutorialRooms.ts'
import { getRoomDirectoryEntries } from '../commands/RoomDirectory.ts'
import type { GameSession } from '../application/GameSession.ts'
import { colliderTagsOf } from '../domain/ColliderTag.ts'
import { CombatService } from '../domain/CombatService.ts'
import { applyDamage } from '../domain/Damage.ts'
import { isExitOpen } from '../domain/RoomTravel.ts'
import type { WorldObject } from '../domain/WorldObject.ts'
import { SIMULATION_TICK_MS } from '../simulation/TickSimulationEngine.ts'
import { BOSS_DASH_CRASH_SHAKE } from '../presentation/deathFeedbackConstants.ts'
import { CombatFeedback } from '../presentation/CombatFeedback.ts'
import { pickNextAttack } from '../simulation/room/BossProcesses.ts'

const bindings = { up: ['arrowup'], down: ['arrowdown'], left: ['arrowleft'], right: ['arrowright'] }
const memoryStorage = { getItem: () => null, setItem: () => undefined } as unknown as Storage

const BLADE_NAME = /^(knife|blade|shiv)\d+$/
/** A roll that gives a mid-length chase (and, when picking the next attack, the retreat and dash). */
const NO_SWITCH = 0.5
/** Rolls that, when a chase runs out, pick the volley and the retreat and dash. */
const START_VOLLEY = 0
const START_RETREAT = 0.99

interface Body {
  x: number
  y: number
  vx: number
  vy: number
  colliderWidth: number
  health: number
  maxHealth: number
  alive: boolean
  destroyed?: boolean
  thrown?: unknown
  bossMode?: string
  wavesFired?: number
  preAttacking?: boolean
  chaseRemainingMs?: number | null
  phaseDiff?: number
  spawnHoldMs?: number
}

/** An arena session; the Boss skips its stand-still on coming into play unless `keepSpawnHold` is set. */
function arenaSession({ keepSpawnHold = false } = {}): GameSession {
  const session = createRoomSession({
    movementBindings: bindings,
    storage: memoryStorage,
    worldState: createGameWorldState(undefined, ARENA_IDS.room),
  })
  // The player outlasts the Blades, so these tests look at the Boss.
  const player = body(session, 'player')
  player.health = player.maxHealth = 100_000
  if (!keepSpawnHold) body(session, ARENA_IDS.boss).spawnHoldMs = 0
  return session
}

function objectOf(session: GameSession, id: string): WorldObject {
  return session.getWorldState().worldObjects.find((worldObject) => worldObject.id === id)!
}

function body(session: GameSession, id: string): Body {
  return objectOf(session, id).state as unknown as Body
}

function runFor(session: GameSession, ms: number): void {
  for (let frame = 0; frame < Math.round(ms / SIMULATION_TICK_MS); frame++) session.update(SIMULATION_TICK_MS)
}

function liveBlades(session: GameSession): WorldObject[] {
  return session
    .getWorldState()
    .worldObjects.filter((worldObject) => worldObject.metadata.kind === 'blade' && (worldObject.state as unknown as Body).alive)
}

/** Ends the Boss's chase on the next tick with the given pick of attack; every later roll is `NO_SWITCH`. */
function startNext(session: GameSession, pick: number): void {
  body(session, ARENA_IDS.boss).chaseRemainingMs = SIMULATION_TICK_MS / 2
  vi.spyOn(Math, 'random').mockReturnValueOnce(pick).mockReturnValue(NO_SWITCH)
}

afterEach(() => vi.restoreAllMocks())

describe('arena', () => {
  it('has an Exit that needs the Boss defeated', () => {
    const state = createGameWorldState()
    const exit = state.rooms.find((room) => room.id === ARENA_IDS.room)!.exits[0]
    expect(exit).toMatchObject({ requires: { kind: 'defeat', objectIds: [ARENA_IDS.boss] } })
    expect(ARENA_DEFINITION.exit.hiddenUntilOpen).toBeUndefined()

    const session = arenaSession()
    const world = session.getWorldState()
    const room = world.rooms.find((candidate) => candidate.id === ARENA_IDS.room)!
    expect(isExitOpen(world, room, room.exits[0])).toBe(false)
    body(session, ARENA_IDS.boss).alive = false
    expect(isExitOpen(world, room, room.exits[0])).toBe(true)
  })

  it('lets the dagger strike like any held Weapon, with no Strike Damage of its own', () => {
    const dagger = ARENA_DEFINITION.objects.find((object) => object.name === 'dagger')
    expect(dagger).toBeDefined()
    expect(dagger?.strikeDamage).toBeUndefined()
  })

  it('holds a Boss with its full Health, and a pool of Blades that is neither listed nor drawn', () => {
    const session = arenaSession()
    const boss = objectOf(session, ARENA_IDS.boss)
    expect(boss.metadata).toMatchObject({ kind: 'boss', role: 'enemy' })
    expect(body(session, ARENA_IDS.boss)).toMatchObject({ health: BOSS_CONFIG.maxHealth, maxHealth: BOSS_CONFIG.maxHealth, alive: true })
    const blades = session.getWorldState().worldObjects.filter((worldObject) => worldObject.metadata.kind === 'blade')
    expect(blades).toHaveLength(BLADES_PER_BOSS)
    expect(blades.every((blade) => (blade.state as unknown as Body).alive === false)).toBe(true)

    const world = session.getWorldState()
    const room = world.rooms.find((candidate) => candidate.id === ARENA_IDS.room)!
    const listed = getRoomDirectoryEntries(world, room, true)
    expect(listed).toContain(ARENA_IDS.boss)
    expect(listed.some((entry) => BLADE_NAME.test(entry) || entry.includes('wardenblade'))).toBe(false)
  })

  it('chases the player', () => {
    vi.spyOn(Math, 'random').mockReturnValue(NO_SWITCH)
    const session = arenaSession()
    const before = Math.hypot(body(session, 'player').x - body(session, ARENA_IDS.boss).x, body(session, 'player').y - body(session, ARENA_IDS.boss).y)
    runFor(session, 1000)
    const boss = body(session, ARENA_IDS.boss)
    const after = Math.hypot(body(session, 'player').x - boss.x, body(session, 'player').y - boss.y)
    expect(after).toBeLessThan(before - 100)
    expect(Math.hypot(boss.vx, boss.vy)).toBeLessThanOrEqual(BOSS_CONFIG.chaseSpeed + 1)
  })
})

describe('arena floor', () => {
  it('has no walls and no boulder, only the dagger, the Boss and eight named plates', () => {
    const session = arenaSession()
    const room = session.getWorldState().rooms.find((candidate) => candidate.id === ARENA_IDS.room)!
    expect(room.walls ?? []).toHaveLength(0)
    const names = room.objectIds
      .map((id) => objectOf(session, id))
      .filter((worldObject) => worldObject.metadata.kind !== 'blade' && worldObject.id !== 'player')
      .map((worldObject) => String(worldObject.metadata.name))
    expect(names.sort()).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', 'dagger', 'warden'])
    expect(ARENA_PLATES.map((plate) => plate.name)).toEqual(['1', '2', '3', '4', '5', '6', '7', '8'])
  })

  it('puts the plates flat against the walls: the corners and the middle of each side', () => {
    const session = arenaSession()
    const at = (name: string) => body(session, `arena${name}`)
    const half = 40
    expect(at('1').x).toBe((ROOM_LAYOUT.left + ROOM_LAYOUT.right) / 2)
    expect(at('7').y).toBe((ROOM_LAYOUT.top + ROOM_LAYOUT.bottom) / 2)
    for (const name of ['8', '1', '2']) expect(at(name).y - half).toBe(ROOM_LAYOUT.top)
    for (const name of ['6', '5', '4']) expect(at(name).y + half).toBe(ROOM_LAYOUT.bottom)
    for (const name of ['8', '7', '6']) expect(at(name).x - half).toBe(ROOM_LAYOUT.left)
    for (const name of ['2', '3', '4']) expect(at(name).x + half).toBe(ROOM_LAYOUT.right)
    expect(at('8')).toMatchObject({ x: at('7').x, y: at('1').y })
    expect(at('4')).toMatchObject({ x: at('3').x, y: at('5').y })
  })

  it('lets the player acc to a plate by its number', () => {
    const session = arenaSession()
    const player = body(session, 'player')
    expect(session.submitCommand('acc hacker 8').status).toBe('success')
    runFor(session, 3000)
    const target = body(session, 'arena8')
    expect(Math.hypot(player.x - target.x, player.y - target.y)).toBeLessThan(40)
  })
})

describe('boss volley', () => {
  it('stands still, then fires its waves of 13 Blades fanned around the player, one naming rule per wave', () => {
    const session = arenaSession()
    startNext(session, START_VOLLEY)
    const boss = body(session, ARENA_IDS.boss)
    const start = { x: boss.x, y: boss.y }

    runFor(session, BOSS_CONFIG.volleyWindUpMs - 100)
    expect(liveBlades(session)).toHaveLength(0)
    expect(boss.bossMode).toBe('volley')
    expect(boss.preAttacking).toBe(true)

    runFor(session, 200)
    expect(boss.preAttacking).toBe(false)
    const firstWave = liveBlades(session)
    expect(firstWave).toHaveLength(BLADES_PER_WAVE)
    const names = firstWave.map((blade) => blade.metadata.name as string)
    const rule = BLADE_NAME_RULES.find((candidate) => names[0].startsWith(candidate))!
    expect(names.sort()).toEqual(Array.from({ length: BLADES_PER_WAVE }, (_, index) => `${rule}${index + 1}`).sort())

    const player = body(session, 'player')
    const towardsPlayer = Math.atan2(player.y - start.y, player.x - start.x)
    for (const blade of firstWave) {
      const state = blade.state as unknown as Body
      expect(Math.hypot(state.vx, state.vy)).toBeCloseTo(BOSS_CONFIG.bladeSpeed, 0)
      const offset = Math.abs(Math.atan2(Math.sin(Math.atan2(state.vy, state.vx) - towardsPlayer), Math.cos(Math.atan2(state.vy, state.vx) - towardsPlayer)))
      expect(offset).toBeLessThanOrEqual(((BOSS_CONFIG.fanHalfAngleDeg + 1) * Math.PI) / 180)
    }

    runFor(session, 2 * BOSS_CONFIG.waveIntervalMs)
    expect(boss.bossMode).toBe('chase')
    expect(boss.wavesFired).toBe(BOSS_CONFIG.waves)
    const rules = new Set(
      session
        .getWorldState()
        .worldObjects.filter((worldObject) => BLADE_NAME.test(String(worldObject.metadata.name)))
        .map((blade) => String(blade.metadata.name).replace(/\d+$/, '')),
    )
    expect(rules.size).toBe(BOSS_CONFIG.waves)
    expect(rules).not.toContain('dagger')
  })

  it('does not hurt the Boss with its own Blades, and ends every Blade at a wall or outside the room', () => {
    const session = arenaSession()
    startNext(session, START_VOLLEY)
    runFor(session, BOSS_CONFIG.volleyWindUpMs + 3 * BOSS_CONFIG.waveIntervalMs)
    expect(body(session, ARENA_IDS.boss).health).toBe(BOSS_CONFIG.maxHealth)
    runFor(session, 6000)
    expect(liveBlades(session)).toHaveLength(0)
    const world = session.getWorldState()
    const room = world.rooms.find((candidate) => candidate.id === ARENA_IDS.room)!
    expect(getRoomDirectoryEntries(world, room, true).some((entry) => entry.includes('shiv') || entry.includes('knife'))).toBe(false)
  })

  it('hurts the player by the Blade Impact Damage', () => {
    const session = arenaSession()
    startNext(session, START_VOLLEY)
    const player = body(session, 'player')
    Object.assign(player, { x: 1100, y: 365 })
    runFor(session, BOSS_CONFIG.volleyWindUpMs + BOSS_CONFIG.waveIntervalMs + 1000)
    expect(player.health).toBeLessThan(100_000)
    expect(100_000 - player.health).toBeGreaterThanOrEqual(BOSS_CONFIG.bladeImpactDamage - 0.01)
  })

  it('cannot be picked up', () => {
    const session = arenaSession()
    startNext(session, START_VOLLEY)
    runFor(session, BOSS_CONFIG.volleyWindUpMs + 100)
    const blade = liveBlades(session)[0]
    expect(colliderTagsOf(blade)).toEqual([
      {
        class: 'weapon',
        impactDamage: BOSS_CONFIG.bladeImpactDamage,
        returnedImpactDamage: BOSS_CONFIG.returnedBladeImpactDamage,
      },
    ])
    expect(blade.metadata.role).toBe('object')
    expect(blade.metadata.weaponId).toBeUndefined()
  })

  it('survives two Blades with the same name when one is named literally', () => {
    const session = arenaSession()
    startNext(session, START_VOLLEY)
    runFor(session, BOSS_CONFIG.volleyWindUpMs + 100)
    const [first, second] = liveBlades(session)
    second.rename(first.metadata.name as string)
    expect(() => session.submitCommand(`acc ${first.metadata.name as string} warden`)).not.toThrow()
    expect(() => runFor(session, 3000)).not.toThrow()
  })

  it.each(['touched', 'killed by something else'])('is Destroyed once the target it was sent back at is %s', (how) => {
    const session = arenaSession()
    startNext(session, START_VOLLEY)
    for (let t = 0; t < 5000 && liveBlades(session).length === 0; t += SIMULATION_TICK_MS) session.update(SIMULATION_TICK_MS)
    const blade = liveBlades(session)[0]
    const boss = body(session, ARENA_IDS.boss)
    const state = blade.state as unknown as Body
    // Clear of the Boss, which a Blade just launched still overlaps.
    state.x = boss.x - 400
    state.y = boss.y
    expect(session.submitCommand(`acc ${blade.metadata.name} warden`).status).toBe('success')
    session.update(SIMULATION_TICK_MS)
    expect(state.alive).toBe(true)
    if (how === 'touched') {
      const health = boss.health
      state.x = boss.x
      state.y = boss.y - 20
      session.update(SIMULATION_TICK_MS)
      expect(boss.health).toBe(health - BOSS_CONFIG.returnedBladeImpactDamage)
    } else {
      boss.alive = false
      session.update(SIMULATION_TICK_MS)
    }
    expect(state).toMatchObject({ alive: false, destroyed: true })
  })

  it('can be sent back with acc: it hurts the Boss but not the player, and a Wildcard reaches same-named Blades', () => {
    const session = arenaSession()
    startNext(session, START_VOLLEY)
    runFor(session, BOSS_CONFIG.volleyWindUpMs + 100)
    const [first, second] = liveBlades(session)
    // Two Blades sharing a name is unlikely in play but must not break anything.
    second.rename(first.metadata.name as string)
    const name = first.metadata.name as string
    const rule = BLADE_NAME_RULES.find((candidate) => name.startsWith(candidate))!

    const result = session.submitCommand(`acc ${rule}* warden`)
    expect(result.status).toBe('success')
    for (const blade of [first, second]) {
      expect((blade.state as unknown as Body).thrown).toMatchObject({ targetObjectId: ARENA_IDS.boss })
      expect((blade.state as unknown as { immuneId: string }).immuneId).toBe('player')
    }
    runFor(session, 3000)
    expect(body(session, ARENA_IDS.boss).health).toBeLessThan(BOSS_CONFIG.maxHealth)
  })
})

describe('boss retreat and dash', () => {
  it.each([false, true])('dashes to the wall before it is stunned, unless hit on the way (hit: %s)', (hitOnTheWay) => {
    vi.spyOn(Math, 'random').mockReturnValue(NO_SWITCH)
    const session = arenaSession()
    const boss = body(session, ARENA_IDS.boss)
    Object.assign(boss, { x: 1500, y: 300, bossMode: 'dash', dashDirX: -1, dashDirY: 0 })
    Object.assign(body(session, 'player'), { x: 960, y: 690 })

    runFor(session, 200)
    expect(boss.bossMode).toBe('dash')
    if (hitOnTheWay) applyDamage(objectOf(session, ARENA_IDS.boss), 1, { fromX: 0, fromY: 300 })
    for (let tick = 0; tick < 300 && boss.bossMode === 'dash'; tick += 1) runFor(session, SIMULATION_TICK_MS)

    expect(boss.bossMode).toBe('recover')
    const gapToWall = boss.x - boss.colliderWidth / 2 - ROOM_LAYOUT.left
    if (hitOnTheWay) expect(gapToWall).toBeGreaterThan(100)
    else expect(gapToWall).toBeCloseTo(0, 0)
  })

  it.each([
    { wall: 'the room edge', inner: false },
    { wall: 'a wall inside the room', inner: true },
  ])('stops where its dash meets $wall at an angle, without sliding along it', ({ inner }) => {
    vi.spyOn(Math, 'random').mockReturnValue(NO_SWITCH)
    const session = arenaSession()
    const boss = body(session, ARENA_IDS.boss)
    if (inner) {
      const world = session.getWorldState()
      const room = world.rooms.find((candidate) => candidate.id === ARENA_IDS.room)!
      Object.assign(room, { walls: [{ x: 960, y: 100, width: 1728, height: 40 }] })
    }
    Object.assign(boss, { x: 1500, y: 350, bossMode: 'dash', dashDirX: -0.96, dashDirY: -0.28 })
    Object.assign(body(session, 'player'), { x: 200, y: 650 })

    for (let tick = 0; tick < 300 && boss.bossMode === 'dash'; tick += 1) runFor(session, SIMULATION_TICK_MS)
    expect(boss.bossMode).toBe('recover')
    expect(boss.x).toBeGreaterThan(800)
    const stoppedAt = { x: boss.x, y: boss.y }
    runFor(session, BOSS_CONFIG.recoverMs / 2)
    expect(boss.x).toBeCloseTo(stoppedAt.x)
    expect(boss.y).toBeCloseTo(stoppedAt.y)
  })

  it.each([false, true])('shakes the camera once when its dash crashes into a wall, not when a hit ends it (hit: %s)', (hit) => {
    vi.spyOn(Math, 'random').mockReturnValue(NO_SWITCH)
    const session = arenaSession()
    const boss = body(session, ARENA_IDS.boss)
    Object.assign(boss, { x: 1500, y: 300, bossMode: 'dash', dashDirX: -1, dashDirY: 0 })
    Object.assign(body(session, 'player'), { x: 960, y: 690 })
    const feedback = new CombatFeedback()
    feedback.update(session.getWorldState())

    runFor(session, 200)
    if (hit) applyDamage(objectOf(session, ARENA_IDS.boss), 1, { fromX: 0, fromY: 300 })
    const shakes = []
    for (let tick = 0; tick < 100; tick += 1) {
      runFor(session, SIMULATION_TICK_MS)
      feedback.update(session.getWorldState())
      shakes.push(...feedback.consumeCameraShakes())
    }
    expect(shakes).toEqual(hit ? [] : [{ ...BOSS_DASH_CRASH_SHAKE, roomId: ARENA_IDS.room }])
  })

  it.each([200, 330])('still reaches a player hugging the wall (Boss starting at y %i)', (bossY) => {
    vi.spyOn(Math, 'random').mockReturnValue(NO_SWITCH)
    const session = arenaSession()
    const boss = body(session, ARENA_IDS.boss)
    const player = body(session, 'player')
    player.health = player.maxHealth = 100
    Object.assign(boss, { x: 1400, y: bossY, bossMode: 'retreat', bossModeElapsedMs: BOSS_CONFIG.retreatMs })
    Object.assign(player, { x: 500, y: ROOM_LAYOUT.top })

    runFor(session, SIMULATION_TICK_MS)
    expect(boss.bossMode).toBe('dash')
    for (let tick = 0; tick < 300 && boss.bossMode === 'dash'; tick += 1) runFor(session, SIMULATION_TICK_MS)
    expect(player.health).toBe(100 - BOSS_CONFIG.dashDamage)
  })

  it('is stunned after its dash hits the player, then chases again', () => {
    vi.spyOn(Math, 'random').mockReturnValue(NO_SWITCH)
    const session = arenaSession()
    const boss = body(session, ARENA_IDS.boss)
    const player = body(session, 'player')
    player.health = player.maxHealth = 100
    Object.assign(boss, { x: 1000, y: 365, bossMode: 'dash', dashDirX: -1, dashDirY: 0 })
    Object.assign(player, { x: 890, y: 365 })

    runFor(session, SIMULATION_TICK_MS)
    expect(player.health).toBe(100 - BOSS_CONFIG.dashDamage)
    expect(boss.bossMode).toBe('recover')

    runFor(session, BOSS_CONFIG.recoverMs + SIMULATION_TICK_MS)
    expect(boss.bossMode).toBe('chase')
  })

  it('strikes the player in melee at once, with no wind-up', () => {
    vi.spyOn(Math, 'random').mockReturnValue(NO_SWITCH)
    const session = arenaSession()
    const boss = body(session, ARENA_IDS.boss)
    const player = body(session, 'player')
    player.health = player.maxHealth = 100
    Object.assign(boss, { x: 1000, y: 365 })
    Object.assign(player, { x: 890, y: 365 })

    runFor(session, SIMULATION_TICK_MS)
    expect(boss.preAttacking).toBeFalsy()
    expect(player.health).toBeLessThan(100)
  })
})

describe('boss melee reach', () => {
  it.each(['x', 'y'] as const)('strikes only within its own reach of its collider along %s', (axis) => {
    const strikesAtGap = (gap: number) => {
      const session = arenaSession()
      const boss = objectOf(session, ARENA_IDS.boss).state as unknown as Body & { width: number; height: number }
      const player = objectOf(session, 'player').state as unknown as typeof boss
      const size = axis === 'x' ? 'width' : 'height'
      player.x = boss.x
      player.y = boss.y
      player[axis] = boss[axis] + (boss[size] + player[size]) / 2 + gap
      return new CombatService().attack(session.getWorldState(), ARENA_IDS.boss).status
    }
    expect(strikesAtGap(BOSS_CONFIG.strikeReach - 1)).toBe('hit')
    expect(strikesAtGap(BOSS_CONFIG.strikeReach + 1)).toBe('no-target')
  })
})

describe('boss chase timer', () => {
  it('chases for a random time on entering the room, then starts an attack and rolls a new chase after it', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0)
    const session = arenaSession()
    const boss = body(session, ARENA_IDS.boss)
    Object.assign(body(session, 'player'), { x: 100, y: 365 })
    expect(boss.chaseRemainingMs).toBeNull()

    runFor(session, BOSS_CONFIG.chaseMinMs - 2 * SIMULATION_TICK_MS)
    expect(boss.bossMode).toBe('chase')
    runFor(session, 3 * SIMULATION_TICK_MS) // one spare tick for float rounding
    expect(boss.bossMode).toBe('volley')
    expect(boss.phaseDiff).toBe(-1)

    runFor(session, BOSS_CONFIG.volleyWindUpMs + BOSS_CONFIG.waves * BOSS_CONFIG.waveIntervalMs)
    expect(boss.bossMode).toBe('chase')
    expect(boss.chaseRemainingMs).toBeGreaterThan(BOSS_CONFIG.chaseMinMs - 2 * BOSS_CONFIG.waveIntervalMs)
  })

  it('rolls the chase length uniformly between the bounds', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5)
    const session = arenaSession()
    runFor(session, SIMULATION_TICK_MS)
    const expected = (BOSS_CONFIG.chaseMinMs + BOSS_CONFIG.chaseMaxMs) / 2 - SIMULATION_TICK_MS
    expect(body(session, ARENA_IDS.boss).chaseRemainingMs).toBeCloseTo(expected)
  })

  it('forces the volley once the retreat and dash lead by the limit, and counts it', () => {
    const session = arenaSession()
    body(session, ARENA_IDS.boss).phaseDiff = BOSS_CONFIG.maxPhaseDiff
    startNext(session, START_RETREAT)
    runFor(session, SIMULATION_TICK_MS)
    expect(body(session, ARENA_IDS.boss).bossMode).toBe('volley')
    expect(body(session, ARENA_IDS.boss).phaseDiff).toBe(BOSS_CONFIG.maxPhaseDiff - 1)
  })

  it('counts a retreat and dash start up by one', () => {
    const session = arenaSession()
    startNext(session, START_RETREAT)
    runFor(session, SIMULATION_TICK_MS)
    expect(body(session, ARENA_IDS.boss).bossMode).toBe('retreat')
    expect(body(session, ARENA_IDS.boss).phaseDiff).toBe(1)
  })

  it('picks at even odds inside the limit, and only the lagging attack at it', () => {
    const max = BOSS_CONFIG.maxPhaseDiff
    expect(pickNextAttack(0, () => 0.49, max)).toBe('volley')
    expect(pickNextAttack(0, () => 0.5, max)).toBe('retreat')
    expect(pickNextAttack(max - 1, () => 0.99, max)).toBe('retreat')
    expect(pickNextAttack(max, () => 0.99, max)).toBe('volley')
    expect(pickNextAttack(-max, () => 0, max)).toBe('retreat')
  })
})

describe('boss spawn hold', () => {
  function bossDistanceToPlayer(session: GameSession): number {
    const boss = body(session, ARENA_IDS.boss)
    const player = body(session, 'player')
    return Math.hypot(player.x - boss.x, player.y - boss.y)
  }

  it('stands still for a moment on coming into play, then chases', () => {
    vi.spyOn(Math, 'random').mockReturnValue(NO_SWITCH)
    const session = arenaSession({ keepSpawnHold: true })
    const boss = body(session, ARENA_IDS.boss)
    const start = { x: boss.x, y: boss.y }
    expect(BOSS_CONFIG.spawnHoldMs).toBeGreaterThan(0)

    runFor(session, BOSS_CONFIG.spawnHoldMs - 100)
    expect({ x: boss.x, y: boss.y }).toEqual(start)
    expect(boss.preAttacking ?? false).toBe(false)

    const before = bossDistanceToPlayer(session)
    runFor(session, 1100)
    expect(bossDistanceToPlayer(session)).toBeLessThan(before - 100)
  })

  it('stands still again once woken from dormant', () => {
    vi.spyOn(Math, 'random').mockReturnValue(NO_SWITCH)
    const session = arenaSession()
    const boss = body(session, ARENA_IDS.boss)
    session.setDormant(ARENA_IDS.boss, true)
    runFor(session, 100)
    session.setDormant(ARENA_IDS.boss, false)
    const start = { x: boss.x, y: boss.y }

    runFor(session, BOSS_CONFIG.spawnHoldMs - 100)
    expect({ x: boss.x, y: boss.y }).toEqual(start)
    runFor(session, 1100)
    expect({ x: boss.x, y: boss.y }).not.toEqual(start)
  })
})

describe('dormant warden (before its Boss Intro)', () => {
  it('stays put, is left out of ls and acc, and acts again once woken', () => {
    const session = arenaSession()
    const warden = body(session, ARENA_IDS.boss)
    const start = { x: warden.x, y: warden.y }
    session.setDormant(ARENA_IDS.boss, true)

    for (let tick = 0; tick < 60; tick += 1) session.update(SIMULATION_TICK_MS)
    expect({ x: warden.x, y: warden.y }).toEqual(start)
    expect(warden.health).toBe(warden.maxHealth)
    const state = session.getWorldState()
    const arena = state.rooms.find((room) => room.id === ARENA_IDS.room)!
    expect(getRoomDirectoryEntries(state, arena, true).join(' ')).not.toContain(ARENA_IDS.boss)
    expect(session.submitCommand(`acc dagger ${ARENA_IDS.boss}`).status).not.toBe('success')

    session.setDormant(ARENA_IDS.boss, false)
    expect(session.submitCommand(`acc dagger ${ARENA_IDS.boss}`).status).toBe('success')
    // Woken, it first stands still for its spawn hold.
    runFor(session, BOSS_CONFIG.spawnHoldMs + 1000)
    expect({ x: warden.x, y: warden.y }).not.toEqual(start)
  })
})
