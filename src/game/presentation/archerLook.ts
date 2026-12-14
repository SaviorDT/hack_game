import release from '../../assets/game/characters/archer/release.png'
import recover from '../../assets/game/characters/archer/recover.png'
import { SIMULATION_TICK_MS } from '../simulation/tickConstants.ts'

export const ARCHER_SHOT_POSE_MS = { release: 100, recover: 160 } as const
export const ARCHER_SHOT_TEXTURE_URLS = { 'archer-release': release, 'archer-recover': recover } as const

/** Driven by the actual shot tick, not the end of a potentially cancelled bow draw. */
export function archerTexture(state: { preAttacking?: unknown; lastShotTick?: unknown }, tick: number, dying: boolean): string {
  if (dying) return 'archer'
  if (state.preAttacking === true) return 'archer-pre-attack'
  if (typeof state.lastShotTick !== 'number') return 'archer'
  const age = (tick - state.lastShotTick) * SIMULATION_TICK_MS
  if (age < 0) return 'archer'
  if (age < ARCHER_SHOT_POSE_MS.release) return 'archer-release'
  if (age < ARCHER_SHOT_POSE_MS.release + ARCHER_SHOT_POSE_MS.recover) return 'archer-recover'
  return 'archer'
}
