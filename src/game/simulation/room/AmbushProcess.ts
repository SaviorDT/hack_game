import { AMBUSH_PLAYER_CLEARANCE, AMBUSH_SPAWN_GAP_MS } from '../../content/ambushConstants.ts'
import { PROCESS_IDS, WORLD_OBJECT_IDS } from '../../content/roomConstants.ts'
import { ambushSpot, isWeaponThrownAt, type Ambush } from '../../domain/Ambush.ts'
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
  ambush: { wall: Ambush['wall']; order: number; triggerId: string }
  /** Game time since the ambush was triggered; unset until then. */
  ambushElapsedMs?: number
  chaseStartX?: number
}

const boxOf = (worldObject: WorldObject): Box => boxFromState(worldObject.state as unknown as AmbusherState)

/**
 * Brings an Ambusher into play. While dormant it keeps to the place on its wall nearest the player (so it never
 * slides in from elsewhere), and once a Weapon is thrown at its trigger it appears there when its turn comes.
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
    } else if (isWeaponThrownAt(state, ambusher.ambush.triggerId)) {
      ambusher.ambushElapsedMs = 0
    } else {
      return
    }
    if (ambusher.ambushElapsedMs < ambusher.ambush.order * AMBUSH_SPAWN_GAP_MS) return

    // It is after the player wherever they are, not only past the usual chase line.
    ambusher.chaseStartX = 0
    setDormant(state, worldObject.id, false)
  }

  private followPlayer({ state, worldObject }: ProcessTickContext, ambusher: AmbusherState): void {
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
    const blocked = [
      {
        ...playerBox,
        width: playerBox.width + 2 * AMBUSH_PLAYER_CLEARANCE,
        height: playerBox.height + 2 * AMBUSH_PLAYER_CLEARANCE,
      },
      ...solid.map(boxOf),
      ...(room.walls ?? []),
    ]
    Object.assign(ambusher, ambushSpot(ambusher.ambush.wall, boxOf(worldObject), playerBox, blocked, room.bounds))
  }
}
