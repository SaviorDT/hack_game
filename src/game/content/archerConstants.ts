import { ENEMY_PRE_ATTACK_CONFIG } from './enemyAttackConstants.ts'

/** Tuning for archers and their arrows. */
export const ARCHER_CONFIG = {
  /** Arrows each archer owns; a fired arrow is reused once it has landed. */
  arrowsPerArcher: 3,
  /** Bow-draw wind-up before loosing an arrow, in game time. */
  preAttackMs: ENEMY_PRE_ATTACK_CONFIG.archerShotMs,
  /** Time between shots, in game time (so Command Mode slows it too). */
  cooldownMs: 1500,
  /** The archer only shoots at a player within this distance (centre to centre); room entrances stay out of reach. */
  rangePx: 1300,
  /** Arrow flight speed. */
  arrowSpeed: 1000,
  /**
   * Aim where a walking player will be when the arrow arrives, not where they are now. A player in a Throw (thrown
   * by `acc`) is too fast to lead, so the archer aims at where they are and misses.
   */
  leadsWalkingTarget: true,
  /** Health an arrow takes from the Character it hits. */
  arrowDamage: 1.5,
  /** An arrow's collider, pointing along its flight. */
  arrowSize: { width: 28, height: 10 },
} as const

export function arrowIdsFor(archerId: string): string[] {
  return Array.from({ length: ARCHER_CONFIG.arrowsPerArcher }, (_, index) => `${archerId}arrow${index + 1}`)
}

/** The name a player types for an archer's arrows while they fly: `arrow1`, `arrow2`, … (so `arrow*` takes them all). */
export function arrowNamesFor(archerId: string): string[] {
  return arrowIdsFor(archerId).map((_, index) => `arrow${index + 1}`)
}
