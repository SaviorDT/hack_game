import { isDestroyed } from '../domain/MvLimit.ts'
import { currentRoomOf, isExitOpen } from '../domain/RoomTravel.ts'
import type { WorldState } from '../domain/WorldState.ts'

export const RESET_PROMPT = '<R> Reset'

/** Rooms whose only Weapon is needed to open the Exit, so losing it leaves nothing to do but a Room Reset. */
const RESET_PROMPT_ROOM_IDS: readonly string[] = ['lame_pierce', 'pierce']

/** Whether the current Room can no longer be finished: its dagger broke while an Exit is still locked. */
export function needsResetPrompt(state: WorldState): boolean {
  const room = currentRoomOf(state)
  if (!room || state.outcome !== 'playing' || !RESET_PROMPT_ROOM_IDS.includes(room.id)) return false
  const weapons = state.worldObjects.filter(
    (object) => object.roomId === room.id && object.metadata.role === 'weapon',
  )
  return weapons.length > 0 && weapons.every(isDestroyed) && !room.exits.some((exit) => isExitOpen(state, room, exit))
}
