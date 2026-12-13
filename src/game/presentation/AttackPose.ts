import type { WorldState } from '../domain/WorldState.ts'

/** Back to the camera, the far arm thrust out: the hacker strikes this while a held weapon swings. */
export const PLAYER_ATTACK_POSE_TEXTURE_KEY = 'player-attack-pose'

/**
 * True while a weapon equipped by `holderId` is mid-swing, so the attack pose
 * plays only for armed attacks (hit or miss) and never for unarmed ones.
 */
export function isSwingingEquippedWeapon(state: WorldState, holderId: string): boolean {
  return state.worldObjects.some((worldObject) => {
    if (worldObject.metadata.role !== 'weapon') return false
    const weapon = worldObject.state as { equippedBy?: unknown; attackElapsedMs?: unknown; attackDurationMs?: unknown }
    if (weapon.equippedBy !== holderId) return false
    const duration = typeof weapon.attackDurationMs === 'number' ? weapon.attackDurationMs : 0
    const elapsed = typeof weapon.attackElapsedMs === 'number' ? weapon.attackElapsedMs : 0
    return duration > 0 && elapsed < duration
  })
}
