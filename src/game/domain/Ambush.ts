import { ShapeCollisionWorld, type Bounds, type Box } from './CollisionWorld.ts'
import type { WorldState } from './WorldState.ts'

/** How an Ambusher comes into play: it waits dormant until a Weapon is thrown at `triggerId`. */
export interface Ambush {
  /** The edge of the Room it appears at, at the point nearest the player. */
  readonly wall: 'top' | 'left' | 'bottom' | 'right'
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

/**
 * Where a body touching `wall` stands nearest to `target`. If one of `blocked` is in the way there, it slides along
 * the wall to the nearest free place.
 */
export function ambushSpot(
  wall: Ambush['wall'],
  body: Box,
  target: { readonly x: number; readonly y: number },
  blocked: readonly Box[],
  bounds: Bounds,
): { x: number; y: number } {
  const slidesAlongX = wall === 'top' || wall === 'bottom'
  const edge = bounds[wall]
  const at = (along: number) =>
    collision.clampToBounds({ ...body, x: slidesAlongX ? along : edge, y: slidesAlongX ? edge : along }, bounds)

  const ideal = at(slidesAlongX ? target.x : target.y)
  const besideBlocked = blocked.flatMap((box) => {
    const reach = slidesAlongX ? (box.width + body.width) / 2 : (box.height + body.height) / 2
    const centre = slidesAlongX ? box.x : box.y
    return [at(centre - reach), at(centre + reach)]
  })
  const distance = (spot: { x: number; y: number }) => Math.hypot(spot.x - ideal.x, spot.y - ideal.y)
  return (
    [ideal, ...besideBlocked]
      .filter((spot) => !blocked.some((box) => collision.overlaps({ ...body, ...spot }, box)))
      .sort((a, b) => distance(a) - distance(b))[0] ?? ideal
  )
}
