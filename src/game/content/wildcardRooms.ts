import { HOME_AREA_IDS } from './homeArea.ts'
import { archer, dagger, targetDummy, type RoomDefinition } from './roomPieces.ts'

/**
 * The two rooms that teach the Wildcard before the arena: swarm (throw many things with one name pattern) and
 * reflect (send flying arrows back), which is what returning the warden's Blades takes.
 */
export const WILDCARD_ROOM_IDS = { swarm: 'swarm', reflect: 'reflect' } as const

/** Each knife lies just behind a dummy, as seen from the left, so a knife pulled to the player cuts through it. */
/** Three rows, all below the hint banner. */
export const SWARM_ROWS = [320, 460, 600] as const
export const SWARM_KNIFE_X = 1620
export const SWARM_DUMMY_X = 1440
export const SWARM_DUMMY_HEALTH = 30
export const swarmKnifeId = (index: number): string => `swarmknife${index + 1}`
export const swarmDummyId = (index: number): string => `swarmdummy${index + 1}`
export const SWARM_HINT = '* matches any part of a name. Pull every knife to you at once: acc knife* hacker'

/**
 * swarm: teaches the Wildcard. Three knives (`knife1` to `knife3`) lie on the far side, each just behind a dummy.
 * `acc knife* hacker` throws all three at once, and each cuts through the dummy in front of it on the way.
 */
export const SWARM_DEFINITION: RoomDefinition = {
  id: WILDCARD_ROOM_IDS.swarm,
  hint: SWARM_HINT,
  goal: 'Defeat all three dummies.',
  objects: SWARM_ROWS.flatMap((y, index) => [
    targetDummy(swarmDummyId(index), SWARM_DUMMY_X, y, { name: `dummy${index + 1}`, maxHealth: SWARM_DUMMY_HEALTH }),
    dagger(swarmKnifeId(index), SWARM_KNIFE_X, y, { name: `knife${index + 1}` }),
  ]),
  exit: {
    targetRoomId: WILDCARD_ROOM_IDS.reflect,
    label: WILDCARD_ROOM_IDS.reflect,
    requires: { kind: 'defeat', objectIds: SWARM_ROWS.map((_, index) => swarmDummyId(index)) },
  },
}

/**
 * Three archers, all out of range of the entrance (1300 px) so the player can read the hint first. archer1 stands
 * nearest and opens fire a few steps in; the other two, in the far corners, only once the player is about a third of
 * the way across, so the first arrows come one at a time (three at once would take all of the player's Health).
 */
export const REFLECT_ARCHERS = [
  { id: 'reflectarcher1', name: 'archer1', x: 1600, y: 390 },
  { id: 'reflectarcher2', name: 'archer2', x: 1740, y: 180 },
  { id: 'reflectarcher3', name: 'archer3', x: 1740, y: 600 },
] as const
export const REFLECT_HINT = 'Arrows have names while they fly. Open the prompt to stop time, then: acc arrow* archer1'

/**
 * reflect: teaches that flying arrows can be thrown, and with a Wildcard all at once, as the warden's Blades will be.
 * There is no weapon in the room; each archer falls to its own (and its neighbours') arrows.
 */
export const REFLECT_DEFINITION: RoomDefinition = {
  id: WILDCARD_ROOM_IDS.reflect,
  hint: REFLECT_HINT,
  goal: 'Defeat the three archers with their own arrows.',
  objects: REFLECT_ARCHERS.map(({ id, name, x, y }) => archer(id, x, y, { name })),
  exit: {
    targetRoomId: HOME_AREA_IDS.gate,
    label: HOME_AREA_IDS.gate,
    requires: { kind: 'defeat', objectIds: REFLECT_ARCHERS.map(({ id }) => id) },
  },
}
