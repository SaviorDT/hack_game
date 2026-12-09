/** How far the world view (room, walls, objects) sits below the top of the screen. */
export const WORLD_VIEW_OFFSET_Y = 50

/** Converts a Room y coordinate to the screen y it is drawn at. */
export function roomToScreenY(roomY: number): number {
  return roomY + WORLD_VIEW_OFFSET_Y
}

/** Converts a screen y coordinate (e.g. the cursor) to a Room y coordinate. */
export function screenToRoomY(screenY: number): number {
  return screenY - WORLD_VIEW_OFFSET_Y
}
