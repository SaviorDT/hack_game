import { wallFromEdges } from '../domain/Room.ts'
import { ARENA_PLATES } from './arena.ts'
import { archer, dagger, guard, plate, type RoomDefinition } from './roomPieces.ts'

/**
 * The two gap rooms, played right after tutorial2: the same room layout, first with guards (gap), then with
 * archers (volley). Both are crossed by throwing yourself: `acc hacker r`.
 */
export const GAP_ROOM_IDS = {
  guards: 'gap',
  archers: 'volley',
} as const

/** The two walls that close off the gap, each with a doorway in the middle (y 300 to 430). */
export const GAP_LAYOUT = { left: 620, right: 1300, doorTop: 300, doorBottom: 430, wallWidth: 60 } as const

/**
 * Where the gap's enemies stand: three along the top and three along the bottom of the gap, as far from the doorway
 * line (y 365) as the room allows (a guard is 160 px tall; the room runs from y 80 to 700).
 */
export const GAP_POST_Y = { top: 160, bottom: 620 } as const
const GAP_POSTS = [780, 960, 1140].flatMap((x) => [{ x, y: GAP_POST_Y.top }, { x, y: GAP_POST_Y.bottom }])

const gapPostIds = (prefix: string) => GAP_POSTS.map(({ x, y }, index) => ({ id: `${prefix}${index + 1}`, x, y }))

/**
 * volley's archers along the top and the bottom of the gap. They lead a walking player (`ARCHER_CONFIG`), so
 * crossing on foot takes arrows; a Throw is too fast for them. The walls keep both sides of the gap out of their aim.
 */
export const VOLLEY_ARCHERS = gapPostIds(`${GAP_ROOM_IDS.archers}archer`)

/**
 * gap's guards, where volley has its archers. They chase once the player reaches the near doorway (the default
 * `chaseStartX`), so walking through means fighting all six; a Throw is past them before they close in.
 */
export const GAP_GUARDS = gapPostIds(`${GAP_ROOM_IDS.guards}guard`)

/**
 * gap's guard speed. At 210 the guards still reach a self-throw mid-flight and stop it, even from the room's edge;
 * at 180 the Throw (at the ordinary `mv_speed`) outruns them, and they still catch a walker.
 */
export const GAP_GUARD_SPEED = 180

/** gap's dagger, close to the entry: a second way through (throw it at a guard) when a self-throw goes wrong. */
export const GAP_DAGGER = { id: `${GAP_ROOM_IDS.guards}dagger`, x: 420, y: 600 } as const

/** What the gap rooms call the arena's left (`7`) and right (`3`) plates. */
const GAP_PLATE_NAMES: Readonly<Record<string, string>> = { '7': 'l', '3': 'r' }

/** `l` and `r`, where the arena has its `7` and `3`: one on each side of the gap (`r` in front of the Exit). */
const gapPlates = (roomId: string) =>
  ARENA_PLATES.filter(({ name }) => name in GAP_PLATE_NAMES).map(({ name, x, y }) => {
    const gapName = GAP_PLATE_NAMES[name]
    return plate(`${roomId}${gapName}`, x, y, gapName)
  })

function gapWall(left: number): ReturnType<typeof wallFromEdges>[] {
  const right = left + GAP_LAYOUT.wallWidth
  return [wallFromEdges(left, 80, right, GAP_LAYOUT.doorTop), wallFromEdges(left, GAP_LAYOUT.doorBottom, right, 700)]
}

const GAP_WALLS = [...gapWall(GAP_LAYOUT.left), ...gapWall(GAP_LAYOUT.right - GAP_LAYOUT.wallWidth)]

/**
 * gap: teaches throwing yourself. A gap crosses the middle of the room between two walls with a doorway each, and
 * six guards wait in it. Walking in sets them all on you; `acc hacker r` crosses in one Throw and lands on the Exit,
 * which is open from the start. The dagger by the entry lets a player who got caught fight back or try again.
 */
export const GAP_DEFINITION: RoomDefinition = {
  id: GAP_ROOM_IDS.guards,
  goal: 'Get across the gap.',
  walls: GAP_WALLS,
  objects: [
    dagger(GAP_DAGGER.id, GAP_DAGGER.x, GAP_DAGGER.y),
    ...gapPlates(GAP_ROOM_IDS.guards),
    ...GAP_GUARDS.map(({ id, x, y }, index) =>
      guard(id, x, y, { name: `guard_${'abcdef'[index]}`, speed: GAP_GUARD_SPEED })),
  ],
  exit: { targetRoomId: GAP_ROOM_IDS.archers, label: 'next' },
}

/**
 * volley: the gap again, covered by a line of archers from above and below. Walking across takes arrows;
 * `acc hacker r` crosses in one Throw, too fast for them, and lands on the Exit, which is open from the start.
 */
export const VOLLEY_DEFINITION: RoomDefinition = {
  id: GAP_ROOM_IDS.archers,
  goal: 'Get across the gap.',
  walls: GAP_WALLS,
  objects: [
    ...gapPlates(GAP_ROOM_IDS.archers),
    ...VOLLEY_ARCHERS.map(({ id, x, y }) => archer(id, x, y)),
  ],
  exit: { targetRoomId: 'swarm', label: 'next' },
}

export const GAP_ROOMS: RoomDefinition[] = [GAP_DEFINITION, VOLLEY_DEFINITION]
