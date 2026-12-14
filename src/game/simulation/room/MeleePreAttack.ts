import { resolvePreAttackMs } from '../../content/enemyAttackConstants.ts'
import type { CharacterCombatState } from '../../domain/CharacterState.ts'
import type { CombatService } from '../../domain/CombatService.ts'
import { applyPlayerDefeat } from '../../domain/PlayerDefeat.ts'
import type { WorldObject } from '../../domain/WorldObject.ts'
import type { WorldState } from '../../domain/WorldState.ts'
import { brake, GUARD_ACCELERATION } from '../Drive.ts'
import { pursue } from '../Pursuit.ts'

export type MeleePreAttackActor = CharacterCombatState & {
  speed: number
  chasing?: boolean
  attacking?: boolean
}

export interface MeleePreAttackTickContext {
  readonly state: WorldState
  readonly worldObject: WorldObject
  readonly tickDurationMs: number
}

export interface MeleePreAttackParams {
  readonly reach: number
  readonly gap: number
  readonly windUpMs: number
  readonly speed: number
}

export type MeleePreAttackStepResult = 'winding-up' | 'struck' | 'missed' | 'idle'

export function resetMeleePreAttack(
  actor: Pick<CharacterCombatState, 'preAttacking' | 'preAttackRemainingMs'>,
): void {
  actor.preAttacking = false
  actor.preAttackRemainingMs = 0
}

function executeCommittedStrike(
  context: MeleePreAttackTickContext,
  combat: CombatService,
  actor: MeleePreAttackActor,
): MeleePreAttackStepResult {
  resetMeleePreAttack(actor)
  const result = combat.attack(context.state, context.worldObject.id, { commitOnMiss: true })
  actor.attacking = result.status === 'hit' || result.status === 'missed'
  applyPlayerDefeat(context.state)
  if (result.status === 'hit') return 'struck'
  if (result.status === 'missed') return 'missed'
  return 'idle'
}

/**
 * Shared melee pre-attack wind-up state machine for Guards, Boss melee, and Behavior Tree melee.
 * Once entered, the attacker commits to the swing (animating and entering cooldown even if dodged).
 */
export function stepMeleePreAttack(
  context: MeleePreAttackTickContext,
  combat: CombatService,
  actor: MeleePreAttackActor,
  target: Pick<CharacterCombatState, 'x'>,
  params: MeleePreAttackParams,
): MeleePreAttackStepResult {
  if (actor.preAttacking || (actor.preAttackRemainingMs ?? 0) > 0) {
    brake(context.worldObject, params.speed, GUARD_ACCELERATION, context.tickDurationMs)
    const remaining = Math.max(0, (actor.preAttackRemainingMs ?? 0) - context.tickDurationMs)
    actor.preAttackRemainingMs = remaining
    if (remaining > 0) {
      actor.preAttacking = true
      actor.chasing = false
      actor.attacking = false
      return 'winding-up'
    }
    return executeCommittedStrike(context, combat, actor)
  }

  if (params.gap <= params.reach && actor.attackCooldownMs <= 0) {
    if (target.x !== actor.x) {
      actor.facing = target.x < actor.x ? 'left' : 'right'
    }
    const windUp = resolvePreAttackMs(params.windUpMs)
    if (windUp > 0) {
      actor.preAttackRemainingMs = windUp
      actor.preAttacking = true
      actor.chasing = false
      actor.attacking = false
      brake(context.worldObject, params.speed, GUARD_ACCELERATION, context.tickDurationMs)
      return 'winding-up'
    }
    return executeCommittedStrike(context, combat, actor)
  }

  return 'idle'
}

/**
 * Walks a melee attacker up to its target, slowing to stop with the target just within `reach` (the centre distance
 * minus the gap still to close); once in reach it brakes.
 */
export function closeIntoReach(
  context: MeleePreAttackTickContext,
  actor: Pick<CharacterCombatState, 'x' | 'y'>,
  target: Pick<CharacterCombatState, 'x' | 'y'>,
  params: Pick<MeleePreAttackParams, 'reach' | 'gap' | 'speed'>,
): void {
  if (params.gap > params.reach) {
    const stopDistance = Math.hypot(target.x - actor.x, target.y - actor.y) - (params.gap - params.reach)
    pursue(context.state, context.worldObject, target, params.speed, context.tickDurationMs, stopDistance)
  } else {
    brake(context.worldObject, params.speed, GUARD_ACCELERATION, context.tickDurationMs)
  }
}
