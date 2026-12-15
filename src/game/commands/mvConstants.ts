/**
 * Constants and configuration for the acc (throw) command.
 * Constant across all rooms in the game world.
 */

/** How fast (px/s²) an `acc` Throw speeds an object up towards its target, whatever its mass. */
export const DEFAULT_MV_ACCELERATION = 10000

/** The top speed (px/s) of every World Object in an `acc` Throw, whatever its mass or physics values. */
export const DEFAULT_MV_SPEED = 1250

export interface MvConfig {
  mv_acceleration: number
  mv_speed: number
  [key: string]: number
}

/** Shared runtime mv configuration, constant across all rooms. */
export const GAME_MV_CONFIG: MvConfig = {
  mv_acceleration: DEFAULT_MV_ACCELERATION,
  mv_speed: DEFAULT_MV_SPEED,
}
