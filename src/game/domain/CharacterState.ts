import type { MutableWorldObjectState } from './WorldObjectState.ts'

export interface CharacterState extends MutableWorldObjectState {
  x: number
  y: number
  width: number
  height: number
  health: number
  maxHealth: number
  alive: boolean
  discovered: boolean
  weaponId: string | null
  attackCooldownMs: number
  facing: 'left' | 'right'
}

export const CHARACTER_ROLES: readonly string[] = ['player', 'enemy', 'guard']

/** Roles of Hostile Characters (`guard` is the legacy name of `enemy`). */
export const HOSTILE_ROLES: readonly string[] = ['enemy', 'guard']

export function isHostileRole(role: unknown): boolean {
  return HOSTILE_ROLES.includes(String(role))
}

export type CharacterCombatState = CharacterState & {
  /** Overrides the equipped weapon's damage for this Character's attacks (Strike Damage). */
  strikeDamage?: number
  /** Overrides the equipped weapon's Reach for this Character's attacks. */
  strikeReach?: number
  /** Held-weapon attacks do no damage to it; Impact Damage still does. */
  meleeImmune?: boolean
  attackSequence?: number
  damageSequence?: number
  lastDamageFromX?: number
  lastDamageFromY?: number
  lastDamageDirX?: number
  lastDamageDirY?: number
  knockbackMs?: number
  /** Remaining game-time ms in the current pre-attack wind-up, when > 0. */
  preAttackRemainingMs?: number
  /** True while the character is holding a pre-attack wind-up pose. */
  preAttacking?: boolean
  vx?: number
  vy?: number
}
