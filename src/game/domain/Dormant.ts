import type { WorldObject } from './WorldObject.ts'
import type { WorldState } from './WorldState.ts'
import { getMutableWorldObjectState } from './WorldObjectState.ts'

/**
 * A dormant World Object is in its Room but not yet in play: it does not act, move, Collide, touch, get attacked or
 * get named by a Command, and it is not drawn. A Boss is dormant from the moment the player walks into its Room until
 * its Boss Intro reveals it; an Ambusher (`Ambush.ts`) until a Weapon is thrown at its trigger. The flag lives in the object's state; a missing flag means not dormant.
 */
export function isDormant(worldObject: WorldObject): boolean {
  const state = worldObject.state as { dormant?: unknown } | null | undefined
  return typeof state === 'object' && state !== null && state.dormant === true
}

/** Makes the World Object `objectId` dormant, or brings it into play. Does nothing if there is no such object. */
export function setDormant(state: WorldState, objectId: string, dormant: boolean): void {
  const worldObject = state.worldObjects.find((candidate) => candidate.id === objectId)
  if (!worldObject) return
  const objectState = getMutableWorldObjectState<{ dormant?: boolean }>(worldObject)
  if (dormant) {
    objectState.dormant = true
  } else {
    delete objectState.dormant
  }
}
