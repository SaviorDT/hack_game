import { GAME_MV_CONFIG, type MvConfig } from '../commands/mvConstants.ts'
import { breaksWhenTargetKilled, destroyWorldObject, isSpent, shouldDestroyThrownWeaponOnObject, shouldDestroyWeaponOnArrival } from '../domain/MvLimit.ts'
import type { WorldObject } from '../domain/WorldObject.ts'
import { getMutableWorldObjectState } from '../domain/WorldObjectState.ts'
import type { WorldState } from '../domain/WorldState.ts'
import type { PhysicsWorld } from './PhysicsWorld.ts'

/** Distance from the target centre at which a Throw counts as arrived, at least one tick's step. */
export const ARRIVAL_RADIUS = 10

export interface ThrownState {
  targetX: number
  targetY: number
  targetObjectId?: string | null
  /** The Throw's own top speed (px/s), such as a Boss's Blade; without one it is `mv_speed`. */
  speed?: number
  /** Set for the tick in which the object reached the target; `settle` then ends the Throw. */
  arrived?: boolean
  /** Set once the target object was seen alive during this Throw, so its death in mid-flight can be told apart. */
  targetSeenAlive?: boolean
}

interface DriveState {
  x: number
  y: number
  vx?: number
  vy?: number
  alive?: boolean
  frozen?: boolean
  discovered?: boolean
  thrown?: ThrownState | null
  pendingDestroy?: boolean
  [key: string]: unknown
}

function driveStateOf(worldObject: WorldObject): DriveState | undefined {
  try {
    return getMutableWorldObjectState(worldObject) as unknown as DriveState
  } catch {
    return undefined
  }
}

/**
 * The velocity of a Throw after one tick: `mv_acceleration × dt` added towards the target, whatever the mass, then
 * cut down to the Throw's top speed.
 */
function throwVelocity(body: DriveState, dirX: number, dirY: number, deltaV: number, topSpeed: number) {
  let vx = (body.vx ?? 0) + dirX * deltaV
  let vy = (body.vy ?? 0) + dirY * deltaV
  const speed = Math.hypot(vx, vy)
  if (speed > topSpeed) {
    vx *= topSpeed / speed
    vy *= topSpeed / speed
  }
  return { vx, vy }
}

/**
 * The flight of an `acc` Throw. Every tick it adds `mv_acceleration × dt` to the object's velocity towards the
 * target and caps the speed at `mv_speed` (or the Throw's own `speed`), so every object speeds up alike and to the
 * same top speed, whatever its mass, drag or `max_velocity`; the physics step does the moving. A Throw ends when
 * the object comes within reach of the target (it is placed on it and stopped) or at its first Collision (it keeps
 * its speed and is only handed over to the physics step).
 */
export class MvDrive {
  private readonly config: () => MvConfig

  constructor(config: () => MvConfig = () => GAME_MV_CONFIG) {
    this.config = config
  }

  /** Ends the Throw of any object that collides, and discovers the target if that is what it hit. */
  attach(physics: PhysicsWorld): void {
    physics.onCollision(({ a, b }) => {
      this.endThrowOnCollision(a, b)
      this.endThrowOnCollision(b, a)
    })
    // Running into a wall ends a Throw like any Collision; nothing is discovered.
    physics.onWallHit((worldObject) => {
      const body = driveStateOf(worldObject)
      if (body?.thrown) {
        if (worldObject.metadata.role === 'weapon') {
          body.pendingDestroy = true
        }
        body.thrown = null
      }
    })
  }

  /** Before the physics step: tracks the target, then speeds the object up towards it or places it on it. */
  drive(state: WorldState, tickDurationMs: number): void {
    const dt = tickDurationMs / 1000
    const { mv_acceleration: acceleration, mv_speed: mvSpeed } = this.config()

    for (const { body, thrown } of this.thrownObjects(state)) {
      this.trackTarget(state, thrown)

      const deltaX = thrown.targetX - body.x
      const deltaY = thrown.targetY - body.y
      const remaining = Math.hypot(deltaX, deltaY)
      const topSpeed = Math.max(0, thrown.speed ?? mvSpeed)
      const next =
        remaining > ARRIVAL_RADIUS
          ? throwVelocity(body, deltaX / remaining, deltaY / remaining, acceleration * dt, topSpeed)
          : undefined

      if (!next || remaining <= Math.hypot(next.vx, next.vy) * dt) {
        body.x = thrown.targetX
        body.y = thrown.targetY
        body.frozen = true
        thrown.arrived = true
        continue
      }

      body.vx = next.vx
      body.vy = next.vy
    }
  }

  /**
   * After the contacts of the tick: stops the objects that arrived and ends their Throw, then destroys every
   * Weapon, Blade or Arrow whose target was killed during its Throw (by itself or anything else) and every object whose Mv Limit is used up and that is no longer in flight (its Throw ended by arriving, a Collision
   * or a wall).
   */
  settle(state: WorldState): void {
    this.stopArrived(state)
    this.breakThrowsWithKilledTarget(state)
    for (const worldObject of state.worldObjects) {
      if (worldObject.roomId !== state.currentRoomId) {
        continue
      }
      const body = driveStateOf(worldObject)
      if (body?.alive !== false && (body?.pendingDestroy || isSpent(worldObject))) {
        destroyWorldObject(state, worldObject)
      }
    }
  }

  private stopArrived(state: WorldState): void {
    for (const { worldObject, body, thrown } of this.thrownObjects(state)) {
      if (!thrown.arrived) {
        continue
      }
      body.vx = 0
      body.vy = 0
      body.thrown = null
      this.discover(state, thrown)
      const target = state.worldObjects.find((candidate) => candidate.id === thrown.targetObjectId)
      if (shouldDestroyWeaponOnArrival(worldObject, target)) {
        body.pendingDestroy = true
      }
    }
  }

  private breakThrowsWithKilledTarget(state: WorldState): void {
    for (const { worldObject, body, thrown } of this.thrownObjects(state)) {
      if (!breaksWhenTargetKilled(worldObject) || !thrown.targetSeenAlive) {
        continue
      }
      const target = state.worldObjects.find((candidate) => candidate.id === thrown.targetObjectId)
      if (target && driveStateOf(target)?.alive === false) {
        body.pendingDestroy = true
      }
    }
  }

  private endThrowOnCollision(worldObject: WorldObject, other: WorldObject): void {
    const body = driveStateOf(worldObject)
    const thrown = body?.thrown
    if (!body || !thrown) {
      return
    }
    if (shouldDestroyThrownWeaponOnObject(worldObject, other, thrown.targetObjectId)) {
      body.pendingDestroy = true
    }
    body.thrown = null
    if (thrown.targetObjectId === other.id) {
      const otherState = driveStateOf(other)
      if (otherState) {
        otherState.discovered = true
      }
    }
  }

  private thrownObjects(
    state: WorldState,
  ): { worldObject: WorldObject; body: DriveState; thrown: ThrownState }[] {
    const result: { worldObject: WorldObject; body: DriveState; thrown: ThrownState }[] = []
    for (const worldObject of state.worldObjects) {
      if (worldObject.roomId !== state.currentRoomId) {
        continue
      }
      const body = driveStateOf(worldObject)
      if (body?.thrown && body.alive !== false) {
        result.push({ worldObject, body, thrown: body.thrown })
      }
    }
    return result
  }

  private discover(state: WorldState, thrown: ThrownState): void {
    if (!thrown.targetObjectId) {
      return
    }
    const target = state.worldObjects.find((candidate) => candidate.id === thrown.targetObjectId)
    const targetState = target ? driveStateOf(target) : undefined
    if (targetState) {
      targetState.discovered = true
    }
  }

  private trackTarget(state: WorldState, thrown: ThrownState): void {
    if (!thrown.targetObjectId) {
      return
    }
    const target = state.worldObjects.find((candidate) => candidate.id === thrown.targetObjectId)
    const targetState = target ? driveStateOf(target) : undefined
    if (targetState) {
      thrown.targetX = targetState.x
      thrown.targetY = targetState.y
      if (targetState.alive !== false) {
        thrown.targetSeenAlive = true
      }
    }
  }
}
