import { ShapeCollisionWorld, type Bounds, type Box } from './CollisionWorld.ts'
import type { WorldState } from './WorldState.ts'

/** How an Ambusher comes into play: it waits dormant until a Weapon is thrown at `triggerId`. */
export interface Ambush {
  /** The edge of the Room it appears at, at the point nearest the player. */
  readonly wall?: 'top' | 'left' | 'bottom' | 'right'
  /** It appears right behind the player instead. With neither this nor `wall`, it appears where it was placed. */
  readonly behindPlayer?: boolean
  /** The ambush starts once `triggerId` catches the Weapon thrown at it, not as that Throw starts. */
  readonly afterCatch?: boolean
  /** Its turn among the Ambushers of the Room, from 0; each turn comes one spawn gap after the last. */
  readonly order: number
  readonly triggerId: string
}

const collision = new ShapeCollisionWorld()

/** Whether a Weapon is in a Throw aimed at the World Object `targetId`. */
export function isWeaponThrownAt(state: WorldState, targetId: string): boolean {
  return state.worldObjects.some((worldObject) => {
    const { thrown } = worldObject.state as { thrown?: { targetObjectId?: unknown } | null }
    return (
      worldObject.metadata.role === 'weapon' &&
      worldObject.roomId === state.currentRoomId &&
      thrown?.targetObjectId === targetId
    )
  })
}

/** Whether the Character `holderId` has a Weapon in hand that is not in a Throw. */
export function isWeaponHeldBy(state: WorldState, holderId: string): boolean {
  return state.worldObjects.some((worldObject) => {
    const { equippedBy, thrown } = worldObject.state as { equippedBy?: unknown; thrown?: unknown }
    return worldObject.metadata.role === 'weapon' && equippedBy === holderId && !thrown
  })
}

/**
 * `ideal`, or if one of `blocked` is in the way there, the nearest free place reached by sliding along the x axis
 * (`slidesAlongX`) or the y axis. Always inside `bounds`.
 */
function nearestFreeSpot(
  body: Box,
  ideal: { readonly x: number; readonly y: number },
  slidesAlongX: boolean,
  blocked: readonly Box[],
  bounds: Bounds,
): { x: number; y: number } {
  const clamped = (x: number, y: number) => collision.clampToBounds({ ...body, x, y }, bounds)
  const at = (along: number) => (slidesAlongX ? clamped(along, ideal.y) : clamped(ideal.x, along))

  const wanted = clamped(ideal.x, ideal.y)
  const besideBlocked = blocked.flatMap((box) => {
    const reach = slidesAlongX ? (box.width + body.width) / 2 : (box.height + body.height) / 2
    const centre = slidesAlongX ? box.x : box.y
    return [at(centre - reach), at(centre + reach)]
  })
  const distance = (spot: { x: number; y: number }) => Math.hypot(spot.x - wanted.x, spot.y - wanted.y)
  return (
    [wanted, ...besideBlocked]
      .filter((spot) => !blocked.some((box) => collision.overlaps({ ...body, ...spot }, box)))
      .sort((a, b) => distance(a) - distance(b))[0] ?? wanted
  )
}

/**
 * Where a body touching `wall` stands nearest to `target`. If one of `blocked` is in the way there, it slides along
 * the wall to the nearest free place.
 */
export function ambushSpot(
  wall: NonNullable<Ambush['wall']>,
  body: Box,
  target: { readonly x: number; readonly y: number },
  blocked: readonly Box[],
  bounds: Bounds,
): { x: number; y: number } {
  const slidesAlongX = wall === 'top' || wall === 'bottom'
  const edge = bounds[wall]
  const ideal = slidesAlongX ? { x: target.x, y: edge } : { x: edge, y: target.y }
  return nearestFreeSpot(body, ideal, slidesAlongX, blocked, bounds)
}

/**
 * Where a body stands `gap` px behind `target`, on the side it is not facing. If it does not fit there (the target
 * backs onto a wall), it moves up or down to the nearest free place.
 */
export function behindSpot(
  body: Box,
  target: Box,
  facing: 'left' | 'right',
  gap: number,
  blocked: readonly Box[],
  bounds: Bounds,
): { x: number; y: number } {
  const distance = (target.width + body.width) / 2 + gap
  const ideal = { x: target.x + (facing === 'left' ? distance : -distance), y: target.y }
  return nearestFreeSpot(body, ideal, false, blocked, bounds)
}
