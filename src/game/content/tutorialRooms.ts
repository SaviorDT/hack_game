import { wallFromEdges } from '../domain/Room.ts'
import type { WorldState } from '../domain/WorldState.ts'
import { HOME_AREA_ROOMS } from './homeArea.ts'
import { ROOM_OBJECTS, type RoomObjectConfig } from './room.ts'
import { ROOM_IDS, ROOM_LAYOUT } from './roomConstants.ts'
import { ARENA_DEFINITION } from './arena.ts'
import { WHEEL_DEFINITION } from './wheel.ts'
import { FETCH_DEFINITION, FETCH_PIERCE_IDS, PIERCE_DEFINITION } from './fetchAndPierce.ts'
import { TUTORIAL5_DEFINITION } from './tutorial5.ts'
import { NEST_DEFINITION, REFLECT_DEFINITION, SWARM_DEFINITION } from './wildcardRooms.ts'
import { TUTORIAL_ROOM_IDS } from './tutorialRoomIds.ts'
import { createInitialWorldState } from './roomWorldState.ts'
import { boulder, buildRooms, dagger, guard, ROOM_ENTRY, STANDS_FIRM, type RoomDefinition } from './roomPieces.ts'
import { getActiveRoomDefinitions, isRoomUnused } from './roomRegistry.ts'

/**
 * Tutorial rooms played first, one per mechanic: tutorial1 → … → wheel, then the
 * home area (`homeArea.ts`) and room. Each Exit stays locked until the room's goal is met.
 */
export { TUTORIAL_ROOM_IDS }

export interface TutorialFeatureUnlocks {
  commandInput: boolean
  recordedCommands: boolean
}

export interface TutorialFeatureUnlockOptions {
  readonly allowRecordedCommands?: boolean
}

const TUTORIAL_ROOM_ORDER = [
  TUTORIAL_ROOM_IDS.move,
  TUTORIAL_ROOM_IDS.throw,
  TUTORIAL_ROOM_IDS.slowTime,
]

export function getTutorialFeatureUnlocks(
  currentRoomId: string | null,
  savedRoomId: string | null = null,
  options: TutorialFeatureUnlockOptions = {},
): TutorialFeatureUnlocks {
  const progressionIndex = Math.max(roomProgressIndex(currentRoomId), roomProgressIndex(savedRoomId))
  const allowRecordedCommands = options.allowRecordedCommands ?? false
  return {
    commandInput: progressionIndex >= 1,
    recordedCommands: allowRecordedCommands && progressionIndex >= 2,
  }
}

function roomProgressIndex(roomId: string | null): number {
  if (roomId === null) return -1
  const tutorialIndex = TUTORIAL_ROOM_ORDER.findIndex((candidate) => candidate === roomId)
  return tutorialIndex < 0 ? TUTORIAL_ROOM_ORDER.length : tutorialIndex
}

/**
 * tutorial2's guard. It has a plain guard's Health and strike: a held stab (1) does less than an `acc` Throw (fixed
 * `WEAPON_IMPACT_DAMAGE`, 2.5), so the guard (2.5 Health) lives through a stab but not one Throw, and two guard strikes
 * kill the hacker (5 Health). The guard is an ordinary chaser: it rushes the player once their x reaches `chaseStartX`.
 */
export const TUTORIAL2_GUARD = {
  chaseStartX: ROOM_LAYOUT.rightHalfStartX,
} as const

export const TUTORIAL_ROOMS: RoomDefinition[] = [
  {
    id: TUTORIAL_ROOM_IDS.move,
    hint:
      'Move with WASD. Walk over the dagger to pick it up, then press J to stab. ' +
      'Defeat the training dummy to open the exit, then walk into it.',
    goal: 'Defeat the dummy, then walk into the exit.',
    objects: [
      dagger('tutorial1dagger', 640, 560),
      guard('dummy', 1250, 420, { name: 'dummy', speed: 0, passive: true, mass: STANDS_FIRM }),
    ],
    exit: {
      targetRoomId: TUTORIAL_ROOM_IDS.throw,
      label: 'next',
      requires: { kind: 'defeat', objectIds: ['dummy'] },
    },
  },
  {
    id: TUTORIAL_ROOM_IDS.throw,
    hint: 'type: acc dagger guard',
    goal: 'Defeat the guard. Try throwing the dagger with acc.',
    objects: [
      dagger('tutorial2dagger', 420, 600),
      guard('sentry', 1500, 420, { ...TUTORIAL2_GUARD }),
    ],
    exit: {
      targetRoomId: FETCH_PIERCE_IDS.fetch,
      label: 'next',
      requires: { kind: 'defeat', objectIds: ['sentry'] },
    },
  },
  {
    id: TUTORIAL_ROOM_IDS.slowTime,
    hint: '<Hold 8,9,0> record command',
    goal: 'Defeat the fast guard.',
    objects: [
      dagger('tutorial3dagger', 430, 600),
      guard('runner', 1550, 420, { speed: 380 }),
    ],
    exit: {
      targetRoomId: TUTORIAL_ROOM_IDS.mouseThrow,
      label: 'next',
      requires: { kind: 'defeat', objectIds: ['runner'] },
    },
  },
  {
    // A wall splits the room; the only gap is plugged by a boulder. Throw it out of the way with `acc`.
    id: TUTORIAL_ROOM_IDS.mouseThrow,
    hint: 'move your mouse and type: acc boulder $mouse',
    goal: 'Get through to the far side.',
    walls: [wallFromEdges(880, 80, 940, 330), wallFromEdges(880, 470, 940, 700)],
    objects: [boulder('tutorial4boulder', 910, 400)],
    exit: { targetRoomId: 'pierce', label: 'next' },
  },
  FETCH_DEFINITION,
  PIERCE_DEFINITION,
  WHEEL_DEFINITION,
  SWARM_DEFINITION,
  NEST_DEFINITION,
  REFLECT_DEFINITION,
]

export const ROOM_HINT =
  'The real thing: guards rush you once you cross the middle of the room. Use acc and your dagger to reach the next room.'

/**
 * The whole game: the tutorial rooms, the home area, room, then the arena (whose Exit ends the game). The Player Character starts in tutorial1 with the stats configured for room's player.
 */
export function createGameWorldState(
  roomObjects: readonly RoomObjectConfig[] = ROOM_OBJECTS,
  startingRoomId?: string,
): WorldState {
  const room = createInitialWorldState([...roomObjects])
  const playerConfig = roomObjects.find((obj) => obj.role === 'player')
  const playerId = playerConfig?.id ?? 'player'
  const activeDefinitions = getActiveRoomDefinitions()
  const standaloneStartingDefinition = startingRoomId && isRoomUnused(startingRoomId)
    ? activeDefinitions.find((definition) => definition.id === startingRoomId)
      ?? [...TUTORIAL_ROOMS, TUTORIAL5_DEFINITION, ...HOME_AREA_ROOMS, ARENA_DEFINITION]
        .find((definition) => definition.id === startingRoomId)
    : undefined
  const builtDefinitions = activeDefinitions
    .filter((definition) => definition.id !== ROOM_IDS.main)
    .concat(
      standaloneStartingDefinition && !activeDefinitions.some((definition) => definition.id === standaloneStartingDefinition.id)
        ? [standaloneStartingDefinition]
        : [],
    )
  const built = buildRooms(builtDefinitions, playerConfig)

  // room only: `createInitialWorldState` also holds an empty `end` room, which the game does not use.
  const mainIsActive = activeDefinitions.some((definition) => definition.id === ROOM_IDS.main)
  const activeMainDefinition = activeDefinitions.find((definition) => definition.id === ROOM_IDS.main)
  const roomRooms = mainIsActive ? room.rooms
    .filter((room) => room.id === ROOM_IDS.main)
    .map((room) => ({
      ...room,
      objectIds: room.objectIds.filter((id) => id !== playerId),
      entry: playerConfig ? { x: playerConfig.x, y: playerConfig.y } : ROOM_ENTRY,
      hint: ROOM_HINT,
      goal: 'Reach the exit to the next room.',
      restoresHealth: true,
      exits: [activeMainDefinition
        ? { ...ROOM_LAYOUT.exit, ...activeMainDefinition.exit }
        : room.exits[0]],
    })) : []

  const allRooms = [...built.rooms, ...roomRooms]
  const allWorldObjects = [
    ...built.worldObjects,
    ...room.worldObjects.filter((worldObject) => worldObject.id !== playerId),
  ]

  const effectiveStartingRoomId =
    startingRoomId && allRooms.some((r) => r.id === startingRoomId)
      ? startingRoomId
      : (allRooms.some((r) => r.id === TUTORIAL_ROOM_IDS.move)
          ? TUTORIAL_ROOM_IDS.move
          : (allRooms[0]?.id ?? TUTORIAL_ROOM_IDS.move))

  const playerObject = allWorldObjects.find((wo) => wo.id === playerId)

  if (playerObject) {
    const targetRoom = allRooms.find((r) => r.id === effectiveStartingRoomId)
    playerObject.roomId = effectiveStartingRoomId

    let startPos = targetRoom?.entry ?? ROOM_ENTRY
    if (effectiveStartingRoomId === ROOM_IDS.main && playerConfig) {
      startPos = { x: playerConfig.x, y: playerConfig.y }
    } else {
      const allDefs = [...TUTORIAL_ROOMS, ...HOME_AREA_ROOMS, ARENA_DEFINITION]
      const roomDef = allDefs.find((d) => d.id === effectiveStartingRoomId)
      const defPlayer = roomDef?.objects.find((o) => o.role === 'player' || o.id === playerId)
      if (defPlayer) {
        startPos = { x: defPlayer.x, y: defPlayer.y }
      }
    }

    const playerState = playerObject.state as Record<string, unknown>
    playerState.x = startPos.x
    playerState.y = startPos.y
    playerState.vx = 0
    playerState.vy = 0
    playerState.forceX = 0
    playerState.forceY = 0
    playerState.alive = true
    if (typeof playerState.maxHealth === 'number') {
      playerState.health = playerState.maxHealth
    }
    playerState.weaponId = null
  }

  const finalRooms = allRooms.map((room) => {
    if (room.id === effectiveStartingRoomId) {
      return {
        ...room,
        objectIds: room.objectIds.includes(playerId) ? room.objectIds : [...room.objectIds, playerId],
      }
    } else {
      return {
        ...room,
        objectIds: room.objectIds.filter((id) => id !== playerId),
      }
    }
  })

  return {
    ...room,
    rooms: finalRooms,
    worldObjects: allWorldObjects,
    currentRoomId: effectiveStartingRoomId,
  }
}
