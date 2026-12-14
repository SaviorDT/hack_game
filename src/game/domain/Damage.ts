import { CHARACTER_ROLES, type CharacterCombatState } from './CharacterState.ts'
import type { WorldObject } from './WorldObject.ts'
import { getMutableWorldObjectState } from './WorldObjectState.ts'
import { DEFAULT_DRAG, DEFAULT_FRICTION } from '../simulation/physicsConstants.ts'

/** Knockback travel distance (px) during hitstun for any damaged Character. */
export const DAMAGE_KNOCKBACK_DISTANCE = 60
/** Duration (ms of game time) during which walking/pursuit drives yield to knockback. */
export const DAMAGE_KNOCKBACK_DURATION_MS = 150

export interface DamageSource {
  readonly fromX: number
  readonly fromY: number
  /** Fallback direction when `fromX/fromY` matches the target centre (e.g., projectile flight). */
  readonly dirX?: number
  readonly dirY?: number
}

/** Computes initial knockback speed (px/s) needed to travel `distancePx` over `durationMs` under default decay. */
export function knockbackSpeedForDistance(
  distancePx: number = DAMAGE_KNOCKBACK_DISTANCE,
  durationMs: number = DAMAGE_KNOCKBACK_DURATION_MS,
  decayPerSec: number = DEFAULT_DRAG + DEFAULT_FRICTION,
): number {
  const durationSec = durationMs / 1000
  if (durationSec <= 0 || distancePx <= 0) {
    return 0
  }
  if (decayPerSec <= 0) {
    return distancePx / durationSec
  }
  return (distancePx * decayPerSec) / (1 - Math.exp(-decayPerSec * durationSec))
}

/** Unit knockback vector pointing away from the damage source, falling back to facing. */
export function knockbackDirection(
  state: Pick<CharacterCombatState, 'x' | 'y' | 'facing'>,
  source: DamageSource,
): { nx: number; ny: number } {
  const dx = state.x - source.fromX
  const dy = state.y - source.fromY
  const dist = Math.hypot(dx, dy)
  if (dist > 0) {
    return { nx: dx / dist, ny: dy / dist }
  }
  const dirLen = Math.hypot(source.dirX ?? 0, source.dirY ?? 0)
  if (dirLen > 0) {
    return { nx: (source.dirX ?? 0) / dirLen, ny: (source.dirY ?? 0) / dirLen }
  }
  return { nx: state.facing === 'left' ? 1 : -1, ny: 0 }
}

/** Applies damage, records hit sequence/origin, and imparts knockback to surviving Characters and Target Dummies. */
export function applyDamage(target: WorldObject, damage: number, source: DamageSource): boolean {
  const state = getMutableWorldObjectState<CharacterCombatState>(target)
  if (damage <= 0 || state.alive === false || typeof state.health !== 'number') {
    return false
  }

  state.health = Math.max(0, state.health - damage)
  state.alive = state.health > 0
  state.damageSequence = (state.damageSequence ?? 0) + 1
  state.lastDamageFromX = source.fromX
  state.lastDamageFromY = source.fromY
  if (typeof source.dirX === 'number') state.lastDamageDirX = source.dirX
  if (typeof source.dirY === 'number') state.lastDamageDirY = source.dirY

  const takesKnockback = CHARACTER_ROLES.includes(String(target.metadata.role)) || target.metadata.kind === 'dummy'
  if (state.alive && takesKnockback) {
    const { nx, ny } = knockbackDirection(state, source)
    const speed = knockbackSpeedForDistance()
    state.vx = nx * speed
    state.vy = ny * speed
    state.knockbackMs = DAMAGE_KNOCKBACK_DURATION_MS
  }

  return true
}
