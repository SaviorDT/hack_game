import { ARCHER_CONFIG } from '../../content/archerConstants.ts'
import { ENEMY_PRE_ATTACK_CONFIG, resolvePreAttackMs } from '../../content/enemyAttackConstants.ts'
import { PROCESS_IDS, WORLD_OBJECT_IDS } from '../../content/roomConstants.ts'
import { colliderTagsOf } from '../../domain/ColliderTag.ts'
import { ShapeCollisionWorld, boxFromState, type Box } from '../../domain/CollisionWorld.ts'
import { applyDamage } from '../../domain/Damage.ts'
import { destroyWorldObject } from '../../domain/MvLimit.ts'
import { applyPlayerDefeat } from '../../domain/PlayerDefeat.ts'
import type { WorldObject } from '../../domain/WorldObject.ts'
import type { ProcessTickContext, WorldObjectProcess } from '../TickSimulationEngine.ts'

const collision = new ShapeCollisionWorld()

interface ArcherState {
  x: number
  y: number
  alive: boolean
  lastShotTick?: number
  attackCooldownMs?: number
  preAttacking?: boolean
  preAttackRemainingMs?: number
  arrowIds?: string[]
  facing?: 'left' | 'right'
  passive?: boolean
}

interface ArrowState {
  destroyed?: boolean
  x: number
  y: number
  width: number
  height: number
  alive: boolean
  flightVx: number
  flightVy: number
  /** Degrees, for drawing the arrow along its flight. */
  angle: number
  travelled: number
  /** Who loosed or last threw it: the arrow passes through them. The player, once it has been `acc`-ed. */
  shooterId: string
  /** Set by `acc`: while it is set the Throw flies the arrow (by `vx`/`vy`) instead of its own flight. */
  thrown?: unknown
  /** True once the arrow has been `acc`-ed during this flight. */
  redirected?: boolean
  vx?: number
  vy?: number
}

interface TargetState {
  x: number
  y: number
  vx?: number
  vy?: number
  thrown?: unknown
  width: number
  height: number
  shape?: unknown
  alive?: boolean
  equippedBy?: unknown
  health?: number
  damageSequence?: number
  lastDamageFromX?: number
}

function stateOf<T>(worldObject: WorldObject): T {
  return worldObject.state as unknown as T
}

function inRoom(context: ProcessTickContext): WorldObject[] {
  const room = context.state.rooms.find((candidate) => candidate.id === context.state.currentRoomId)
  return context.state.worldObjects.filter(
    (worldObject) => worldObject.roomId === context.state.currentRoomId && (room?.objectIds.includes(worldObject.id) ?? true),
  )
}

/**
 * Where an archer aims: ahead of a walking player, by the player's velocity over the arrow's flight time (worked out
 * twice, so the second guess uses the flight time to the first); at a player in a Throw, where they are now.
 */
export function aimPoint(archer: { x: number; y: number }, player: TargetState): { x: number; y: number } {
  if (!ARCHER_CONFIG.leadsWalkingTarget || player.thrown) {
    return { x: player.x, y: player.y }
  }
  let aim = { x: player.x, y: player.y }
  for (let pass = 0; pass < 2; pass += 1) {
    const flightSeconds = Math.hypot(aim.x - archer.x, aim.y - archer.y) / ARCHER_CONFIG.arrowSpeed
    aim = { x: player.x + (player.vx ?? 0) * flightSeconds, y: player.y + (player.vy ?? 0) * flightSeconds }
  }
  return aim
}

/** An archer stands still and shoots at the Player Character whenever its bow is ready and the player is in range. */
export class ArcherProcess implements WorldObjectProcess {
  readonly id = PROCESS_IDS.archer
  readonly definitionId = PROCESS_IDS.archer

  tick(context: ProcessTickContext): void {
    if (context.worldObject.roomId !== context.state.currentRoomId || context.state.outcome !== 'playing') {
      return
    }
    const archer = stateOf<ArcherState>(context.worldObject)
    const player = context.state.worldObjects.find((worldObject) => worldObject.id === WORLD_OBJECT_IDS.player)
    const playerState = player ? stateOf<TargetState>(player) : undefined
    if (!archer.alive || archer.passive || !player || player.roomId !== context.worldObject.roomId || !playerState?.alive) {
      archer.preAttacking = false
      archer.preAttackRemainingMs = 0
      return
    }

    const dx = playerState.x - archer.x
    const dy = playerState.y - archer.y
    archer.facing = dx < 0 ? 'left' : 'right'
    archer.attackCooldownMs = Math.max(0, (archer.attackCooldownMs ?? 0) - context.tickDurationMs)
    const distance = Math.hypot(dx, dy)
    if (archer.attackCooldownMs > 0 || distance > ARCHER_CONFIG.rangePx || distance === 0) {
      archer.preAttacking = false
      archer.preAttackRemainingMs = 0
      return
    }

    const arrow = (archer.arrowIds ?? [])
      .map((id) => context.state.worldObjects.find((worldObject) => worldObject.id === id))
      .find((candidate) => candidate && !stateOf<ArrowState>(candidate).alive)
    if (!arrow) {
      archer.preAttacking = false
      archer.preAttackRemainingMs = 0
      return
    }

    const windUpMs = resolvePreAttackMs(ENEMY_PRE_ATTACK_CONFIG.archerShotMs)
    if (windUpMs > 0) {
      if (!archer.preAttacking) {
        archer.preAttacking = true
        archer.preAttackRemainingMs = windUpMs
        return
      }
      archer.preAttackRemainingMs = Math.max(0, (archer.preAttackRemainingMs ?? 0) - context.tickDurationMs)
      if (archer.preAttackRemainingMs > 0) {
        return
      }
    }
    archer.preAttacking = false
    archer.preAttackRemainingMs = 0

    // Loose the arrow from just in front of the archer, aimed at where the player will be (`aimPoint`).
    const aim = aimPoint(archer, playerState)
    const aimDistance = Math.hypot(aim.x - archer.x, aim.y - archer.y) || 1
    const dirX = (aim.x - archer.x) / aimDistance
    const dirY = (aim.y - archer.y) / aimDistance
    const arrowState = stateOf<ArrowState>(arrow)
    arrowState.x = archer.x + dirX * 40
    arrowState.y = archer.y + dirY * 40
    arrowState.flightVx = dirX * ARCHER_CONFIG.arrowSpeed
    arrowState.flightVy = dirY * ARCHER_CONFIG.arrowSpeed
    arrowState.angle = (Math.atan2(dirY, dirX) * 180) / Math.PI
    arrowState.travelled = 0
    arrowState.shooterId = context.worldObject.id
    arrowState.redirected = false
    arrowState.vx = 0
    arrowState.vy = 0
    arrowState.alive = true
    arrowState.destroyed = false
    archer.lastShotTick = context.state.simulationTick
    archer.attackCooldownMs = ARCHER_CONFIG.cooldownMs
  }
}

/**
 * Moves a flying arrow in a straight line. It stops at the first wall, room edge or Obstacle (a crate or a
 * boulder blocks it), and hurts the first Character it reaches other than its archer. A flying arrow is named, so
 * `acc` can throw it: from then on the Throw flies it (towards a target, at the Throw's speed), it passes through
 * the player instead of its archer, and it ends where the Throw ends. A landed arrow is Destroyed until loosed again.
 */
export class ArrowFlightProcess implements WorldObjectProcess {
  readonly id = PROCESS_IDS.arrow
  readonly definitionId = PROCESS_IDS.arrow

  tick(context: ProcessTickContext): void {
    if (context.worldObject.roomId !== context.state.currentRoomId || context.state.outcome !== 'playing') {
      return
    }
    const arrow = stateOf<ArrowState>(context.worldObject)
    if (!arrow.alive) {
      return
    }
    if (arrow.thrown) {
      this.flyThrown(context, arrow)
      return
    }
    if (arrow.redirected) {
      // Its Throw has ended without hitting anything (it arrived, or the room edge stopped it).
      this.land(context)
      return
    }

    // Advance in steps no longer than the tip, so a fast arrow cannot skip over a thin wall or a Character's edge.
    const dt = context.tickDurationMs / 1000
    const distance = Math.hypot(arrow.flightVx, arrow.flightVy) * dt
    const steps = Math.max(1, Math.ceil(distance / arrow.height))
    for (let step = 0; step < steps && arrow.alive; step += 1) {
      arrow.x += (arrow.flightVx * dt) / steps
      arrow.y += (arrow.flightVy * dt) / steps
      arrow.travelled += distance / steps
      if (arrow.travelled > ARCHER_CONFIG.rangePx + 400 || this.strikes(context, arrow, arrow.flightVx, arrow.flightVy)) {
        this.land(context)
      }
    }
  }

  /** On the first tick of a Throw, hands the arrow's flight over to the Throw; every tick, checks what its tip hits. */
  private flyThrown(context: ProcessTickContext, arrow: ArrowState): void {
    if (!arrow.redirected) {
      arrow.redirected = true
      arrow.shooterId = WORLD_OBJECT_IDS.player
      arrow.vx = arrow.flightVx
      arrow.vy = arrow.flightVy
      arrow.flightVx = 0
      arrow.flightVy = 0
    }
    const vx = arrow.vx ?? 0
    const vy = arrow.vy ?? 0
    if (vx !== 0 || vy !== 0) {
      arrow.angle = (Math.atan2(vy, vx) * 180) / Math.PI
    }
    // `strikes` first, so that a target it can hurt is hurt; what is left is a plate or the player it spares.
    if (this.strikes(context, arrow, vx, vy) || this.touchesTarget(context, arrow, vx, vy)) {
      this.land(context)
    }
  }

  private land(context: ProcessTickContext): void {
    destroyWorldObject(context.state, context.worldObject)
  }

  /** The tip: a small square at the front, whatever the direction. */
  private tipOf(arrow: ArrowState, vx: number, vy: number): Box {
    const speed = Math.hypot(vx, vy) || 1
    return {
      x: arrow.x + (vx / speed) * (arrow.width / 2),
      y: arrow.y + (vy / speed) * (arrow.width / 2),
      width: arrow.height,
      height: arrow.height,
    }
  }

  /** True when the tip is over the object the player threw the arrow at, whatever that object's collider. */
  private touchesTarget(context: ProcessTickContext, arrow: ArrowState, vx: number, vy: number): boolean {
    const { targetObjectId } = arrow.thrown as { targetObjectId?: string | null }
    const target = inRoom(context).find((other) => other.id === targetObjectId)
    if (!target) {
      return false
    }
    const targetState = stateOf<TargetState>(target)
    return targetState.alive !== false && collision.overlaps(this.tipOf(arrow, vx, vy), boxFromState(targetState))
  }

  /** True when the tip is out of the room, in a wall, or hits. */
  private strikes(context: ProcessTickContext, arrow: ArrowState, vx: number, vy: number): boolean {
    const tip = this.tipOf(arrow, vx, vy)
    const room = context.state.rooms.find((candidate) => candidate.id === context.state.currentRoomId)
    const bounds = room?.bounds
    const outside =
      bounds !== undefined &&
      (tip.x < bounds.left || tip.x > bounds.right || tip.y < bounds.top || tip.y > bounds.bottom)
    if (outside || (room?.walls ?? []).some((wall) => collision.overlaps(tip, wall))) {
      return true
    }
    const hit = inRoom(context).find((other) => this.blocks(context, arrow, other, tip))
    if (!hit) {
      return false
    }
    const target = stateOf<TargetState>(hit)
    if (colliderTagsOf(hit).some((tag) => tag.class === 'character') && typeof target.health === 'number') {
      applyDamage(hit, ARCHER_CONFIG.arrowDamage, { fromX: arrow.x - vx, fromY: arrow.y - vy, dirX: vx, dirY: vy })
      applyPlayerDefeat(context.state)
    }
    return true
  }

  /**
   * A Character or Obstacle under the tip stops the arrow, except the one it passes through and, while an archer's
   * arrow has not been thrown by the player, every other archer: a line of archers does not shoot itself. Guards in
   * the way are hit.
   */
  private blocks(context: ProcessTickContext, arrow: ArrowState, other: WorldObject, tip: Box): boolean {
    if (other === context.worldObject || other.id === arrow.shooterId) {
      return false
    }
    if (!arrow.redirected && other.metadata.kind === 'archer') {
      return false
    }
    const target = stateOf<TargetState>(other)
    const solid = colliderTagsOf(other).some((tag) => tag.class === 'obstacle' || tag.class === 'character')
    return solid && target.alive !== false && !target.equippedBy && collision.overlaps(tip, boxFromState(target))
  }
}
