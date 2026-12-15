import { ENEMY_PRE_ATTACK_CONFIG } from './enemyAttackConstants.ts'

/** Tuning for the Boss and its Blades. Times are game time, so Command Mode slows them too. */
export const BOSS_CONFIG = {
  maxHealth: 10,
  /**
   * How long the Boss stands still once it comes into play: when its Boss Intro ends, and when the arena is entered
   * again or restarted (a Room Reset or a game-over retry). Tunable.
   */
  spawnHoldMs: 1100,
  /** Within the spawn hold, how long the Boss shows its idle frame with its eye dark before the eye lights up. Keep it below `spawnHoldMs`. Tunable. */
  wakeMs: 600,
  /** Top speed while chasing. */
  chaseSpeed: 200,
  /** Health a melee hit takes from its target. */
  strikeDamage: 2,
  /** Melee reach (px) beyond the Boss's collider, on every side; replaces the guards' reach. Tune this for its attack distance. */
  strikeReach: 10,
  /** Melee wind-up while chasing before swinging (ms). */
  meleeWindUpMs: ENEMY_PRE_ATTACK_CONFIG.bossMeleeMs,
  /**
   * Each time the Boss starts chasing it waits a uniformly random time in [chaseMinMs, chaseMaxMs], counted only
   * while it could switch (not winding up a strike, not knocked back), then starts the volley or the retreat and dash.
   */
  chaseMinMs: 3000,
  chaseMaxMs: 6000,
  /** How far apart the counts of retreat-and-dash and volley starts may get; at the limit the other one is forced. */
  maxPhaseDiff: 3,
  /** Volley: the Boss stands still this long, then fires `waves` waves `waveIntervalMs` apart. */
  volleyWindUpMs: ENEMY_PRE_ATTACK_CONFIG.bossVolleyMs,
  waves: 2,
  waveIntervalMs: 300,
  /** One Blade per angle, from `-fanHalfAngleDeg` to `+fanHalfAngleDeg` around the line to the player. */
  fanHalfAngleDeg: 60,
  fanStepDeg: 10,
  bladeSpeed: 500,
  /** Blades start this far from the Boss's centre, along their direction. */
  bladeSpawnDistance: 40,
  /** Health a Blade (a thrown knife) takes from a target it touches in flight, whatever its speed. */
  bladeImpactDamage: 1,
  /** Health a Blade the player sent back with `acc` takes instead. Tunable. */
  returnedBladeImpactDamage: 0.175,
  bladeSize: { width: 24, height: 24 },
  bladeDisplaySize: 56,
  /** Retreat: back away from the player, then dash. */
  retreatSpeed: 80,
  retreatMs: ENEMY_PRE_ATTACK_CONFIG.bossDashMs,
  dashSpeed: 1200,
  /** How fast the dash reaches its speed, px/s². */
  dashAcceleration: 12000,
  /** Touching the player during a dash deals this much: all of the hacker's Health. */
  dashDamage: 4,
  /** A dash ends once the Boss is this much slower than its dash speed (an Obstacle stopped it; a wall ends it on contact). */
  dashStalledShare: 0.5,
  /** A dash is not judged stalled before it has had this long to get up to speed. */
  dashGraceMs: 150,
  /** The gap (px) at which the Boss counts as touching the player. */
  dashTouchGap: 4,
  /** How long the Boss is stunned after its dash hit the player, a wall or an Obstacle. */
  recoverMs: 1500,
} as const

/**
 * The naming rules of Blades; each wave of a volley uses a different one, numbered from 1. None of them is `dagger`,
 * so a Wildcard for the arena's own dagger never matches a Blade.
 */
export const BLADE_NAME_RULES = ['knife', 'blade', 'shiv'] as const

/** Blades fired per wave: one per fan step, ends included. */
export const BLADES_PER_WAVE = Math.round((2 * BOSS_CONFIG.fanHalfAngleDeg) / BOSS_CONFIG.fanStepDeg) + 1

export const BLADES_PER_BOSS = BLADES_PER_WAVE * BOSS_CONFIG.waves

export function bladeIdsFor(bossId: string): string[] {
  return Array.from({ length: BLADES_PER_BOSS }, (_, index) => `${bossId}blade${index + 1}`)
}
