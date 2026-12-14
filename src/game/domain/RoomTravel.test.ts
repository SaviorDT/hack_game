import { describe, expect, it } from 'vitest'
import { BasicWorldObject } from './BasicWorldObject.ts'
import type { Room, RoomExit } from './Room.ts'
import { EDGE_ENTRY_INSET, edgeEntryOf, exitSideOf, oppositeSide, travelThroughExit } from './RoomTravel.ts'
import type { WorldState } from './WorldState.ts'

const BOUNDS = { left: 100, top: 100, right: 1100, bottom: 700 }
const PLAYER = { width: 50, height: 70 }

function room(id: string, extra: Partial<Room> = {}): Room {
  return { id, objectIds: [], exits: [], state: {}, bounds: BOUNDS, entry: { x: 300, y: 400 }, ...extra }
}

function worldWith(rooms: Room[], player: Record<string, unknown>): WorldState {
  const playerObject = new BasicWorldObject('player', rooms[0].id, { role: 'player' }, [], {
    ...PLAYER,
    ...player,
  } as never)
  return {
    rooms: rooms.map((r, index) => (index === 0 ? { ...r, objectIds: ['player'] } : r)),
    worldObjects: [playerObject],
    processInstances: [],
    currentRoomId: rooms[0].id,
    commandHistory: [],
    simulationTick: 0,
    outcome: 'playing',
  }
}

const rightExit: RoomExit = { targetRoomId: 'b', label: 'b', x: 1050, y: 400 }

describe('exitSideOf', () => {
  it('names the wall nearest to the Exit', () => {
    const a = room('a')
    expect(exitSideOf(a, rightExit)).toBe('right')
    expect(exitSideOf(a, { ...rightExit, x: 150 })).toBe('left')
    expect(exitSideOf(a, { ...rightExit, x: 600, y: 120 })).toBe('top')
    expect(exitSideOf(a, { ...rightExit, x: 600, y: 680 })).toBe('bottom')
    expect(exitSideOf({ ...a, bounds: undefined }, rightExit)).toBe('right')
  })

  it('pairs each side with the opposite one', () => {
    expect(oppositeSide('right')).toBe('left')
    expect(oppositeSide('left')).toBe('right')
    expect(oppositeSide('top')).toBe('bottom')
    expect(oppositeSide('bottom')).toBe('top')
  })
})

describe('edgeEntryOf', () => {
  const traveller = { x: 1020, y: 430, ...PLAYER }

  it('puts a traveller leaving through the right wall just inside the left wall, at the same height', () => {
    expect(edgeEntryOf(room('b'), 'right', traveller)).toEqual({ x: BOUNDS.left + PLAYER.width / 2 + EDGE_ENTRY_INSET, y: 430 })
  })

  it('handles the other three walls the same way, keeping the position along the wall inside the room', () => {
    const b = room('b')
    expect(edgeEntryOf(b, 'left', traveller)).toEqual({ x: BOUNDS.right - PLAYER.width / 2 - EDGE_ENTRY_INSET, y: 430 })
    expect(edgeEntryOf(b, 'bottom', traveller)).toEqual({ x: 1020, y: BOUNDS.top + PLAYER.height / 2 + EDGE_ENTRY_INSET })
    expect(edgeEntryOf(b, 'top', traveller)).toEqual({ x: 1020, y: BOUNDS.bottom - PLAYER.height / 2 - EDGE_ENTRY_INSET })
    expect(edgeEntryOf(b, 'right', { ...traveller, y: 2000 })?.y).toBe(BOUNDS.bottom - PLAYER.height / 2)
  })

  it('gives nothing when that spot is inside a wall, or the room has no bounds', () => {
    const walled = room('b', { walls: [{ x: BOUNDS.left + 40, y: 430, width: 60, height: 200 }] })
    expect(edgeEntryOf(walled, 'right', traveller)).toBeUndefined()
    expect(edgeEntryOf({ ...room('b'), bounds: undefined }, 'right', traveller)).toBeUndefined()
  })
})

describe('travelThroughExit', () => {
  it('brings the player in at the opposite wall, keeping their momentum, and reports the side', () => {
    const state = worldWith([room('a', { exits: [rightExit] }), room('b')], { x: 1020, y: 450, vx: 480, vy: -30 })
    expect(travelThroughExit(state, rightExit)).toEqual({ status: 'entered', roomId: 'b', side: 'right' })
    const player = state.worldObjects[0].state as unknown as Record<string, number>
    expect(state.currentRoomId).toBe('b')
    expect(player.x).toBe(BOUNDS.left + PLAYER.width / 2 + EDGE_ENTRY_INSET)
    expect(player.y).toBe(450)
    expect(player.vx).toBe(480)
    expect(player.vy).toBe(-30)
  })

  it('stops a player who arrives mid-Throw, so a self-throw does not carry them across the next room', () => {
    const state = worldWith([room('a', { exits: [rightExit] }), room('b')], { x: 1020, y: 450, vx: 1200, vy: 40, thrown: { targetId: 'r' } })
    travelThroughExit(state, rightExit)
    const player = state.worldObjects[0].state as unknown as Record<string, unknown>
    expect({ vx: player.vx, vy: player.vy, thrown: player.thrown }).toEqual({ vx: 0, vy: 0, thrown: null })
  })

  it("falls back to the room's entry point when the edge spot is blocked", () => {
    const walled = room('b', { walls: [{ x: BOUNDS.left + 40, y: 450, width: 60, height: 200 }] })
    const state = worldWith([room('a', { exits: [rightExit] }), walled], { x: 1020, y: 450, vx: 480, vy: 0 })
    travelThroughExit(state, rightExit)
    const player = state.worldObjects[0].state as unknown as Record<string, number>
    expect({ x: player.x, y: player.y }).toEqual({ x: 300, y: 400 })
  })
})
