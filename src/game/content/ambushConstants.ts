/** Human-adjustable timing and spacing of Ambushers (`RoomObjectConfig.ambush`). */

/** Game time between one Ambusher appearing and the next (ms); the first appears as the Throw starts. Tune this. */
export const AMBUSH_SPAWN_GAP_MS = 500

/** Least gap between a newly appeared Ambusher and the player (px). Keep it above a guard's Reach (10), or it strikes at once. */
export const AMBUSH_PLAYER_CLEARANCE = 50
