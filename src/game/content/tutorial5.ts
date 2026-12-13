import { wallFromEdges } from '../domain/Room.ts'
import { TUTORIAL_ROOM_IDS } from './tutorialRoomIds.ts'
import { HOME_AREA_IDS } from './homeArea.ts'
import { ARENA_PLATES } from './arena.ts'
import { archer, plate, type RoomDefinition } from './roomPieces.ts'

/** The two walls that close off the gap, each with a doorway in the middle (y 300 to 430). */
export const TUTORIAL5_GAP = { left: 620, right: 1300, doorTop: 300, doorBottom: 430, wallWidth: 60 } as const

/**
 * The line of archers along the top and the bottom of the gap. They lead a walking player (`ARCHER_CONFIG`), so
 * crossing on foot takes arrows; a Throw is too fast for them. The walls keep both sides of the gap out of their aim.
 */
export const TUTORIAL5_ARCHERS = [780, 960, 1140].flatMap((x, index) => [
  { id: `tutorial5archer${index * 2 + 1}`, x, y: 170 },
  { id: `tutorial5archer${index * 2 + 2}`, x, y: 610 },
])

/** The arena's `l` and `r`, in their arena places: one on each side of the gap (`r` in front of the Exit). */
export const TUTORIAL5_PLATES = ARENA_PLATES.filter(({ name }) => name === 'l' || name === 'r').map(
  ({ name, x, y }) => ({ id: `tutorial5${name}`, name, x, y }),
)

export const TUTORIAL5_HINT = 'Archers aim ahead of anyone on foot. Throw yourself across: acc hacker r'

function gapWall(left: number): ReturnType<typeof wallFromEdges>[] {
  const right = left + TUTORIAL5_GAP.wallWidth
  return [wallFromEdges(left, 80, right, TUTORIAL5_GAP.doorTop), wallFromEdges(left, TUTORIAL5_GAP.doorBottom, right, 700)]
}

/**
 * tutorial5: teaches throwing yourself. A gap crosses the middle of the room between two walls with a doorway each,
 * and a line of archers covers it from above and below. Walking across takes arrows; `acc hacker r` crosses in one
 * Throw, too fast for them, and lands on the Exit, which is open from the start.
 */
export const TUTORIAL5_DEFINITION: RoomDefinition = {
  id: TUTORIAL_ROOM_IDS.selfThrow,
  hint: TUTORIAL5_HINT,
  goal: 'Get across the gap.',
  walls: [...gapWall(TUTORIAL5_GAP.left), ...gapWall(TUTORIAL5_GAP.right - TUTORIAL5_GAP.wallWidth)],
  objects: [
    ...TUTORIAL5_PLATES.map(({ id, name, x, y }) => plate(id, x, y, name)),
    ...TUTORIAL5_ARCHERS.map(({ id, x, y }) => archer(id, x, y)),
  ],
  exit: { targetRoomId: HOME_AREA_IDS.storage, label: HOME_AREA_IDS.storage },
}
