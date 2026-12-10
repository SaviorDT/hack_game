import { TUTORIAL_ROOM_IDS } from './tutorialRoomIds.ts'
import { boulder, dagger, plate, targetDummy, type RoomDefinition } from './roomPieces.ts'
import { wallFromEdges } from '../domain/Room.ts'

export const FETCH_PIERCE_IDS = { fetch: 'fetch', pierce: 'pierce' } as const

export const FETCH_PLATE = { id: 'fetchplate', x: 300, y: 300 } as const
export const FETCH_BOULDER = { id: 'fetchboulder', x: 1450, y: 560 } as const
export const FETCH_HINT = 'Things you throw fly to their target, even a moving one. Bring the boulder to you: acc boulder hacker'

/**
 * fetch: teaches that a Throw follows its target, and that the player can be the target. A wall splits the room
 * with a gap at the bottom. The boulder sits on the far side, low, and its plate high on the near side, so a straight
 * throw hits the wall. Thrown at the player, it comes to them through the gap (following them if they move); from
 * there `acc boulder plate` is a straight line. Walking into the boulder does not move it.
 */
export const FETCH_DEFINITION: RoomDefinition = {
  id: FETCH_PIERCE_IDS.fetch,
  hint: FETCH_HINT,
  goal: 'Get the boulder onto the plate.',
  walls: [wallFromEdges(900, 80, 960, 440)],
  objects: [boulder(FETCH_BOULDER.id, FETCH_BOULDER.x, FETCH_BOULDER.y), plate(FETCH_PLATE.id, FETCH_PLATE.x, FETCH_PLATE.y)],
  exit: {
    targetRoomId: FETCH_PIERCE_IDS.pierce,
    label: FETCH_PIERCE_IDS.pierce,
    requires: { kind: 'pressed', plateIds: [FETCH_PLATE.id] },
  },
}

export const PIERCE_DUMMIES = [
  { id: 'piercedummy1', name: 'dummy1', x: 820, y: 420 },
  { id: 'piercedummy2', name: 'dummy2', x: 1060, y: 420 },
  { id: 'piercedummy3', name: 'dummy3', x: 1300, y: 420 },
] as const
export const PIERCE_DUMMY_HEALTH = 30
export const PIERCE_HINT = 'A thrown dagger flies through anything it is not aimed at.'

/**
 * pierce: teaches that a thrown dagger passes through what it is not aimed at and hurts it on the way. Three dummies
 * stand in a row between the player and the dagger; one throw aimed past them (at the player, or the last dummy)
 * takes all three down, while aiming at the first one spends the dagger on it.
 */
export const PIERCE_DEFINITION: RoomDefinition = {
  id: FETCH_PIERCE_IDS.pierce,
  hint: PIERCE_HINT,
  goal: 'Defeat all three dummies.',
  objects: [
    ...PIERCE_DUMMIES.map(({ id, name, x, y }) => targetDummy(id, x, y, { name, maxHealth: PIERCE_DUMMY_HEALTH })),
    dagger('piercedagger', 1600, 420),
  ],
  exit: {
    targetRoomId: TUTORIAL_ROOM_IDS.flyAround,
    label: TUTORIAL_ROOM_IDS.flyAround,
    requires: { kind: 'defeat', objectIds: PIERCE_DUMMIES.map(({ id }) => id) },
  },
}
