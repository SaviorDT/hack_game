import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  getAllPrefabs,
  getPrefab,
  getPrefabInstances,
  propagatePrefabChanges,
  resetPrefabs,
  saveActivePrefabs,
  updatePrefab,
} from './prefabRegistry.ts'
import { getRoomObjectConfigs, resetAllRooms } from './roomRegistry.ts'
import { ARENA_IDS } from './arena.ts'

describe('Prefab Registry & Propagation', () => {
  beforeEach(() => {
    resetAllRooms()
    resetPrefabs()
  })

  it('lists default prefabs', () => {
    const prefabs = getAllPrefabs()
    expect(prefabs.length).toBeGreaterThanOrEqual(7)
    expect(getPrefab('guard')).toBeDefined()
    expect(getPrefab('boulder')).toBeDefined()
  })

  it('does not resize or re-health the arena Boss when the guard prefab changes', () => {
    const before = getRoomObjectConfigs(ARENA_IDS.room).find((o) => o.kind === 'boss')!
    propagatePrefabChanges('guard', { ...getPrefab('guard')!, maxHealth: 180, displayWidth: 190, displayHeight: 190, colliderWidth: 120 })
    const after = getRoomObjectConfigs(ARENA_IDS.room).find((o) => o.kind === 'boss')!
    expect(after).toMatchObject({
      maxHealth: before.maxHealth,
      displayWidth: before.displayWidth,
      colliderWidth: before.colliderWidth,
    })
  })

  it('updates prefab in registry', () => {
    const updated = updatePrefab('guard', { maxHealth: 160 })
    expect(updated.maxHealth).toBe(160)
    expect(getPrefab('guard')?.maxHealth).toBe(160)
  })

  // gate stands in for an active room full of guards (room, which has three, is unused for now).
  const GUARD_ROOM = 'gate'
  const GUARD_IDS = ['gateguard', 'gateguard_b']

  it('finds instances of a prefab across rooms', () => {
    const guardInstances = getPrefabInstances('guard')
    expect(guardInstances.length).toBeGreaterThan(0)
    const inRoom = guardInstances.filter((m) => m.roomId === GUARD_ROOM)
    expect(inRoom.length).toBe(GUARD_IDS.length)
  })

  it('propagatePrefabChanges updates all instances across rooms while preserving coordinates and id', () => {
    const guardPrefab = getPrefab('guard')!
    const crateWidthBefore = getRoomObjectConfigs(GUARD_ROOM).find((o) => o.id === 'gatecrate')!.displayWidth
    const updatedPrefab = {
      ...guardPrefab,
      maxHealth: 180,
      displayWidth: 190,
      displayHeight: 190,
      colliderWidth: 120,
    }

    const positionsBefore = Object.fromEntries(
      getRoomObjectConfigs(GUARD_ROOM)
        .filter((o) => GUARD_IDS.includes(o.id))
        .map((o) => [o.id, { x: o.x, y: o.y }]),
    )

    const result = propagatePrefabChanges('guard', updatedPrefab)
    expect(result.affectedRooms).toContain(GUARD_ROOM)
    expect(result.affectedInstanceCount).toBeGreaterThanOrEqual(GUARD_IDS.length)

    const roomObjects = getRoomObjectConfigs(GUARD_ROOM)
    for (const id of GUARD_IDS) {
      const guard = roomObjects.find((o) => o.id === id)!
      expect(guard.maxHealth).toBe(180)
      expect(guard.displayWidth).toBe(190)
      expect(guard.colliderWidth).toBe(120)
      // Positions should remain unchanged
      expect({ x: guard.x, y: guard.y }).toEqual(positionsBefore[id])
    }

    // Non-guard objects should NOT be changed
    expect(roomObjects.find((o) => o.id === 'gatecrate')!.displayWidth).toBe(crateWidthBefore)
  })

  describe('saveActivePrefabs', () => {
    it('persists serialized prefabs to /api/save-prefabs on success', async () => {
      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ success: true, path: '/fake/Prefab.ts' }),
      })

      const res = await saveActivePrefabs(mockFetch as any)
      expect(res.success).toBe(true)
      expect(mockFetch).toHaveBeenCalledWith('/api/save-prefabs', expect.objectContaining({
        method: 'POST',
      }))
    })

    it('returns error when server returns failure or non-200 status', async () => {
      const mockFetch = vi.fn().mockResolvedValue({
        ok: false,
        status: 500,
        statusText: 'Internal Server Error',
      })

      const res = await saveActivePrefabs(mockFetch as any)
      expect(res.success).toBe(false)
      expect(res.error).toContain('Server returned 500')
    })
  })
})
