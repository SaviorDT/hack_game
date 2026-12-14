import { RAT_CONFIG } from '../../content/ratConstants.ts'
import { PROCESS_IDS, WORLD_OBJECT_IDS } from '../../content/roomConstants.ts'
import type { CharacterCombatState } from '../../domain/CharacterState.ts'
import { ShapeCollisionWorld, boxFromState, type Bounds } from '../../domain/CollisionWorld.ts'
import { CombatService } from '../../domain/CombatService.ts'
import { isDormant } from '../../domain/Dormant.ts'
import { weaponFor } from '../../domain/WeaponDefinition.ts'
import { getMutableWorldObjectState } from '../../domain/WorldObjectState.ts'
import { accelerateToward, GUARD_ACCELERATION } from '../Drive.ts'
import type { ProcessTickContext, WorldObjectProcess } from '../TickSimulationEngine.ts'
import { closeIntoReach, resetMeleePreAttack, stepMeleePreAttack } from './MeleePreAttack.ts'

export type RatState = CharacterCombatState & {
  speed: number
  chasing?: boolean
  attacking?: boolean
  thrown?: unknown
  /** The heading it scurries along (a unit vector), kept until `wanderRemainingMs` runs out or it is blocked. */
  wanderDirX?: number
  wanderDirY?: number
  wanderRemainingMs?: number
  /** Game time since it picked its heading, so a rat that has not got up to speed yet is not taken as blocked. */
  wanderElapsedMs?: number
  /** Game time it still stands dazed after landing from a Throw. */
  dazedRemainingMs?: number
}

const collision = new ShapeCollisionWorld()
const combat = new CombatService(collision)

/**
 * A Rat scurries about at random, picking a new heading every so often or when something blocks it. Only a player
 * inside `RAT_CONFIG.attackRadius` makes it turn, chase and bite (like a guard's strike). A rat that was thrown
 * stands dazed for a moment after it lands, so a pile of thrown rats stays put long enough to be hit together.
 */
export class RatProcess implements WorldObjectProcess {
  readonly id = PROCESS_IDS.rat
  readonly definitionId = PROCESS_IDS.rat
  /** Rolls each new heading and how long the rat keeps it; tests pass their own. */
  private readonly random: () => number

  constructor(random?: () => number) {
    this.random = random ?? (() => Math.random())
  }

  tick(context: ProcessTickContext): void {
    if (context.worldObject.roomId !== context.state.currentRoomId || context.state.outcome !== 'playing') return

    const rat = getMutableWorldObjectState<RatState>(context.worldObject)
    if (!rat.alive || isDormant(context.worldObject)) {
      resetMeleePreAttack(rat)
      return
    }
    if (this.isOffItsFeet(context, rat)) return

    const player = this.playerOf(context)
    if (player && Math.hypot(player.x - rat.x, player.y - rat.y) <= RAT_CONFIG.attackRadius) {
      this.goFor(context, rat, player)
      return
    }
    resetMeleePreAttack(rat)
    rat.chasing = false
    rat.attacking = false
    this.wander(context, rat)
  }

  /** Thrown, knocked back or dazed after a Throw: it does nothing of its own. */
  private isOffItsFeet(context: ProcessTickContext, rat: RatState): boolean {
    if (rat.thrown) {
      rat.dazedRemainingMs = RAT_CONFIG.dazedMs
    } else if ((rat.knockbackMs ?? 0) <= 0 && (rat.dazedRemainingMs ?? 0) <= 0) {
      return false
    }
    resetMeleePreAttack(rat)
    rat.chasing = false
    rat.attacking = false
    if (!rat.thrown && (rat.knockbackMs ?? 0) <= 0) {
      rat.dazedRemainingMs = Math.max(0, (rat.dazedRemainingMs ?? 0) - context.tickDurationMs)
      rat.wanderRemainingMs = 0
      accelerateToward(context.worldObject, 0, 0, RAT_CONFIG.skidDeceleration, context.tickDurationMs)
    }
    return true
  }

  private playerOf(context: ProcessTickContext): CharacterCombatState | undefined {
    const playerObject = context.state.worldObjects.find((candidate) => candidate.id === WORLD_OBJECT_IDS.player)
    if (!playerObject || playerObject.roomId !== context.worldObject.roomId) return undefined
    const player = getMutableWorldObjectState<CharacterCombatState>(playerObject)
    return player.alive ? player : undefined
  }

  /** Inside the circle: face the player, bite when in reach, otherwise run up to it. */
  private goFor(context: ProcessTickContext, rat: RatState, player: CharacterCombatState): void {
    if (player.x !== rat.x) rat.facing = player.x < rat.x ? 'left' : 'right'
    const reach = weaponFor(rat.weaponId).reach
    const gap = collision.gap(boxFromState(rat), boxFromState(player))
    const step = stepMeleePreAttack(context, combat, rat, player, {
      reach,
      gap,
      windUpMs: RAT_CONFIG.preAttackMs,
      speed: RAT_CONFIG.chaseSpeed,
    })
    if (step !== 'idle') return
    rat.attacking = false
    rat.chasing = true
    rat.wanderRemainingMs = 0
    closeIntoReach(context, rat, player, { reach, gap, speed: RAT_CONFIG.chaseSpeed })
  }

  /** Runs along its heading at its own speed, picking a new one when the old one runs out or it is blocked. */
  private wander(context: ProcessTickContext, rat: RatState): void {
    rat.wanderRemainingMs = (rat.wanderRemainingMs ?? 0) - context.tickDurationMs
    rat.wanderElapsedMs = (rat.wanderElapsedMs ?? 0) + context.tickDurationMs
    const blocked =
      rat.wanderElapsedMs >= RAT_CONFIG.stuckGraceMs && Math.hypot(rat.vx ?? 0, rat.vy ?? 0) < rat.speed / 2
    if (rat.wanderRemainingMs <= 0 || blocked || rat.wanderDirX === undefined) this.pickHeading(rat)
    const bounds = context.state.rooms.find((room) => room.id === context.worldObject.roomId)?.bounds
    if (bounds) turnFromEdges(rat, bounds)

    const dirX = rat.wanderDirX ?? 0
    const dirY = rat.wanderDirY ?? 0
    if (dirX !== 0) rat.facing = dirX < 0 ? 'left' : 'right'
    // Gated at the faster of its two speeds, so a rat that ran out of the circle at chase speed slows back down.
    const gate = Math.max(rat.speed, RAT_CONFIG.chaseSpeed)
    accelerateToward(context.worldObject, dirX * rat.speed, dirY * rat.speed, GUARD_ACCELERATION, context.tickDurationMs, gate)
  }

  private pickHeading(rat: RatState): void {
    const angle = this.random() * Math.PI * 2
    rat.wanderDirX = Math.cos(angle)
    rat.wanderDirY = Math.sin(angle)
    rat.wanderRemainingMs = RAT_CONFIG.wanderMinMs + this.random() * (RAT_CONFIG.wanderMaxMs - RAT_CONFIG.wanderMinMs)
    rat.wanderElapsedMs = 0
  }
}

/** Mirrors the heading off any room edge the rat is within `edgeMarginPx` of and running towards. */
function turnFromEdges(rat: RatState, bounds: Bounds): void {
  const margin = RAT_CONFIG.edgeMarginPx
  const dirX = rat.wanderDirX ?? 0
  const dirY = rat.wanderDirY ?? 0
  const nearLeft = rat.x - rat.width / 2 - bounds.left < margin
  const nearRight = bounds.right - (rat.x + rat.width / 2) < margin
  const nearTop = rat.y - rat.height / 2 - bounds.top < margin
  const nearBottom = bounds.bottom - (rat.y + rat.height / 2) < margin
  if ((nearLeft && dirX < 0) || (nearRight && dirX > 0)) rat.wanderDirX = -dirX
  if ((nearTop && dirY < 0) || (nearBottom && dirY > 0)) rat.wanderDirY = -dirY
}
