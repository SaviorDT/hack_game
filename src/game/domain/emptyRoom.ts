import type { WorldState } from './WorldState.ts'

/** Whether the current room holds nothing but the Player Character and Weapons. */
export function isCurrentRoomEmpty(world: WorldState): boolean {
  return world.worldObjects
    .filter((object) => object.roomId === world.currentRoomId)
    .every((object) => object.metadata.role === 'player' || object.metadata.role === 'weapon')
}
