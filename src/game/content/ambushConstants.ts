/** Human-adjustable timing and spacing of Ambushers (`RoomObjectConfig.ambush`). */

/** Game time between one Ambusher appearing and the next (ms); the first appears as the ambush starts. Tune this. */
export const AMBUSH_SPAWN_GAP_MS = 500

/** Least gap between a newly appeared Ambusher and the player (px). Keep it above a guard's Reach (10), or it strikes at once. */
export const AMBUSH_PLAYER_CLEARANCE = 50

/** Gap between the player and an Ambusher that appears behind them (px). */
export const AMBUSH_BEHIND_GAP = 10

/** pierce: game time between the player catching the dagger and the dummy appearing behind them (ms). Tune this. */
export const PIERCE_DUMMY_DELAY_MS = 300

/** pierce: game time between that dummy appearing and the three guards appearing (ms). Tune this. */
export const PIERCE_GUARD_DELAY_MS = 1500

/**
 * Rooms that set their own time for each turn (`order`) instead of `order × AMBUSH_SPAWN_GAP_MS`, by room id: the ms
 * from the moment the ambush starts.
 */
export const AMBUSH_DELAYS_MS_BY_ROOM: Readonly<Record<string, readonly number[]>> = {
    pierce: [PIERCE_DUMMY_DELAY_MS, PIERCE_DUMMY_DELAY_MS + PIERCE_GUARD_DELAY_MS],
}
