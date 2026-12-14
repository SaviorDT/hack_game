import type { MvConfig } from './mvConstants.ts'

/**
 * Serializes the throw configuration into valid TypeScript source code
 * suitable for writing directly to src/game/commands/mvConstants.ts.
 */
export function generateMvConstantsSource(config: MvConfig): string {
  return `/**
 * Constants and configuration for the acc (throw) command.
 * Constant across all rooms in the game world.
 */

/** How fast (px/s²) an \`acc\` Throw speeds an object up towards its target, whatever its mass. */
export const DEFAULT_MV_ACCELERATION = ${config.mv_acceleration}

/** The top speed (px/s) of every World Object in an \`acc\` Throw, whatever its mass or physics values. */
export const DEFAULT_MV_SPEED = ${config.mv_speed}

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
`
}
