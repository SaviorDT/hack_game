import { wallFromEdges } from '../domain/Room.ts'
import { HOME_AREA_IDS } from './homeArea.ts'
import { archer, dagger, plate, rat, targetDummy, type RoomDefinition } from './roomPieces.ts'

/**
 * The rooms that teach the Wildcard before the arena: swarm (throw many things with one name pattern), nest (throw
 * many enemies to one place, then one dagger through them all) and reflect (send flying arrows back), which is what
 * returning the warden's Blades takes.
 */
export const WILDCARD_ROOM_IDS = { swarm: 'swarm', nest: 'nest', reflect: 'reflect' } as const

/** Each knife lies just behind a dummy, as seen from the left, so a knife pulled to the player cuts through it. */
/** Three rows, all below the hint banner. */
export const SWARM_ROWS = [320, 460, 600] as const
export const SWARM_KNIFE_X = 1620
export const SWARM_DUMMY_X = 1440
export const SWARM_DUMMY_HEALTH = 2
export const swarmKnifeId = (index: number): string => `swarmknife${index + 1}`
export const swarmDummyId = (index: number): string => `swarmdummy${index + 1}`
export const SWARM_HINT = 'try: acc dagger* hacker'
export const SWARM_RAT = { id: 'swarmrat', name: 'rat', x: 1150, y: 240 } as const

/**
 * swarm: teaches the Wildcard. Three knives (`dagger1` to `dagger3`) lie on the far side, each just behind a dummy.
 * `acc dagger* hacker` throws all three at once, and each cuts through the dummy in front of it on the way.
 * One Rat scurries about; the Exit does not wait for it.
 */
export const SWARM_DEFINITION: RoomDefinition = {
  id: WILDCARD_ROOM_IDS.swarm,
  hint: SWARM_HINT,
  goal: 'Defeat all three dummies.',
  objects: [
    ...SWARM_ROWS.flatMap((y, index) => [
      targetDummy(swarmDummyId(index), SWARM_DUMMY_X, y, { name: `dummy${index + 1}`, maxHealth: SWARM_DUMMY_HEALTH }),
      dagger(swarmKnifeId(index), SWARM_KNIFE_X, y, { name: `dagger${index + 1}` }),
    ]),
    rat(SWARM_RAT.id, SWARM_RAT.x, SWARM_RAT.y, { name: SWARM_RAT.name }),
  ],
  exit: {
    targetRoomId: WILDCARD_ROOM_IDS.nest,
    label: 'next',
    requires: { kind: 'defeat', objectIds: SWARM_ROWS.map((_, index) => swarmDummyId(index)) },
  },
}

/** Six rats in two loose rows of three over the right of the room, away from the entrance. */
export const NEST_RATS = [
  { id: 'nestrat1', name: 'rat1', x: 1150, y: 260 },
  { id: 'nestrat2', name: 'rat2', x: 1400, y: 300 },
  { id: 'nestrat3', name: 'rat3', x: 1650, y: 240 },
  { id: 'nestrat4', name: 'rat4', x: 1150, y: 580 },
  { id: 'nestrat5', name: 'rat5', x: 1400, y: 540 },
  { id: 'nestrat6', name: 'rat6', x: 1650, y: 600 },
] as const
export const NEST_DAGGER_ID = 'nestdagger'
export const NEST_DAGGER_POSITION = { x: 420, y: 420 } as const
/**
 * The plate the rats are herded onto: by the right wall, below the Exit. Thrown rats stop at the first rat in their
 * way, so the pile grows from the plate towards where they came from; with nothing beyond the plate, the pile lies
 * between the player and the plate, where the dagger thrown at `a` passes through it.
 */
export const NEST_PLATE_ID = 'nestplatea'
export const NEST_PLATE_POSITION = { x: 1720, y: 520 } as const

/**
 * nest: teaches combining the Wildcard with a piercing Throw. Six rats scurry about at random, too quick to chase
 * down one by one. `acc rat* a` throws them all at the plate `a`, where they pile up against each other and stand
 * dazed, and `acc dagger a` sends the only dagger through the pile.
 */
export const NEST_DEFINITION: RoomDefinition = {
  id: WILDCARD_ROOM_IDS.nest,
  goal: 'Defeat all six rats.',
  objects: [
    dagger(NEST_DAGGER_ID, NEST_DAGGER_POSITION.x, NEST_DAGGER_POSITION.y),
    plate(NEST_PLATE_ID, NEST_PLATE_POSITION.x, NEST_PLATE_POSITION.y, 'a'),
    ...NEST_RATS.map(({ id, name, x, y }) => rat(id, x, y, { name })),
  ],
  exit: {
    targetRoomId: WILDCARD_ROOM_IDS.reflect,
    label: 'next',
    requires: { kind: 'defeat', objectIds: NEST_RATS.map(({ id }) => id) },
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

/** Pillar centres (80 px stone blocks): cover to wait behind for the next volley. */
export const REFLECT_PILLARS = [
  { x: 540, y: 230 },
  { x: 540, y: 550 },
  { x: 900, y: 390 },
  { x: 1240, y: 250 },
  { x: 1240, y: 530 },
] as const

/**
 * reflect: teaches that flying arrows can be thrown, and with a Wildcard all at once, as the warden's Blades will be.
 * There is no weapon in the room; each archer falls to its own (and its neighbours') arrows. Five pillars give
 * cover: an arrow aimed at a player behind one hits the pillar, so the player steps out to draw a volley and sends it
 * back while it flies in the open.
 */
export const REFLECT_DEFINITION: RoomDefinition = {
  id: WILDCARD_ROOM_IDS.reflect,
  goal: 'Defeat the three archers. There is no weapon here.',
  walls: REFLECT_PILLARS.map(({ x, y }) => wallFromEdges(x - 40, y - 40, x + 40, y + 40)),
  objects: REFLECT_ARCHERS.map(({ id, name, x, y }) => archer(id, x, y, { name })),
  exit: {
    targetRoomId: HOME_AREA_IDS.gate,
    label: 'next',
    requires: { kind: 'defeat', objectIds: REFLECT_ARCHERS.map(({ id }) => id) },
  },
}
