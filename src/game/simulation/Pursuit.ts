import { colliderTagsOf } from '../domain/ColliderTag.ts'
import { boxFromState, type Box } from '../domain/CollisionWorld.ts'
import { findPathWaypoint } from '../domain/PathFinding.ts'
import type { WorldObject } from '../domain/WorldObject.ts'
import type { WorldState } from '../domain/WorldState.ts'
import { GUARD_ACCELERATION, steerToward } from './Drive.ts'

interface PositionedState {
  x: number
  y: number
  width: number
  height: number
  shape?: unknown
  destroyed?: boolean
}

/** The current room's Walls and Obstacles (boulders, crates), which a pursuer walks around. */
function pathObstacles(state: WorldState, pursuer: WorldObject): Box[] {
  const room = state.rooms.find((candidate) => candidate.id === pursuer.roomId)
  const obstacles = state.worldObjects
    .filter(
      (worldObject) =>
        worldObject !== pursuer &&
        worldObject.roomId === pursuer.roomId &&
        (room?.objectIds.includes(worldObject.id) ?? true) &&
        !(worldObject.state as unknown as PositionedState).destroyed &&
        colliderTagsOf(worldObject).some((tag) => tag.class === 'obstacle'),
    )
    .map((worldObject) => boxFromState(worldObject.state as unknown as PositionedState))
  return [...(room?.walls ?? []), ...obstacles]
}

/**
 * Drives a Character after a target along an A* path around Walls and Obstacles. `stopDistance` applies once
 * it is heading straight for the target.
 */
export function pursue(
  state: WorldState,
  pursuer: WorldObject,
  target: { x: number; y: number },
  maxSpeed: number,
  tickDurationMs: number,
  stopDistance = 0,
): void {
  const bounds = state.rooms.find((candidate) => candidate.id === pursuer.roomId)?.bounds
  const waypoint = bounds
    ? findPathWaypoint(boxFromState(pursuer.state as unknown as PositionedState), target, pathObstacles(state, pursuer), bounds)
    : target
  steerToward(pursuer, waypoint, maxSpeed, GUARD_ACCELERATION, tickDurationMs, waypoint === target ? stopDistance : 0)
}
