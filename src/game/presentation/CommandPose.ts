import type { AccPreview } from '../commands/accPreview.ts'

/** Hood down, eyes in shadow: the hacker has just opened the prompt. */
export const PLAYER_COMMAND_POSE_START_TEXTURE_KEY = 'player-command-pose-start'
/** A green spark glints in the hood once the first argument names a source. */
export const PLAYER_COMMAND_POSE_TEXTURE_KEY = 'player-command-pose'
/** The raised finger sparks too once the second argument names a target. */
export const PLAYER_COMMAND_POSE_CHARGED_TEXTURE_KEY = 'player-command-pose-charged'

/**
 * Picks the command pose for a drafted `acc A B` from its preview, so the pose
 * changes on the same frame the Throw Glitch marks `A`'s sources and `B`'s target.
 */
export function commandPoseTextureKey(preview: AccPreview): string {
  if (preview.target) return PLAYER_COMMAND_POSE_CHARGED_TEXTURE_KEY
  if (preview.sourceIds.length > 0) return PLAYER_COMMAND_POSE_TEXTURE_KEY
  return PLAYER_COMMAND_POSE_START_TEXTURE_KEY
}
