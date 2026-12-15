import { isHostileRole } from './CharacterState.ts'
import { colliderTagsOf, isSolidTagged } from './ColliderTag.ts'
import type { WorldObject } from './WorldObject.ts'
import { getMutableWorldObjectState, type MutableWorldObjectState } from './WorldObjectState.ts'
import type { WorldState } from './WorldState.ts'

/** An `mvLimit` of `-1` means the object can be thrown with `acc` without limit and the count never changes. */
export const UNLIMITED_MV_LIMIT = -1

/** By default, objects have no `acc` throw limit; weapons are destroyed on collision instead. */
export function defaultMvLimit(_role: string | undefined): number {
  return UNLIMITED_MV_LIMIT
}

/** The object's Mv Limit; an object without one (an arrow, an old save) is unlimited. */
export function mvLimitOf(worldObject: WorldObject): number {
  const limit = (worldObject.state as { mvLimit?: unknown }).mvLimit
  return typeof limit === 'number' ? limit : UNLIMITED_MV_LIMIT
}

export function isDestroyed(worldObject: WorldObject): boolean {
  return (worldObject.state as { destroyed?: unknown }).destroyed === true
}

/**
 * Removes the object from play for good: it is no longer alive, drawn or named. A Weapon held by a
 * Character is let go first, so nobody keeps holding something that is gone.
 */
export function destroyWorldObject(state: WorldState, worldObject: WorldObject): void {
  const body = getMutableWorldObjectState<MutableWorldObjectState>(worldObject)
  const holderId = body.equippedBy
  if (typeof holderId === 'string') {
    const holder = state.worldObjects.find((candidate) => candidate.id === holderId)
    if (holder) {
      getMutableWorldObjectState<MutableWorldObjectState>(holder).weaponId = null
    }
  }
  body.equippedBy = null
  body.destroyed = true
  body.alive = false
  body.thrown = null
  body.pendingDestroy = false
  body.vx = 0
  body.vy = 0
}

/** Whether a Throw of the object ends for good once its target is killed: a Weapon, a Boss's Blade or an Arrow. */
export function breaksWhenTargetKilled(worldObject: WorldObject): boolean {
  const { role, kind } = worldObject.metadata
  return role === 'weapon' || kind === 'blade' || kind === 'arrow'
}

/**
 * Whether a thrown (`acc`'ed) Weapon should be destroyed on colliding with `other`:
 * destroys on the `acc` target itself, whatever its collider, or on any other active non-floor object except
 * `player` and enemies. A Blade is destroyed on its `acc` target only (a Boss's own launch has none); an Arrow
 * checks its tip itself (`ArrowFlightProcess`), so that it hurts what it hits first.
 */
export function shouldDestroyThrownWeaponOnObject(
  weapon: WorldObject,
  other: WorldObject,
  targetObjectId: string | null | undefined,
): boolean {
  const isWeapon = weapon.metadata.role === 'weapon'
  if ((!isWeapon && weapon.metadata.kind !== 'blade') || other.id === weapon.id) {
    return false
  }
  const otherState = other.state as { alive?: unknown; equippedBy?: unknown; thrown?: unknown }
  if (otherState.alive === false || (otherState.equippedBy && !otherState.thrown)) {
    return false
  }
  if (targetObjectId && other.id === targetObjectId) {
    return true
  }
  if (!isWeapon) {
    return false
  }
  const otherTags = colliderTagsOf(other)
  if (otherTags.some((tag) => tag.class === 'floor')) {
    return false
  }
  if (!isSolidTagged(otherTags)) {
    return false
  }
  const otherRole = other.metadata.role
  // A Weapon flies on through a Target Dummy, as it does through a Character.
  return otherRole !== 'player' && !isHostileRole(otherRole) && other.metadata.kind !== 'dummy'
}

/**
 * Called when `acc` is about to throw the object. An object whose Mv Limit is 0 is destroyed instead
 * (returns `false`, nothing is thrown); otherwise a limited object uses one up (returns `true`).
 */
export function spendMvLimit(state: WorldState, worldObject: WorldObject): boolean {
  const limit = mvLimitOf(worldObject)
  if (limit === UNLIMITED_MV_LIMIT) {
    return true
  }
  if (limit <= 0) {
    destroyWorldObject(state, worldObject)
    return false
  }
  getMutableWorldObjectState<MutableWorldObjectState>(worldObject).mvLimit = limit - 1
  return true
}

/** Whether the object has no throws left and is not in the middle of one, so it is to be destroyed. */
export function isSpent(worldObject: WorldObject): boolean {
  const body = worldObject.state as { alive?: unknown; thrown?: unknown }
  return mvLimitOf(worldObject) === 0 && body.alive !== false && !body.thrown
}

/**
 * Whether a thrown (`acc`'ed) Weapon is destroyed on arriving at its `acc` target: any target except the
 * player, whatever its collider (a pressure plate on the floor included). `target` is undefined for a
 * point target (`$mouse`, an Exit), which destroys the Weapon too.
 */
export function shouldDestroyWeaponOnArrival(weapon: WorldObject, target: WorldObject | undefined): boolean {
  if (weapon.metadata.role !== 'weapon' || target?.id === weapon.id) {
    return false
  }
  return target?.metadata.role !== 'player'
}
