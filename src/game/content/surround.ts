import type { Ambush } from '../domain/Ambush.ts'
import { ROOM_LAYOUT } from './roomConstants.ts'
import { ROOM_ENTRY, dagger, guard, type RoomDefinition } from './roomPieces.ts'

export const SURROUND_ROOM_ID = 'surround'

/** The guard in plain sight: throwing a Weapon at it springs the ambush. */
export const SURROUND_SENTRY_ID = `${SURROUND_ROOM_ID}sentry`

/** tutorial2's guard: one strike (5) kills the hacker, one `acc` Throw defeats it. */
const ONE_HIT_GUARD = { speed: 100, maxHealth: 1.5, strikeDamage: 5 } as const

/** The Ambushers are normal Guards that walk as slowly as the sentry. */
const AMBUSHER_SPEED = ONE_HIT_GUARD.speed

/**
 * The Ambushers, in the order they appear (`AMBUSH_SPAWN_GAP_MS` apart). `x`/`y` only place them in the Level Editor:
 * in play each appears on its wall at the point nearest the player.
 */
const AMBUSHERS: readonly { wall: Ambush['wall']; name: string; x: number; y: number }[] = [
  { wall: 'top', name: 'guard_a', x: ROOM_ENTRY.x, y: ROOM_LAYOUT.top + 80 },
  { wall: 'left', name: 'guard_b', x: ROOM_LAYOUT.left + 55, y: ROOM_ENTRY.y },
  { wall: 'bottom', name: 'guard_c', x: ROOM_ENTRY.x, y: ROOM_LAYOUT.bottom - 80 },
]

export const SURROUND_AMBUSHER_IDS = AMBUSHERS.map(({ wall }) => `${SURROUND_ROOM_ID}${wall}`)

/**
 * surround: tutorial2 again, but `acc dagger guard` brings three normal Guards out of the top, left and bottom
 * walls around the player. The dagger is spent on the first guard, so the way out is the side left open: the Exit on
 * the right, which needs only that first guard defeated.
 */
export const SURROUND_DEFINITION: RoomDefinition = {
  id: SURROUND_ROOM_ID,
  goal: 'Defeat the guard, then get out.',
  objects: [
    dagger(`${SURROUND_ROOM_ID}dagger`, 420, 600),
    guard(SURROUND_SENTRY_ID, 1500, 420, ONE_HIT_GUARD),
    ...AMBUSHERS.map(({ wall, name, x, y }, order) =>
      guard(SURROUND_AMBUSHER_IDS[order], x, y, {
        speed: AMBUSHER_SPEED,
        name,
        ambush: { wall, order, triggerId: SURROUND_SENTRY_ID },
      })),
  ],
  exit: {
    targetRoomId: 'gap',
    label: 'next',
    requires: { kind: 'defeat', objectIds: [SURROUND_SENTRY_ID] },
  },
}
