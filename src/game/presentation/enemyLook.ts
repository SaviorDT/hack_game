import type { WorldObject } from '../domain/WorldObject.ts'
import type { WorldState } from '../domain/WorldState.ts'

/** Texture key for the training-dummy sprite (straw sack on a post). */
export const DUMMY_TEXTURE_KEY = 'dummy'

/** A guard whose single strike kills the player is drawn with the guard sprite, tinted violet. */
export const ONE_HIT_GUARD_TINT = 0xc090ff

/** A Target Dummy that held weapons cannot hurt is drawn tinted steel blue. */
export const MELEE_IMMUNE_TINT = 0x7fb0ff

function stateOf(worldObject: WorldObject | undefined): Record<string, unknown> {
  const state = worldObject?.state
  return typeof state === 'object' && state !== null && !Array.isArray(state) ? (state as Record<string, unknown>) : {}
}

function isGuardRole(worldObject: WorldObject): boolean {
  return worldObject.metadata.role === 'guard' || worldObject.metadata.role === 'enemy'
}

/** A guard that never moves or attacks (a training dummy). */
export function isPassiveGuard(worldObject: WorldObject): boolean {
  return isGuardRole(worldObject) && worldObject.metadata.kind === undefined && stateOf(worldObject).passive === true
}

/** Target Dummies and passive guards both draw with the dummy sprite. */
export function looksLikeDummy(worldObject: WorldObject): boolean {
  return worldObject.metadata.kind === 'dummy' || isPassiveGuard(worldObject)
}

/** Whether held-weapon attacks do nothing to it. */
export function isMeleeImmune(worldObject: WorldObject): boolean {
  return stateOf(worldObject).meleeImmune === true
}

/** A plain, non-passive guard whose strike takes at least the player's full Health. */
export function isOneHitGuard(worldObject: WorldObject, state: WorldState): boolean {
  if (!isGuardRole(worldObject) || worldObject.metadata.kind !== undefined || isPassiveGuard(worldObject)) return false
  const strikeDamage = stateOf(worldObject).strikeDamage
  const player = state.worldObjects.find((candidate) => candidate.metadata.role === 'player')
  const playerMaxHealth = stateOf(player).maxHealth
  return typeof strikeDamage === 'number' && typeof playerMaxHealth === 'number' && strikeDamage >= playerMaxHealth
}
