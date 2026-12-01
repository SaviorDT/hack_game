/**
 * Enemy pre-attack wind-up timing constants (in milliseconds of game time).
 * Simulation processes advance in game time, so Command Mode (0.25x) slows wind-ups too.
 * Set any duration to 0 to disable the wind-up delay for that enemy attack.
 * Human-adjustable parameters for combat feel tuning.
 */

export const DEFAULT_GUARD_PRE_ATTACK_MS = 150
export const DEFAULT_ARCHER_PRE_ATTACK_MS = 100
export const DEFAULT_BOSS_MELEE_PRE_ATTACK_MS = 150
export const DEFAULT_BOSS_VOLLEY_PRE_ATTACK_MS = 1500
export const DEFAULT_BOSS_DASH_PRE_ATTACK_MS = 1000
export const DEFAULT_BT_CHARGE_PRE_ATTACK_MS = 300

export const ENEMY_PRE_ATTACK_CONFIG = {
  /** Guard melee wind-up duration before swinging (ms). */
  guardMeleeMs: DEFAULT_GUARD_PRE_ATTACK_MS,
  /** Archer bow-draw wind-up duration before loosing an arrow (ms). */
  archerShotMs: DEFAULT_ARCHER_PRE_ATTACK_MS,
  /** Boss melee wind-up duration while chasing before swinging (ms). */
  bossMeleeMs: DEFAULT_BOSS_MELEE_PRE_ATTACK_MS,
  /** Boss wind-up standing still before firing the first Blade wave (ms). */
  bossVolleyMs: DEFAULT_BOSS_VOLLEY_PRE_ATTACK_MS,
  /** Boss retreat wind-up duration before launching a straight dash (ms). */
  bossDashMs: DEFAULT_BOSS_DASH_PRE_ATTACK_MS,
  /** Behavior tree charge_attack wind-up duration in the AI editor (ms). */
  behaviorTreeChargeMs: DEFAULT_BT_CHARGE_PRE_ATTACK_MS,
} as const

/** Clamps a configured or overridden pre-attack wind-up duration to >= 0 ms. */
export function resolvePreAttackMs(defaultMs: number, overrideMs?: number): number {
  const value = typeof overrideMs === 'number' && Number.isFinite(overrideMs) ? overrideMs : defaultMs
  return Math.max(0, value)
}
