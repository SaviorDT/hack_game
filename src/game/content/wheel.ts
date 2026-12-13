import { TUTORIAL_ROOM_IDS } from './tutorialRoomIds.ts'
import { dagger, targetDummy, type RoomDefinition } from './roomPieces.ts'

/** Where wheel's Target Dummy stands. */
export const WHEEL_DUMMY = { id: 'dummy2', x: 960, y: 390, maxHealth: 200 } as const

export const WHEEL_HINT = 'One throw is not enough. Throw the dagger to yourself and keep the dummy between you: acc dagger hacker'

/**
 * wheel: a dagger on the left and a Target Dummy in the middle of the room, so the player can circle it and pull
 * the dagger through it again and again (each pass up to 50). Defeating the dummy opens the Exit on the right wall.
 */
export const WHEEL_DEFINITION: RoomDefinition = {
  id: TUTORIAL_ROOM_IDS.flyAround,
  hint: WHEEL_HINT,
  goal: 'Defeat the dummy, then walk into the exit.',
  objects: [
    dagger('wheeldagger', 614, 611),
    targetDummy(WHEEL_DUMMY.id, WHEEL_DUMMY.x, WHEEL_DUMMY.y, { maxHealth: WHEEL_DUMMY.maxHealth }),
  ],
  exit: {
    targetRoomId: 'storage',
    label: 'storage',
    requires: { kind: 'defeat', objectIds: [WHEEL_DUMMY.id] },
  },
}
