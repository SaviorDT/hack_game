import { ENEMY_PRE_ATTACK_CONFIG } from './enemyAttackConstants.ts'

/**
 * Tuning for Rats: Hostiles that scurry about at random and only go for the player up close. They scurry at their
 * own `speed` (the rat prefab's).
 */
export const RAT_CONFIG = {
  /** Top speed while chasing the player inside `attackRadius` (px/s). */
  chaseSpeed: 300,
  /** The rat faces, chases and strikes only a player within this distance (centre to centre, px). */
  attackRadius: 150,
  /** How long a rat keeps one heading before it picks another, in game time (ms). */
  wanderMinMs: 500,
  wanderMaxMs: 1400,
  /**
   * A scurrying rat turns back this far (px) from the room's edge, so it never runs into a wall: a Throw that starts
   * against a wall it is running into ends at once, and the rat could not be herded.
   */
  edgeMarginPx: 40,
  /** After picking a heading, how long it has to get up to speed before running slow counts as blocked (ms). */
  stuckGraceMs: 200,
  /**
   * How long a rat stands dazed after it lands from a Throw, in game time (ms). The rats of one `acc rat* …` land
   * up to about a second apart; this leaves the player time to throw the dagger at the pile before the first wakes.
   */
  dazedMs: 2000,
  /**
   * How hard a dazed rat skids to a stop (px/s²), whatever its speed: a Throw that ends at a Collision leaves the
   * rat its speed, and without this it would slide far past the pile.
   */
  skidDeceleration: 5000,
  /** Melee wind-up before the bite: the guard's, so it strikes as soon as the player is in reach. */
  preAttackMs: ENEMY_PRE_ATTACK_CONFIG.guardMeleeMs,
  /** Health a rat's bite takes; six of them make a crowd, so each bites less than a guard strikes. */
  strikeDamage: 15,
} as const
