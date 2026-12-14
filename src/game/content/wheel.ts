import { TUTORIAL_ROOM_IDS } from './tutorialRoomIds.ts'
import { GAP_ROOM_IDS } from './gapRooms.ts'
import { dagger, targetDummy, type RoomDefinition } from './roomPieces.ts'

/** Where wheel's Target Dummy stands. */
export const WHEEL_DUMMY = { id: 'dummy2', x: 960, y: 390, maxHealth: 2 } as const

/**
 * wheel: a dagger on the left and a Target Dummy in the middle of the room, so the player can circle it and pull
 * the dagger through it. Defeating the dummy opens the Exit on the right wall.
 */
export const WHEEL_DEFINITION: RoomDefinition = {
  id: TUTORIAL_ROOM_IDS.flyAround,
  goal: 'Defeat the dummy, then walk into the exit.',
  objects: [
    dagger('wheeldagger', 614, 611),
    targetDummy(WHEEL_DUMMY.id, WHEEL_DUMMY.x, WHEEL_DUMMY.y, { maxHealth: WHEEL_DUMMY.maxHealth }),
  ],
  exit: {
    targetRoomId: GAP_ROOM_IDS.guards,
    label: 'next',
    requires: { kind: 'defeat', objectIds: [WHEEL_DUMMY.id] },
  },
}
