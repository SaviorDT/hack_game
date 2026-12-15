import { HOME_AREA_IDS } from './homeArea.ts'
import { boulder, dagger, guard, plate, targetDummy, type RoomDefinition } from './roomPieces.ts'
import { WORLD_OBJECT_IDS } from './roomConstants.ts'
import { wallFromEdges } from '../domain/Room.ts'

export const FETCH_PIERCE_IDS = { fetch: 'fetch', pierce: 'pierce' } as const

export const FETCH_PLATE = { id: 'fetchplate', x: 300, y: 300 } as const
export const FETCH_BOULDER = { id: 'fetchboulder', x: 1450, y: 560 } as const

/**
 * fetch: teaches that a Throw follows its target, and that the player can be the target. A wall splits the room
 * with a gap at the bottom. The boulder sits on the far side, low, and its plate high on the near side, so a straight
 * throw hits the wall. Thrown at the player, it comes to them through the gap (following them if they move); from
 * there `acc boulder plate` is a straight line. Walking into the boulder does not move it.
 */
export const FETCH_DEFINITION: RoomDefinition = {
  id: FETCH_PIERCE_IDS.fetch,
  goal: 'Get the boulder onto the plate.',
  walls: [wallFromEdges(900, 80, 960, 440)],
  objects: [boulder(FETCH_BOULDER.id, FETCH_BOULDER.x, FETCH_BOULDER.y), plate(FETCH_PLATE.id, FETCH_PLATE.x, FETCH_PLATE.y)],
  exit: {
    targetRoomId: FETCH_PIERCE_IDS.pierce,
    label: 'next',
    requires: { kind: 'pressed', plateIds: [FETCH_PLATE.id] },
  },
}

export const PIERCE_DUMMIES = [
  { id: 'piercedummy1', name: 'dummy1', x: 820, y: 420 },
  { id: 'piercedummy2', name: 'dummy2', x: 1060, y: 420 },
  { id: 'piercedummy3', name: 'dummy3', x: 1300, y: 420 },
] as const
export const PIERCE_DUMMY_HEALTH = 2

/** The dummy that appears behind the player on `acc dagger hacker`; `x`/`y` only place it in the Level Editor. */
export const PIERCE_AMBUSH_DUMMY = { id: 'pierceambushdummy', name: 'dummy4', x: 160, y: 420 } as const
/** One Throw of the caught dagger defeats it. */
export const PIERCE_AMBUSH_DUMMY_HEALTH = 1

/** The guards that then come out of the top wall, in a row that one Throw along it can cut through. */
export const PIERCE_GUARDS = [
  { id: 'pierceguard1', name: 'guard_a', x: 1055, y: 170 },
  { id: 'pierceguard2', name: 'guard_b', x: 1297, y: 165 },
  { id: 'pierceguard3', name: 'guard_c', x: 1517, y: 170 },
] as const

/**
 * pierce: teaches that a thrown dagger passes through what it is not aimed at and hurts it on the way. Three dummies
 * stand in a row between the player and the dagger; one throw aimed past them (at the player, or the last dummy)
 * takes all three down, while aiming at the first one spends the dagger on it.
 *
 * All four dummies are `meleeImmune`: only a Throw hurts them, so stabbing cannot skip the lesson.
 *
 * Throwing a Weapon at the player also springs an ambush: `PIERCE_DUMMY_DELAY_MS` after they catch it a dummy appears
 * behind them, then (after `PIERCE_GUARD_DELAY_MS`) three guards at the top wall. The Exit waits for that dummy, not the guards.
 */
export const PIERCE_DEFINITION: RoomDefinition = {
  id: FETCH_PIERCE_IDS.pierce,
  goal: 'Defeat all the dummies.',
  objects: [
    ...PIERCE_DUMMIES.map(({ id, name, x, y }) => targetDummy(id, x, y, { name, maxHealth: PIERCE_DUMMY_HEALTH, meleeImmune: true })),
    dagger('piercedagger', 1600, 420),
    targetDummy(PIERCE_AMBUSH_DUMMY.id, PIERCE_AMBUSH_DUMMY.x, PIERCE_AMBUSH_DUMMY.y, {
      name: PIERCE_AMBUSH_DUMMY.name,
      maxHealth: PIERCE_AMBUSH_DUMMY_HEALTH,
      meleeImmune: true,
      ambush: { behindPlayer: true, afterCatch: true, order: 0, triggerId: WORLD_OBJECT_IDS.player },
    }),
    ...PIERCE_GUARDS.map(({ id, name, x, y }) =>
      guard(id, x, y, { name, ambush: { afterCatch: true, order: 1, triggerId: WORLD_OBJECT_IDS.player } })),
  ],
  exit: {
    targetRoomId: HOME_AREA_IDS.storage,
    label: 'next',
    requires: { kind: 'defeat', objectIds: [...PIERCE_DUMMIES, PIERCE_AMBUSH_DUMMY].map(({ id }) => id) },
  },
}
