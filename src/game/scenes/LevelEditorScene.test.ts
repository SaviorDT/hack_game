import { describe, expect, it, beforeEach, vi } from 'vitest'

vi.mock('phaser', () => {
  class MockScene {
    scene: { key: string }
    constructor(config?: { key: string }) {
      this.scene = { key: config?.key ?? 'mock-scene' }
    }
  }

  return {
    default: {
      Scene: MockScene,
      Scenes: {
        Events: {
          SHUTDOWN: 'shutdown',
        },
      },
      Display: {
        Color: {
          HexStringToColor: () => ({ color: 0 }),
        },
      },
    },
  }
})

import {
  getEditorRoomIds,
  getRoomDefinition,
  getRoomObjectConfigs,
  setRoomObjectConfigs,
  resetAllRooms,
  getNextRoomId,
  getPreviousRoomId,
  getActiveRoomIds,
  getUnusedRoomIds,
  isRoomUnused,
  removeRoomToUnused,
  insertRoomFromUnused,
  insertNewRoom,
  renameUnusedRoom,
  validateRoomId,
  getRoomContentSnapshot,
  createDefaultRoomDefinition,
} from '../content/roomRegistry.ts'
import { generateRoomSequenceSource } from '../content/roomSequenceSerializer.ts'
import { LevelEditorRoomBar, type LevelEditorRoomBarScene } from './levelEditorRoomBar.ts'
import { ROOM_IDS } from '../content/roomConstants.ts'
import { TUTORIAL_ROOM_IDS } from '../content/tutorialRooms.ts'
import { HOME_AREA_IDS } from '../content/homeArea.ts'
import { ARENA_IDS } from '../content/arena.ts'
import { wouldOverlapAnyEditorObject } from './levelEditorHistory.ts'
import { LevelEditorScene } from './LevelEditorScene.ts'
import { SceneManager } from './SceneManager.ts'
import type { RoomObjectConfig } from '../content/room.ts'

describe('LevelEditorScene & Room Registry', () => {
  beforeEach(() => {
    resetAllRooms()
  })

  describe('room registry enumeration and metadata', () => {
    it('enumerates all tutorial rooms, home area rooms and room in progression order', () => {
      const roomIds = getEditorRoomIds()
      expect(roomIds).toEqual([
        TUTORIAL_ROOM_IDS.move,       // tutorial1
        TUTORIAL_ROOM_IDS.throw,      // tutorial2
        TUTORIAL_ROOM_IDS.slowTime,   // tutorial3
        TUTORIAL_ROOM_IDS.mouseThrow, // tutorial4
        TUTORIAL_ROOM_IDS.selfThrow,  // tutorial5
        HOME_AREA_IDS.storage,        // storage
        HOME_AREA_IDS.yard,           // yard
        HOME_AREA_IDS.lane,           // lane
        HOME_AREA_IDS.gate,           // gate
        TUTORIAL_ROOM_IDS.flyAround,  // wheel
        ROOM_IDS.main,                // room
        ARENA_IDS.room,               // arena
      ])
      expect(roomIds.length).toBe(12)
    })

    it('returns valid room definitions for all editor rooms', () => {
      for (const roomId of getEditorRoomIds()) {
        const def = getRoomDefinition(roomId)
        expect(def, `Room definition should exist for ${roomId}`).toBeDefined()
        expect(def!.id).toBe(roomId)
        expect(def!.title).toBeDefined()
        expect(def!.goal).toBeDefined()
        expect(def!.exit).toBeDefined()
        expect(def!.exit.targetRoomId).toBeDefined()
      }
    })

    it('returns wall definitions for home area rooms with walls', () => {
      const homeDef = getRoomDefinition(TUTORIAL_ROOM_IDS.mouseThrow)
      expect(homeDef?.walls).toBeDefined()
      expect(homeDef!.walls!.length).toBeGreaterThan(0)

      const storageDef = getRoomDefinition(HOME_AREA_IDS.storage)
      expect(storageDef?.walls).toBeDefined()
      expect(storageDef!.walls!.length).toBeGreaterThan(0)

      const yardDef = getRoomDefinition(HOME_AREA_IDS.yard)
      expect(yardDef?.walls).toBeDefined()
      expect(yardDef!.walls!.length).toBeGreaterThan(0)

      const laneDef = getRoomDefinition(HOME_AREA_IDS.lane)
      expect(laneDef?.walls).toBeDefined()
      expect(laneDef!.walls!.length).toBeGreaterThan(0)

      const gateDef = getRoomDefinition(HOME_AREA_IDS.gate)
      expect(gateDef?.walls).toBeDefined()
      expect(gateDef!.walls!.length).toBeGreaterThan(0)
    })

    it('returns hints for tutorial rooms and room', () => {
      expect(getRoomDefinition(TUTORIAL_ROOM_IDS.move)?.hint).toContain('WASD')
      expect(getRoomDefinition(ROOM_IDS.main)?.hint).toContain('reach the next room')
    })
  })

  describe('active and unused room pools', () => {
    it('moves a room to unused and re-chains adjacent exits', () => {
      expect(removeRoomToUnused(TUTORIAL_ROOM_IDS.slowTime)).toBe(true)
      expect(getActiveRoomIds()).not.toContain(TUTORIAL_ROOM_IDS.slowTime)
      expect(getUnusedRoomIds()).toContain(TUTORIAL_ROOM_IDS.slowTime)
      expect(isRoomUnused(TUTORIAL_ROOM_IDS.slowTime)).toBe(true)
      expect(getRoomDefinition(TUTORIAL_ROOM_IDS.throw)?.exit.targetRoomId)
        .toBe(TUTORIAL_ROOM_IDS.mouseThrow)
    })

    it('inserts an unused room after the requested active room', () => {
      removeRoomToUnused(TUTORIAL_ROOM_IDS.slowTime)
      expect(insertRoomFromUnused(TUTORIAL_ROOM_IDS.slowTime, TUTORIAL_ROOM_IDS.throw)).toBe(true)
      expect(getActiveRoomIds()).toContain(TUTORIAL_ROOM_IDS.slowTime)
      expect(getUnusedRoomIds()).not.toContain(TUTORIAL_ROOM_IDS.slowTime)
      expect(getRoomDefinition(TUTORIAL_ROOM_IDS.throw)?.exit.targetRoomId)
        .toBe(TUTORIAL_ROOM_IDS.slowTime)
      expect(getRoomDefinition(TUTORIAL_ROOM_IDS.slowTime)?.exit.targetRoomId)
        .toBe(TUTORIAL_ROOM_IDS.mouseThrow)
    })

    it('inserts a new custom room and chains the final room to end', () => {
      const custom = createDefaultRoomDefinition('custom_test')
      expect(insertNewRoom(custom, ROOM_IDS.main)).toBe(true)
      expect(getActiveRoomIds()).toContain('custom_test')
      expect(getRoomDefinition(ROOM_IDS.main)?.exit.targetRoomId).toBe('custom_test')
      expect(getRoomDefinition('custom_test')?.exit).toMatchObject({
        targetRoomId: ARENA_IDS.room,
        endsGame: false,
      })
      expect(getRoomDefinition(ARENA_IDS.room)?.exit).toMatchObject({
        targetRoomId: ROOM_IDS.end,
        endsGame: true,
      })
    })

    it('never removes the last active room', () => {
      for (const roomId of [...getActiveRoomIds()].slice(0, -1)) {
        removeRoomToUnused(roomId)
      }
      const lastRoom = getActiveRoomIds()[0]
      expect(removeRoomToUnused(lastRoom)).toBe(false)
      expect(getActiveRoomIds()).toEqual([lastRoom])
    })

    it('reset restores the initial active pool and clears unused rooms', () => {
      removeRoomToUnused(TUTORIAL_ROOM_IDS.slowTime)
      insertNewRoom(createDefaultRoomDefinition('custom_reset'), ROOM_IDS.main)
      resetAllRooms()
      expect(getActiveRoomIds()).toHaveLength(12)
      expect(getUnusedRoomIds()).toEqual([])
      expect(getRoomDefinition(ARENA_IDS.room)?.exit).toMatchObject({
        targetRoomId: ROOM_IDS.end,
        endsGame: true,
      })
    })

    it('validates room IDs against empty, whitespace, uppercase, reserved, and duplicate names', () => {
      expect(validateRoomId('')).toMatchObject({ ok: false })
      expect(validateRoomId('   ')).toMatchObject({ ok: false })
      expect(validateRoomId('my room')).toMatchObject({ ok: false })
      expect(validateRoomId('MyRoom')).toMatchObject({ ok: false })
      expect(validateRoomId(ROOM_IDS.end)).toMatchObject({ ok: false })
      expect(validateRoomId(HOME_AREA_IDS.storage)).toMatchObject({ ok: false })
      expect(validateRoomId(HOME_AREA_IDS.storage, HOME_AREA_IDS.storage)).toEqual({ ok: true, id: HOME_AREA_IDS.storage })
      expect(validateRoomId('  vault_room  ')).toEqual({ ok: true, id: 'vault_room' })
    })

    it('renames a built-in unused room preserving objects, walls, goal, and exit requirements without duplicating player', () => {
      removeRoomToUnused(HOME_AREA_IDS.storage)
      const renamed = renameUnusedRoom(HOME_AREA_IDS.storage, 'vault')
      expect(renamed).toEqual({ ok: true, id: 'vault' })
      expect(getUnusedRoomIds()).toContain('vault')
      expect(getUnusedRoomIds()).not.toContain(HOME_AREA_IDS.storage)

      const def = getRoomDefinition('vault')
      expect(def?.id).toBe('vault')
      expect(def?.walls?.length).toBeGreaterThan(0)
      expect(def?.exit.requires).toEqual({ kind: 'pressed', plateIds: ['storageplate'] })

      const objs = getRoomObjectConfigs('vault')
      expect(objs.filter((o) => o.role === 'player')).toHaveLength(1)
      expect(objs.some((o) => o.id === 'storagecrate')).toBe(true)

      expect(insertRoomFromUnused('vault', TUTORIAL_ROOM_IDS.selfThrow)).toBe(true)
      expect(getRoomDefinition(TUTORIAL_ROOM_IDS.selfThrow)?.exit).toMatchObject({
        targetRoomId: 'vault',
        label: 'vault',
      })
      const snapshot = getRoomContentSnapshot()
      expect(snapshot.vault).toBeDefined()
      expect(snapshot[HOME_AREA_IDS.storage]).toBeUndefined()
      const sequenceSource = generateRoomSequenceSource(getActiveRoomIds(), getUnusedRoomIds(), snapshot)
      expect(sequenceSource).toContain('"vault"')
    })

    it('renames an unused custom room and rejects invalid rename targets', () => {
      insertNewRoom(createDefaultRoomDefinition('custom_alpha'), ROOM_IDS.main)
      removeRoomToUnused('custom_alpha')

      expect(renameUnusedRoom('custom_alpha', 'CustomBeta').ok).toBe(false)
      expect(renameUnusedRoom('custom_alpha', ROOM_IDS.main).ok).toBe(false)
      expect(renameUnusedRoom('custom_alpha', 'custom_beta')).toEqual({ ok: true, id: 'custom_beta' })
      expect(getUnusedRoomIds()).toContain('custom_beta')
      expect(getUnusedRoomIds()).not.toContain('custom_alpha')
    })
  })

  describe('room progression navigation (getNextRoomId & getPreviousRoomId)', () => {
    it('navigates sequentially forward through all rooms and wraps around', () => {
      let current: string = TUTORIAL_ROOM_IDS.move
      current = getNextRoomId(current)
      expect(current).toBe(TUTORIAL_ROOM_IDS.throw)
      current = getNextRoomId(current)
      expect(current).toBe(TUTORIAL_ROOM_IDS.slowTime)
      current = getNextRoomId(current)
      expect(current).toBe(TUTORIAL_ROOM_IDS.mouseThrow)
      current = getNextRoomId(current)
      expect(current).toBe(TUTORIAL_ROOM_IDS.selfThrow)
      current = getNextRoomId(current)
      expect(current).toBe(HOME_AREA_IDS.storage)
      current = getNextRoomId(current)
      expect(current).toBe(HOME_AREA_IDS.yard)
      current = getNextRoomId(current)
      expect(current).toBe(HOME_AREA_IDS.lane)
      current = getNextRoomId(current)
      expect(current).toBe(HOME_AREA_IDS.gate)
      current = getNextRoomId(current)
      expect(current).toBe(TUTORIAL_ROOM_IDS.flyAround)
      current = getNextRoomId(current)
      expect(current).toBe(ROOM_IDS.main)
      current = getNextRoomId(current)
      expect(current).toBe(ARENA_IDS.room)
      current = getNextRoomId(current)
      expect(current).toBe(TUTORIAL_ROOM_IDS.move)
    })

    it('navigates sequentially backward through all rooms and wraps around', () => {
      let current: string = TUTORIAL_ROOM_IDS.move
      current = getPreviousRoomId(current)
      expect(current).toBe(ARENA_IDS.room)
      current = getPreviousRoomId(current)
      expect(current).toBe(ROOM_IDS.main)
      current = getPreviousRoomId(current)
      expect(current).toBe(TUTORIAL_ROOM_IDS.flyAround)
      current = getPreviousRoomId(current)
      expect(current).toBe(HOME_AREA_IDS.gate)
      current = getPreviousRoomId(current)
      expect(current).toBe(HOME_AREA_IDS.lane)
      current = getPreviousRoomId(current)
      expect(current).toBe(HOME_AREA_IDS.yard)
      current = getPreviousRoomId(current)
      expect(current).toBe(HOME_AREA_IDS.storage)
      current = getPreviousRoomId(current)
      expect(current).toBe(TUTORIAL_ROOM_IDS.selfThrow)
      current = getPreviousRoomId(current)
      expect(current).toBe(TUTORIAL_ROOM_IDS.mouseThrow)
      current = getPreviousRoomId(current)
      expect(current).toBe(TUTORIAL_ROOM_IDS.slowTime)
      current = getPreviousRoomId(current)
      expect(current).toBe(TUTORIAL_ROOM_IDS.throw)
      current = getPreviousRoomId(current)
      expect(current).toBe(TUTORIAL_ROOM_IDS.move)
    })
  })

  describe('room object configurations and syncing', () => {
    it('returns initial objects for all rooms', () => {
      // tutorial1 includes player + doorway
      const tut1Objs = getRoomObjectConfigs(TUTORIAL_ROOM_IDS.move)
      expect(tut1Objs.some((o) => o.role === 'player')).toBe(true)

      // tutorial2 includes dagger and sentry
      const tut2Objs = getRoomObjectConfigs(TUTORIAL_ROOM_IDS.throw)
      expect(tut2Objs.some((o) => o.role === 'weapon')).toBe(true)
      expect(tut2Objs.some((o) => o.role === 'enemy' || o.role === 'guard')).toBe(true)

      // storage includes crate and plate
      const storageObjs = getRoomObjectConfigs(HOME_AREA_IDS.storage)
      expect(storageObjs.some((o) => o.kind === 'crate')).toBe(true)
      expect(storageObjs.some((o) => o.kind === 'plate')).toBe(true)

      // yard includes crate, plate (or archer) and dagger
      const yardObjs = getRoomObjectConfigs(HOME_AREA_IDS.yard)
      expect(yardObjs.some((o) => o.role === 'weapon')).toBe(true)

      // room includes player, guard, and dagger
      const roomObjs = getRoomObjectConfigs(ROOM_IDS.main)
      expect(roomObjs.some((o) => o.role === 'player')).toBe(true)
      expect(roomObjs.some((o) => o.role === 'enemy' || o.role === 'guard')).toBe(true)
      expect(roomObjs.some((o) => o.role === 'weapon')).toBe(true)
    })

    it('serves the arena from its definition, keeping the Boss and its settings through setRoomObjectConfigs', () => {
      const objects = getRoomObjectConfigs(ARENA_IDS.room)
      expect(objects.filter((o) => o.kind === 'boss')).toHaveLength(1)
      expect(objects.filter((o) => o.kind === 'plate').map((o) => o.name).sort()).toEqual(['b', 'bl', 'br', 'l', 'r', 't', 'tl', 'tr'])
      expect(getRoomDefinition(ARENA_IDS.room)?.exit).toMatchObject({ targetRoomId: ROOM_IDS.end, endsGame: true })

      const moved = objects.map((o) => (o.kind === 'boss' ? { ...o, x: 900 } : o))
      setRoomObjectConfigs(ARENA_IDS.room, moved)
      expect(getRoomObjectConfigs(ARENA_IDS.room).find((o) => o.kind === 'boss')).toMatchObject({ x: 900, maxHealth: 300, strikeDamage: 40 })

      resetAllRooms()
      expect(getRoomObjectConfigs(ARENA_IDS.room).find((o) => o.kind === 'boss')?.x).not.toBe(900)
    })

    it('serves wheel from its definition: a dagger and a Target Dummy, and an Exit on the right wall', () => {
      const objects = getRoomObjectConfigs(TUTORIAL_ROOM_IDS.flyAround)
      expect(objects.map((o) => o.kind ?? o.role).sort()).toEqual(['dummy', 'weapon'])
      expect(objects.find((o) => o.kind === 'dummy')?.maxHealth).toBe(200)
      expect(getRoomDefinition(TUTORIAL_ROOM_IDS.flyAround)?.exit).toMatchObject({ targetRoomId: ROOM_IDS.main })

      setRoomObjectConfigs(TUTORIAL_ROOM_IDS.flyAround, [])
      expect(getRoomObjectConfigs(TUTORIAL_ROOM_IDS.flyAround)).toHaveLength(0)
      resetAllRooms()
      expect(getRoomObjectConfigs(TUTORIAL_ROOM_IDS.flyAround)).toHaveLength(2)
    })

    it('persists modified object configurations in memory with setRoomObjectConfigs', () => {
      const customStorageObjs: RoomObjectConfig[] = [
        {
          id: 'custom-crate-1',
          role: 'object',
          kind: 'crate',
          x: 400,
          y: 400,
          displayWidth: 80,
          displayHeight: 80,
        },
      ]

      setRoomObjectConfigs(HOME_AREA_IDS.storage, customStorageObjs)
      const updated = getRoomObjectConfigs(HOME_AREA_IDS.storage)
      expect(updated).toEqual(customStorageObjs)
    })

    it('resets all mutated room configurations cleanly with resetAllRooms', () => {
      const originalStorage = [...getRoomObjectConfigs(HOME_AREA_IDS.storage)]
      const originalRoom = [...getRoomObjectConfigs(ROOM_IDS.main)]

      setRoomObjectConfigs(HOME_AREA_IDS.storage, [])
      setRoomObjectConfigs(ROOM_IDS.main, [])

      expect(getRoomObjectConfigs(HOME_AREA_IDS.storage)).toHaveLength(0)
      expect(getRoomObjectConfigs(ROOM_IDS.main)).toHaveLength(0)

      resetAllRooms()

      expect(getRoomObjectConfigs(HOME_AREA_IDS.storage)).toEqual(originalStorage)
      expect(getRoomObjectConfigs(ROOM_IDS.main)).toEqual(originalRoom)
    })
  })

  describe('level editor collision with pressure plates', () => {
    it('allows candidates to overlap pressure plates without collision conflicts', () => {
      const existing = [
        { id: 'plate1', role: 'object' as const, kind: 'plate', x: 400, y: 400, scaleX: 1, scaleY: 1 },
      ]

      // Placing a crate over the plate
      const crateOverPlate = wouldOverlapAnyEditorObject('crate1', 'object', 400, 400, 1, 1, existing)
      expect(crateOverPlate).toBe(false)

      // Placing a player over the plate
      const playerOverPlate = wouldOverlapAnyEditorObject('player', 'player', 400, 400, 1, 1, existing)
      expect(playerOverPlate).toBe(false)
    })

    it('allows candidate pressure plates to be placed over existing solid objects', () => {
      const existing = [
        { id: 'crate1', role: 'object' as const, kind: 'crate', x: 400, y: 400, scaleX: 1, scaleY: 1 },
      ]

      // Candidate is a plate at the same position
      const plateOverCrate = wouldOverlapAnyEditorObject(
        'plate1',
        'object',
        400,
        400,
        1,
        1,
        existing,
        undefined,
        undefined,
        undefined,
        'plate',
      )
      expect(plateOverCrate).toBe(false)
    })

    it('still detects collision between two solid obstacles (e.g. crate over boulder)', () => {
      const existing = [
        { id: 'boulder1', role: 'object' as const, kind: 'boulder', x: 400, y: 400, scaleX: 1, scaleY: 1 },
      ]

      const crateOverBoulder = wouldOverlapAnyEditorObject('crate1', 'object', 400, 400, 1, 1, existing)
      expect(crateOverBoulder).toBe(true)
    })
  })

  describe('LevelEditorScene initialization', () => {
    it('instantiates LevelEditorScene with level-editor key and default room', () => {
      const scene = new LevelEditorScene()
      expect(scene.scene.key).toBe('level-editor')
      expect(scene.getCurrentRoomId()).toBe(ROOM_IDS.main)
    })

    it('initializes currentRoomId when passed via init({ roomId })', () => {
      const scene = new LevelEditorScene()
      scene.init({ roomId: HOME_AREA_IDS.storage })
      expect(scene.getCurrentRoomId()).toBe(HOME_AREA_IDS.storage)
    })

    it('ignores invalid roomId in init() and falls back to default room', () => {
      const scene = new LevelEditorScene()
      scene.init({ roomId: 'non-existent-room-99' })
      expect(scene.getCurrentRoomId()).toBe(ROOM_IDS.main)
    })

    it('returnToGame() starts game with currentRoomId when SceneManager is not bound', () => {
      const scene = new LevelEditorScene()
      scene.init({ roomId: HOME_AREA_IDS.yard })
      const startMock = vi.fn()
        ; (scene as any).scene = { key: 'level-editor', start: startMock }

      scene.returnToGame()
      expect(startMock).toHaveBeenCalledWith('game', { startingRoomId: HOME_AREA_IDS.yard })
    })

    it('returnToGame() calls SceneManager.exitEditor with startingRoomId when SceneManager exists', () => {
      const scene = new LevelEditorScene()
      scene.init({ roomId: HOME_AREA_IDS.storage })
      const exitEditorMock = vi.fn()
      const getSpy = vi.spyOn(SceneManager, 'get').mockReturnValue({ exitEditor: exitEditorMock } as unknown as SceneManager)

      scene.returnToGame()
      expect(exitEditorMock).toHaveBeenCalledWith({ startingRoomId: HOME_AREA_IDS.storage })
      getSpy.mockRestore()
    })
  })

  describe('LevelEditorRoomBar rename on insert', () => {
    function createMockRoomBarScene(initialRoomId: string) {
      let currentRoomId = initialRoomId
      const createdTexts: Array<{ text: string; handlers: Record<string, (p?: unknown) => void>; destroyed: boolean }> = []
      const makeObj = (initialText = '') => {
        const obj = {
          text: initialText,
          width: initialText.length * 10 + 14,
          handlers: {} as Record<string, (p?: unknown) => void>,
          destroyed: false,
          setOrigin() { return obj },
          setDepth() { return obj },
          setInteractive() { return obj },
          setStrokeStyle() { return obj },
          setText(next: string) { obj.text = next; return obj },
          on(event: string, fn: (p?: unknown) => void) { obj.handlers[event] = fn; return obj },
          destroy() { obj.destroyed = true },
        }
        return obj
      }

      const selectRoomSpy = vi.fn((roomId: string) => {
        currentRoomId = roomId
      })
      const syncSpy = vi.fn(() => [])

      const scene: LevelEditorRoomBarScene = {
        add: {
          text: (_x: number, _y: number, label: string) => {
            const obj = makeObj(label)
            createdTexts.push(obj)
            return obj as unknown as Phaser.GameObjects.Text
          },
          rectangle: () => makeObj() as unknown as Phaser.GameObjects.Rectangle,
        } as unknown as Phaser.GameObjects.GameObjectFactory,
        getCurrentRoomId: () => currentRoomId,
        syncCurrentRoomObjects: syncSpy,
        selectRoom: selectRoomSpy,
        selectPreviousRoom: vi.fn(),
        selectNextRoom: vi.fn(),
        enterPrefabMode: vi.fn(),
      }

      const clickText = (label: string) => {
        const match = [...createdTexts].reverse().find((item) => !item.destroyed && item.text === label)
        if (!match) throw new Error(`Button "${label}" not found`)
        match.handlers.pointerdown?.({})
      }

      const hasActiveText = (predicate: (text: string) => boolean) =>
        createdTexts.some((item) => !item.destroyed && predicate(item.text))

      return { scene, selectRoomSpy, syncSpy, clickText, hasActiveText }
    }

    it('renames an unused room during + INSERT TO GAME and selects it without stale sync', () => {
      removeRoomToUnused(HOME_AREA_IDS.storage)
      const promptMock = vi.fn().mockReturnValueOnce('vault')
      vi.stubGlobal('window', { prompt: promptMock })
      try {
        const mock = createMockRoomBarScene(HOME_AREA_IDS.storage)
        const bar = new LevelEditorRoomBar(mock.scene)
        bar.build()

        mock.clickText('+ INSERT TO GAME')
        expect(mock.hasActiveText((t) => t === `INSERT ${HOME_AREA_IDS.storage} AFTER`)).toBe(true)

        mock.clickText('RENAME')
        expect(promptMock).toHaveBeenCalled()
        expect(mock.hasActiveText((t) => t === 'INSERT vault AFTER')).toBe(true)
        expect(mock.hasActiveText((t) => t === 'NAME: vault')).toBe(true)

        mock.clickText(TUTORIAL_ROOM_IDS.selfThrow)
        expect(mock.syncSpy).toHaveBeenCalledTimes(1)
        expect(mock.selectRoomSpy).toHaveBeenCalledWith('vault', false)
        expect(getActiveRoomIds()).toContain('vault')
        expect(getUnusedRoomIds()).not.toContain('vault')
        expect(getUnusedRoomIds()).not.toContain(HOME_AREA_IDS.storage)
        expect(getRoomDefinition(TUTORIAL_ROOM_IDS.selfThrow)?.exit).toMatchObject({
          targetRoomId: 'vault',
          label: 'vault',
        })
      } finally {
        vi.unstubAllGlobals()
      }
    })

    it('shows inline validation error on invalid rename and leaves room unchanged on cancel', () => {
      removeRoomToUnused(HOME_AREA_IDS.storage)
      const promptMock = vi.fn().mockReturnValueOnce('Bad Name')
      vi.stubGlobal('window', { prompt: promptMock })
      try {
        const mock = createMockRoomBarScene(HOME_AREA_IDS.storage)
        const bar = new LevelEditorRoomBar(mock.scene)
        bar.build()

        mock.clickText('+ INSERT TO GAME')
        mock.clickText('RENAME')
        expect(mock.hasActiveText((t) => t.includes('cannot contain spaces'))).toBe(true)
        expect(mock.hasActiveText((t) => t === `NAME: ${HOME_AREA_IDS.storage}`)).toBe(true)

        mock.clickText('CANCEL')
        expect(getUnusedRoomIds()).toContain(HOME_AREA_IDS.storage)
        expect(getActiveRoomIds()).not.toContain(HOME_AREA_IDS.storage)
      } finally {
        vi.unstubAllGlobals()
      }
    })

    it('allows renaming when inserting via + INSERT unused pill or + NEW EMPTY LEVEL', () => {
      removeRoomToUnused(HOME_AREA_IDS.yard)
      const promptMock = vi.fn()
        .mockReturnValueOnce('courtyard')
        .mockReturnValueOnce('secret_room')
      vi.stubGlobal('window', { prompt: promptMock })
      try {
        const mock = createMockRoomBarScene(ROOM_IDS.main)
        const bar = new LevelEditorRoomBar(mock.scene)
        bar.build()

        mock.clickText('+ INSERT')
        mock.clickText(HOME_AREA_IDS.yard)
        mock.clickText('RENAME')
        mock.clickText(ROOM_IDS.main)
        expect(getActiveRoomIds()).toContain('courtyard')
        expect(getUnusedRoomIds()).not.toContain(HOME_AREA_IDS.yard)

        mock.clickText('+ INSERT')
        mock.clickText('+ NEW EMPTY LEVEL')
        mock.clickText('RENAME')
        mock.clickText('courtyard')
        expect(getActiveRoomIds()).toContain('secret_room')
        expect(getRoomDefinition('courtyard')?.exit).toMatchObject({
          targetRoomId: 'secret_room',
          label: 'secret_room',
        })
        expect(getRoomObjectConfigs('secret_room').some((o) => o.id === 'secret_room-dagger')).toBe(true)
      } finally {
        vi.unstubAllGlobals()
      }
    })
  })
})
