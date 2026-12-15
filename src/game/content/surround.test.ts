import { describe, expect, it } from 'vitest'
import type { GameSession } from '../application/GameSession.ts'
import { isDormant } from '../domain/Dormant.ts'
import { isOneHitGuard } from '../presentation/enemyLook.ts'
import { SIMULATION_TICK_MS } from '../simulation/TickSimulationEngine.ts'
import { AMBUSH_PLAYER_CLEARANCE, AMBUSH_SPAWN_GAP_MS } from './ambushConstants.ts'
import { createRoomSession } from './createRoomSession.ts'
import { ROOM_LAYOUT } from './roomConstants.ts'
import { SURROUND_AMBUSHER_IDS, SURROUND_ROOM_ID, SURROUND_SENTRY_ID } from './surround.ts'
import { createGameWorldState } from './tutorialRooms.ts'

type Body = { x: number; y: number; width: number; height: number; health: number; alive: boolean }

const start = () => createRoomSession({
  movementBindings: { up: ['w'], down: ['s'], left: ['a'], right: ['d'] },
  storage: { getItem: () => null, setItem: () => undefined } as unknown as Storage,
  worldState: createGameWorldState(undefined, SURROUND_ROOM_ID),
})
const object = (s: GameSession, id: string) => s.getWorldState().worldObjects.find((o) => o.id === id)!
const body = (s: GameSession, id: string) => object(s, id).state as unknown as Body
const tick = (s: GameSession) => s.update(SIMULATION_TICK_MS)
const run = (s: GameSession, ms: number) => { for (let t = 0; t < ms; t += SIMULATION_TICK_MS) tick(s) }
const awake = (s: GameSession) => SURROUND_AMBUSHER_IDS.filter((id) => !isDormant(object(s, id)))
const gap = (a: Body, b: Body) => Math.hypot(
  Math.max(0, Math.abs(a.x - b.x) - (a.width + b.width) / 2),
  Math.max(0, Math.abs(a.y - b.y) - (a.height + b.height) / 2),
)

/** Throws the dagger and notes where and when each Ambusher appears; the player is held still and kept alive. */
function spring(s: GameSession, at: { x: number; y: number }) {
  Object.assign(body(s, 'player'), at)
  tick(s)
  expect(s.submitCommand('acc dagger guard').status).toBe('success')
  const seen: { id: string; ms: number; spot: Body; gap: number }[] = []
  for (let ms = 0; seen.length < 3 && ms < 3 * AMBUSH_SPAWN_GAP_MS + 1000; ms += SIMULATION_TICK_MS) {
    Object.assign(body(s, 'player'), at, { health: 1000 })
    tick(s)
    for (const id of awake(s)) {
      if (!seen.some((entry) => entry.id === id)) {
        seen.push({ id, ms, spot: { ...body(s, id) }, gap: gap(body(s, id), body(s, 'player')) })
      }
    }
  }
  return seen
}

describe('surround', () => {
  it('follows tutorial2 and leads on to gap', () => {
    const { rooms } = createGameWorldState()
    expect(rooms.find((room) => room.id === 'tutorial2')!.exits[0].targetRoomId).toBe(SURROUND_ROOM_ID)
    expect(rooms.find((room) => room.id === SURROUND_ROOM_ID)!.exits[0].targetRoomId).toBe('gap')
  })

  it('keeps the ambushers out of play until the dagger is thrown at the guard', () => {
    const s = start()
    run(s, 2000)
    expect(awake(s)).toEqual([])
    expect(s.submitCommand('acc guard_a hacker').status).toBe('rejected')
    s.submitCommand('acc dagger hacker')
    run(s, 2000)
    expect(awake(s)).toEqual([])
    expect(body(s, 'player').alive).toBe(true)
  })

  it('brings One-Hit Guards out of the top, left and bottom walls level with the player, one gap apart', () => {
    const s = start()
    const at = { x: 700, y: 400 }
    const seen = spring(s, at)
    expect(seen.map(({ id }) => id)).toEqual(SURROUND_AMBUSHER_IDS)
    const [top, left, bottom] = seen.map(({ spot }) => spot)
    // They may have taken their first step by the end of the tick they appear in.
    expect(Math.abs(top.x - at.x)).toBeLessThan(5)
    expect(top.y - top.height / 2 - ROOM_LAYOUT.top).toBeLessThan(5)
    expect(Math.abs(left.y - at.y)).toBeLessThan(5)
    expect(left.x - left.width / 2 - ROOM_LAYOUT.left).toBeLessThan(5)
    expect(Math.abs(bottom.x - at.x)).toBeLessThan(5)
    expect(ROOM_LAYOUT.bottom - bottom.y - bottom.height / 2).toBeLessThan(5)
    for (const [i, { id, ms }] of seen.entries()) {
      expect(Math.abs(ms - i * AMBUSH_SPAWN_GAP_MS)).toBeLessThanOrEqual(2 * SIMULATION_TICK_MS)
      expect(isOneHitGuard(object(s, id), s.getWorldState())).toBe(true)
    }
  })

  it.each([[130, 120], [130, 660], [130, 400], [700, 120], [700, 660]])(
    'never appears on top of a player standing by a wall (%i, %i)',
    (x, y) => {
      const seen = spring(start(), { x, y })
      expect(seen).toHaveLength(3)
      for (const entry of seen) expect(entry.gap).toBeGreaterThan(AMBUSH_PLAYER_CLEARANCE - 5)
    },
  )

  it('kills a player who throws and stays, and lets one who runs for the exit through', () => {
    const stays = start()
    stays.submitCommand('acc dagger guard')
    run(stays, 3000)
    expect(body(stays, 'player').alive).toBe(false)

    const runs = start()
    runs.submitCommand('acc dagger guard')
    runs.keyDown('d')
    for (let t = 0; t < 6000 && runs.getWorldState().currentRoomId === SURROUND_ROOM_ID; t += SIMULATION_TICK_MS) tick(runs)
    expect(body(runs, SURROUND_SENTRY_ID).alive).toBe(false)
    expect(runs.getWorldState().currentRoomId).toBe('gap')
    expect(body(runs, 'player').alive).toBe(true)
  })
})
