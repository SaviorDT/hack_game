import {
  AMBUSH_BEHIND_GAP,
  AMBUSH_DELAYS_MS_BY_ROOM,
  AMBUSH_PLAYER_CLEARANCE,
  AMBUSH_SPAWN_GAP_MS,
} from '../../content/ambushConstants.ts'
import { PROCESS_IDS, WORLD_OBJECT_IDS } from '../../content/roomConstants.ts'
import { ambushSpot, behindSpot, isWeaponHeldBy, isWeaponThrownAt, type Ambush } from '../../domain/Ambush.ts'
import { colliderTagsOf, isSolidTagged } from '../../domain/ColliderTag.ts'
import { boxFromState, type Box } from '../../domain/CollisionWorld.ts'
import { isDormant, setDormant } from '../../domain/Dormant.ts'
import { currentRoomOf } from '../../domain/RoomTravel.ts'
import type { WorldObject } from '../../domain/WorldObject.ts'
import { getMutableWorldObjectState } from '../../domain/WorldObjectState.ts'
import type { ProcessTickContext, WorldObjectProcess } from '../TickSimulationEngine.ts'

type AmbusherState = {
  x: number
  y: number
  width: number
  height: number
  ambush: Pick<Ambush, keyof Ambush>
  /** Set once a Weapon has been thrown at the trigger. */
  ambushSprung?: boolean
  /** Game time since the ambush started; unset until then. */
  ambushElapsedMs?: number
  chaseStartX?: number
}

const boxOf = (worldObject: WorldObject): Box => boxFromState(worldObject.state as unknown as AmbusherState)

/**
 * Brings an Ambusher into play. While dormant it keeps to where it is to appear (so it never slides in from
 * elsewhere): the place on its wall nearest the player, right behind the player, or where it was placed. Once a
 * Weapon is thrown at its trigger (or, with `afterCatch`, caught by it) it appears there when its turn comes.
 */
export class AmbushProcess implements WorldObjectProcess {
  readonly id = PROCESS_IDS.ambush
  readonly definitionId = PROCESS_IDS.ambush

  tick(context: ProcessTickContext): void {
    const { state, worldObject, tickDurationMs } = context
    if (worldObject.roomId !== state.currentRoomId || !isDormant(worldObject)) return

    const ambusher = getMutableWorldObjectState<AmbusherState>(worldObject)
    this.followPlayer(context, ambusher)

    if (ambusher.ambushElapsedMs !== undefined) {
      ambusher.ambushElapsedMs += tickDurationMs
    } else if (this.startsNow(state, ambusher)) {
      ambusher.ambushElapsedMs = 0
    } else {
      return
    }
    const { order } = ambusher.ambush
    const delayMs = AMBUSH_DELAYS_MS_BY_ROOM[worldObject.roomId]?.[order] ?? order * AMBUSH_SPAWN_GAP_MS
    if (ambusher.ambushElapsedMs < delayMs) return

    // It is after the player wherever they are, not only past the usual chase line.
    ambusher.chaseStartX = 0
    setDormant(state, worldObject.id, false)
  }

  private startsNow(state: ProcessTickContext['state'], ambusher: AmbusherState): boolean {
    const { triggerId, afterCatch } = ambusher.ambush
    if (isWeaponThrownAt(state, triggerId)) ambusher.ambushSprung = true
    return ambusher.ambushSprung === true && (!afterCatch || isWeaponHeldBy(state, triggerId))
  }

  private followPlayer({ state, worldObject }: ProcessTickContext, ambusher: AmbusherState): void {
    const { wall, behindPlayer } = ambusher.ambush
    if (!wall && !behindPlayer) return

    const room = currentRoomOf(state)
    const player = state.worldObjects.find((candidate) => candidate.id === WORLD_OBJECT_IDS.player)
    if (!room?.bounds || !player) return

    const playerBox = boxOf(player)
    const solid = state.worldObjects.filter((other) =>
      other !== player &&
      other.roomId === state.currentRoomId &&
      !isDormant(other) &&
      (other.state as { alive?: unknown }).alive !== false &&
      isSolidTagged(colliderTagsOf(other)))
    const obstacles = [...solid.map(boxOf), ...(room.walls ?? [])]
    if (!wall) {
      const { facing } = player.state as { facing?: 'left' | 'right' }
      Object.assign(ambusher, behindSpot(
        boxOf(worldObject), playerBox, facing ?? 'right', AMBUSH_BEHIND_GAP, [playerBox, ...obstacles], room.bounds,
      ))
      return
    }
    const keptClear = {
      ...playerBox,
      width: playerBox.width + 2 * AMBUSH_PLAYER_CLEARANCE,
      height: playerBox.height + 2 * AMBUSH_PLAYER_CLEARANCE,
    }
    Object.assign(ambusher, ambushSpot(wall, boxOf(worldObject), playerBox, [keptClear, ...obstacles], room.bounds))
  }
}
