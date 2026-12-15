import { ShapeCollisionWorld, boxFromState } from './CollisionWorld.ts'
import { isDormant } from './Dormant.ts'
import type { CollisionWorld } from './CollisionWorld.ts'
import { CHARACTER_ROLES, isHostileRole } from './CharacterState.ts'
import type { CharacterCombatState } from './CharacterState.ts'
import { applyDamage } from './Damage.ts'
import { weaponFor } from './WeaponDefinition.ts'
import type { WorldObject } from './WorldObject.ts'
import { getMutableWorldObjectState } from './WorldObjectState.ts'
import type { MutableWorldObjectState } from './WorldObjectState.ts'
import type { WorldState } from './WorldState.ts'

export type AttackResult =
  | { readonly status: 'hit'; readonly targetId: string; readonly damage: number }
  /** The swing reached only a target that held weapons cannot hurt. */
  | { readonly status: 'immune'; readonly targetId: string }
  | { readonly status: 'missed' }
  | { readonly status: 'no-target' }
  | { readonly status: 'cooling-down' }
  | { readonly status: 'unarmed' }

export interface AttackOptions {
  /** When true, swinging with no target in reach still triggers attack animation and weapon cooldown. */
  readonly commitOnMiss?: boolean
}

type EquippedWeaponState = MutableWorldObjectState & {
  equippedBy?: string | null
  weaponAttackDistance?: number
  weaponStrikeDamage?: number
}

function characterState(worldObject: WorldObject): CharacterCombatState {
  return getMutableWorldObjectState<CharacterCombatState>(worldObject)
}

function boxOf(worldObject: WorldObject) {
  return boxFromState(characterState(worldObject))
}

export class CombatService {
  private readonly collision: CollisionWorld

  constructor(collision: CollisionWorld = new ShapeCollisionWorld()) {
    this.collision = collision
  }

  attack(state: WorldState, attackerId: string, options?: AttackOptions): AttackResult {
    const attacker = state.worldObjects.find((worldObject) => worldObject.id === attackerId)
    if (!attacker) {
      throw new Error(`Unknown attacker "${attackerId}".`)
    }

    const attackerState = characterState(attacker)
    // There are no bare-handed attacks.
    if (attackerState.weaponId === null) {
      return { status: 'unarmed' }
    }
    if (attackerState.attackCooldownMs > 0) {
      return { status: 'cooling-down' }
    }

    const weapon = weaponFor(attackerState.weaponId)
    const equippedWeapon = weapon.id === 'dagger'
      ? state.worldObjects.find((worldObject) =>
          worldObject.metadata.role === 'weapon' &&
          getMutableWorldObjectState<EquippedWeaponState>(worldObject).equippedBy === attackerId,
        )
      : undefined
    const equippedState = equippedWeapon
      ? getMutableWorldObjectState<EquippedWeaponState>(equippedWeapon)
      : undefined
    const attackReach = (attackerState.strikeReach ?? weapon.reach) + (equippedState?.weaponAttackDistance ?? 0)
    const attackerIsHostile = isHostileRole(attacker.metadata.role)
    const candidates = state.worldObjects
      .filter(
        (worldObject) =>
          worldObject !== attacker &&
          worldObject.roomId === state.currentRoomId &&
          // Characters, and Target Dummies, which only the player's side strikes.
          (CHARACTER_ROLES.includes(String(worldObject.metadata.role)) ||
            (!attackerIsHostile && worldObject.metadata.kind === 'dummy')) &&
          characterState(worldObject).alive &&
          !isDormant(worldObject) &&
          // A Hostile Character never attacks another Hostile Character.
          !(attackerIsHostile && isHostileRole(worldObject.metadata.role)),
      )
      .map((worldObject) => ({ worldObject, box: boxOf(worldObject) }))

    // An immune target never shields one in reach that can be hurt.
    const hurtable = candidates.filter(({ worldObject }) => !characterState(worldObject).meleeImmune)
    const target =
      this.collision.nearestWithin(boxOf(attacker), hurtable, attackReach) ??
      this.collision.nearestWithin(boxOf(attacker), candidates, attackReach)
    if (!target) {
      if (!options?.commitOnMiss) {
        return { status: 'no-target' }
      }
      attackerState.attackCooldownMs = weapon.cooldownMs
      attackerState.attackSequence = (attackerState.attackSequence ?? 0) + 1
      const nearest = this.collision.nearestWithin(boxOf(attacker), candidates, Number.POSITIVE_INFINITY)
      if (nearest) {
        const nearestState = characterState(nearest.worldObject)
        if (nearestState.x !== attackerState.x) {
          attackerState.facing = nearestState.x < attackerState.x ? 'left' : 'right'
        }
      }
      return { status: 'missed' }
    }

    const targetState = characterState(target.worldObject)
    targetState.discovered = true
    attackerState.attackCooldownMs = weapon.cooldownMs
    attackerState.attackSequence = (attackerState.attackSequence ?? 0) + 1
    attackerState.facing = targetState.x < attackerState.x ? 'left' : 'right'
    if (targetState.meleeImmune) {
      return { status: 'immune', targetId: target.worldObject.id }
    }
    const damage = attackerState.strikeDamage ?? equippedState?.weaponStrikeDamage ?? weapon.damage
    applyDamage(target.worldObject, damage, { fromX: attackerState.x, fromY: attackerState.y })
    return { status: 'hit', targetId: target.worldObject.id, damage }
  }

  advanceCooldowns(state: WorldState, elapsedMs: number): void {
    for (const worldObject of state.worldObjects) {
      if (CHARACTER_ROLES.includes(String(worldObject.metadata.role))) {
        const character = characterState(worldObject)
        character.attackCooldownMs = Math.max(0, character.attackCooldownMs - elapsedMs)
      }
    }
  }
}
