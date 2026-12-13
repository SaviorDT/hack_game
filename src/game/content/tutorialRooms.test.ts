import { describe, expect, it } from 'vitest'
import { createRoomSession } from './createRoomSession.ts'
import {
  createGameWorldState,
  getTutorialFeatureUnlocks,
  TUTORIAL_ROOM_IDS,
} from './tutorialRooms.ts'
import { HOME_AREA_IDS } from './homeArea.ts'
import { ROOM_OBJECTS } from './room.ts'
import { ROOM_IDS } from './roomConstants.ts'

const bindings = { up: ['arrowup'], down: ['arrowdown'], left: ['arrowleft'], right: ['arrowright'] }
const memoryStorage = { getItem: () => null, setItem: () => undefined } as unknown as Storage

describe('tutorial rooms', () => {
  it('unlocks command input in tutorial2 and keeps recorded commands hidden by default unless enabled', () => {
    expect(getTutorialFeatureUnlocks(null)).toEqual({ commandInput: false, recordedCommands: false })
    expect(getTutorialFeatureUnlocks(TUTORIAL_ROOM_IDS.move))
      .toEqual({ commandInput: false, recordedCommands: false })
    expect(getTutorialFeatureUnlocks(TUTORIAL_ROOM_IDS.throw))
      .toEqual({ commandInput: true, recordedCommands: false })
    expect(getTutorialFeatureUnlocks(TUTORIAL_ROOM_IDS.slowTime))
      .toEqual({ commandInput: true, recordedCommands: false })
    expect(getTutorialFeatureUnlocks(HOME_AREA_IDS.storage))
      .toEqual({ commandInput: true, recordedCommands: false })

    expect(getTutorialFeatureUnlocks(TUTORIAL_ROOM_IDS.throw, null, { allowRecordedCommands: true }))
      .toEqual({ commandInput: true, recordedCommands: false })
    expect(getTutorialFeatureUnlocks(TUTORIAL_ROOM_IDS.slowTime, null, { allowRecordedCommands: true }))
      .toEqual({ commandInput: true, recordedCommands: true })
    expect(getTutorialFeatureUnlocks(TUTORIAL_ROOM_IDS.move, TUTORIAL_ROOM_IDS.slowTime, { allowRecordedCommands: true }))
      .toEqual({ commandInput: true, recordedCommands: true })
    expect(getTutorialFeatureUnlocks(HOME_AREA_IDS.storage, null, { allowRecordedCommands: true }))
      .toEqual({ commandInput: true, recordedCommands: true })
  })

  it('starts the game in tutorial1 with the player there and nowhere else', () => {
    const state = createGameWorldState()
    expect(state.currentRoomId).toBe(TUTORIAL_ROOM_IDS.move)
    expect(state.rooms.find((room) => room.id === TUTORIAL_ROOM_IDS.slowTime)).toBeUndefined()
    expect(createGameWorldState(ROOM_OBJECTS, TUTORIAL_ROOM_IDS.slowTime)
      .rooms.find((room) => room.id === TUTORIAL_ROOM_IDS.slowTime)?.hint)
      .toBe('<Hold 8,9,0> record command')
    const holders = state.rooms.filter((candidate) => candidate.objectIds.includes('player')).map((candidate) => candidate.id)
    expect(holders).toEqual([TUTORIAL_ROOM_IDS.move])
    expect(new Set(state.worldObjects.map((worldObject) => worldObject.id)).size).toBe(state.worldObjects.length)
  })

  it('starts the game in specified startingRoomId with the player placed there and nowhere else', () => {
    for (const targetId of [HOME_AREA_IDS.storage, HOME_AREA_IDS.yard, ROOM_IDS.main, TUTORIAL_ROOM_IDS.flyAround, TUTORIAL_ROOM_IDS.throw]) {
      const state = createGameWorldState(ROOM_OBJECTS, targetId)
      expect(state.currentRoomId).toBe(targetId)
      const holders = state.rooms.filter((candidate) => candidate.objectIds.includes('player')).map((candidate) => candidate.id)
      expect(holders).toEqual([targetId])
      const playerObj = state.worldObjects.find((wo) => wo.id === 'player')
      expect(playerObj?.roomId).toBe(targetId)
    }
  })

  it('falls back to tutorial1 when an invalid startingRoomId is specified', () => {
    const state = createGameWorldState(ROOM_OBJECTS, 'non-existent-room-xyz')
    expect(state.currentRoomId).toBe(TUTORIAL_ROOM_IDS.move)
    const holders = state.rooms.filter((candidate) => candidate.objectIds.includes('player')).map((candidate) => candidate.id)
    expect(holders).toEqual([TUTORIAL_ROOM_IDS.move])
  })

  it('keeps room on its own as before for the editors and older tests', () => {
    const session = createRoomSession({ movementBindings: bindings, storage: memoryStorage })
    expect(session.getWorldState().currentRoomId).toBe(ROOM_IDS.main)
    expect(session.getWorldState().rooms.map((candidate) => candidate.id)).toEqual([ROOM_IDS.main, ROOM_IDS.end])
  })
})
