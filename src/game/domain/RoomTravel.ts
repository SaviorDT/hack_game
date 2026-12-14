import { ShapeCollisionWorld, boxFromState, type Box } from './CollisionWorld.ts'
import type { ExitRequirement, Room, RoomExit } from './Room.ts'
import { colliderTagsOf } from './ColliderTag.ts'
import { isPlatePressed } from './PressurePlate.ts'
import type { WorldObject } from './WorldObject.ts'
import type { WorldState } from './WorldState.ts'

/** The area in front of an Exit that the Player Character walks into to go through it. */
export const EXIT_ZONE_SIZE = { width: 60, height: 160 } as const

const collision = new ShapeCollisionWorld()

function stateOf<T>(worldObject: WorldObject): T {
  return worldObject.state as unknown as T
}

interface TravellerState {
  x: number
  y: number
  width: number
  height: number
  vx?: number
  vy?: number
  forceX?: number
  forceY?: number
  thrown?: unknown
  weaponId?: string | null
  health?: number
  maxHealth?: number
  alive?: boolean
  [key: string]: unknown
}

export function exitZoneOf(exit: RoomExit): Box {
  return { x: exit.x, y: exit.y, ...EXIT_ZONE_SIZE }
}

/** The wall of its room an Exit is on: the room edge nearest to it. */
export type ExitSide = 'left' | 'right' | 'top' | 'bottom'

const OPPOSITE_SIDE: Readonly<Record<ExitSide, ExitSide>> = { left: 'right', right: 'left', top: 'bottom', bottom: 'top' }

/** How far inside the wall the Player Character comes in, past its own half-size. */
export const EDGE_ENTRY_INSET = 4

/** Which wall the Exit is on, from the edge of the room's bounds it is closest to (`right` for a room without bounds). */
export function exitSideOf(room: Room, exit: RoomExit): ExitSide {
  const bounds = room.bounds
  if (!bounds) {
    return 'right'
  }
  const distances: readonly [ExitSide, number][] = [
    ['right', Math.abs(bounds.right - exit.x)],
    ['left', Math.abs(exit.x - bounds.left)],
    ['bottom', Math.abs(bounds.bottom - exit.y)],
    ['top', Math.abs(exit.y - bounds.top)],
  ]
  return distances.reduce((nearest, candidate) => (candidate[1] < nearest[1] ? candidate : nearest))[0]
}

export function oppositeSide(side: ExitSide): ExitSide {
  return OPPOSITE_SIDE[side]
}

function clampInto(value: number, low: number, high: number): number {
  return Math.min(high, Math.max(low, value))
}

/**
 * Where the Player Character comes into `to` after leaving through an Exit on `side`: just inside the opposite wall,
 * at the same place along it (clamped into the room), like crossing from one screen to the next. Undefined when `to`
 * has no bounds or that spot is inside one of its walls; the caller then falls back to the room's entry point.
 */
export function edgeEntryOf(to: Room, side: ExitSide, traveller: Box): { x: number; y: number } | undefined {
  const bounds = to.bounds
  if (!bounds) {
    return undefined
  }
  const halfWidth = traveller.width / 2
  const halfHeight = traveller.height / 2
  const alongX = clampInto(traveller.x, bounds.left + halfWidth, bounds.right - halfWidth)
  const alongY = clampInto(traveller.y, bounds.top + halfHeight, bounds.bottom - halfHeight)
  const entry = {
    right: { x: bounds.left + halfWidth + EDGE_ENTRY_INSET, y: alongY },
    left: { x: bounds.right - halfWidth - EDGE_ENTRY_INSET, y: alongY },
    bottom: { x: alongX, y: bounds.top + halfHeight + EDGE_ENTRY_INSET },
    top: { x: alongX, y: bounds.bottom - halfHeight - EDGE_ENTRY_INSET },
  }[side]
  const box = { x: entry.x, y: entry.y, width: traveller.width, height: traveller.height }
  const blocked = (to.walls ?? []).some((wall) => collision.overlaps(box, wall))
  return blocked ? undefined : entry
}

export function currentRoomOf(state: WorldState): Room | undefined {
  return state.rooms.find((room) => room.id === state.currentRoomId)
}

function objectsIn(state: WorldState, room: Room): WorldObject[] {
  return state.worldObjects.filter((worldObject) => worldObject.roomId === room.id && room.objectIds.includes(worldObject.id))
}

function isRequirementMet(state: WorldState, room: Room, requirement: ExitRequirement): boolean {
  const inRoom = objectsIn(state, room)
  switch (requirement.kind) {
    case 'defeat':
      return requirement.objectIds.every((id) => {
        const target = inRoom.find((worldObject) => worldObject.id === id)
        return !target || (target.state as { alive?: unknown }).alive === false
      })
    case 'discover-all':
      return inRoom.every(
        (worldObject) =>
          worldObject.metadata.discoverable !== true || (worldObject.state as { discovered?: unknown }).discovered === true,
      )
    case 'pressed':
      return requirement.plateIds.every((id) => {
        const plate = inRoom.find((worldObject) => worldObject.id === id)
        return plate !== undefined && isPlatePressed(state, plate)
      })
  }
}

/** Whether the Exit's requirements (if any) are all met in its room right now. */
export function isExitOpen(state: WorldState, room: Room, exit: RoomExit): boolean {
  const requirements = exit.requires === undefined ? [] : Array.isArray(exit.requires) ? exit.requires : [exit.requires]
  return (requirements as readonly ExitRequirement[]).every((requirement) => isRequirementMet(state, room, requirement))
}

/** Whether the Exit is shown and can be named: a Hidden Exit only once it is open. */
export function isExitVisible(state: WorldState, room: Room, exit: RoomExit): boolean {
  return !exit.hiddenUntilOpen || isExitOpen(state, room, exit)
}

/** The Exits of a room that the player can currently see. */
export function visibleExitsOf(state: WorldState, room: Room): readonly RoomExit[] {
  return room.exits.filter((exit) => isExitVisible(state, room, exit))
}

/** Whether an Obstacle (a crate, a boulder) stands in the Exit's doorway, so nobody can get through it. */
export function isExitBlocked(state: WorldState, room: Room, exit: RoomExit): boolean {
  const zone = exitZoneOf(exit)
  return objectsIn(state, room).some((worldObject) => {
    const objectState = worldObject.state as { x?: unknown; y?: unknown; width?: unknown; height?: unknown; alive?: unknown }
    return (
      colliderTagsOf(worldObject).some((tag) => tag.class === 'obstacle') &&
      objectState.alive !== false &&
      typeof objectState.x === 'number' &&
      collision.overlaps(boxFromState(objectState as { x: number; y: number; width: number; height: number }), zone)
    )
  })
}

/** Why the Exit is locked, or `null` if it is open. */
export function exitLockReason(state: WorldState, room: Room, exit: RoomExit): string | null {
  if (isExitOpen(state, room, exit)) {
    return null
  }
  return `The way to ${exit.label} is locked. ${room.goal ?? 'Finish this room first.'}`
}

function playerOf(state: WorldState, playerId: string): WorldObject | undefined {
  return state.worldObjects.find((worldObject) => worldObject.id === playerId)
}

/** Whether the Player Character stands within `reach` of the Exit's zone. */
export function isPlayerAtExit(state: WorldState, exit: RoomExit, reach: number, playerId = 'player'): boolean {
  const player = playerOf(state, playerId)
  if (!player || player.roomId !== state.currentRoomId) {
    return false
  }
  return collision.gap(boxFromState(stateOf<TravellerState>(player)), exitZoneOf(exit)) <= reach
}

export type TravelResult =
  | { readonly status: 'entered'; readonly roomId: string; readonly side: ExitSide }
  | { readonly status: 'ended' }
  | { readonly status: 'locked'; readonly reason: string }
  | { readonly status: 'missing' }

/** A held Weapon stays behind in the room being left: like files, objects belong to their room. */
function dropHeldWeapon(state: WorldState, player: WorldObject, playerState: TravellerState): void {
  if (!playerState.weaponId) {
    return
  }
  for (const worldObject of state.worldObjects) {
    const weapon = stateOf<Record<string, unknown>>(worldObject)
    if (weapon.equippedBy === player.id) {
      weapon.equippedBy = null
      weapon.x = playerState.x
      weapon.y = playerState.y
      weapon.vx = 0
      weapon.vy = 0
      weapon.thrown = null
      weapon.attackDurationMs = 0
      weapon.attackElapsedMs = 0
      weapon.attackOffsetX = 0
    }
  }
  playerState.weaponId = null
}

/**
 * Takes the Player Character through an Exit of the current room, or to the end of the run for an Exit that
 * `endsGame`. A locked Exit changes nothing. The player comes in just inside the opposite wall of the target room, at
 * the same height (for a side wall), and keeps their momentum, so walking on carries them into the room; where that
 * spot is blocked they come in at the room's entry point instead.
 */
export function travelThroughExit(state: WorldState, exit: RoomExit, playerId = 'player'): TravelResult {
  const from = currentRoomOf(state)
  if (!from) {
    return { status: 'missing' }
  }
  const lockReason = exitLockReason(state, from, exit)
  if (lockReason) {
    return { status: 'locked', reason: lockReason }
  }
  if (exit.endsGame) {
    state.currentRoomId = exit.targetRoomId
    state.outcome = 'congratulations'
    return { status: 'ended' }
  }

  const to = state.rooms.find((room) => room.id === exit.targetRoomId)
  const player = playerOf(state, playerId)
  if (!to || !player) {
    return { status: 'missing' }
  }

  const playerState = stateOf<TravellerState>(player)
  dropHeldWeapon(state, player, playerState)

  state.rooms = state.rooms.map((room) => {
    if (room.id === from.id) {
      return { ...room, objectIds: room.objectIds.filter((id) => id !== player.id) }
    }
    if (room.id === to.id) {
      return { ...room, objectIds: room.objectIds.includes(player.id) ? room.objectIds : [...room.objectIds, player.id] }
    }
    return room
  })
  player.roomId = to.id

  const side = exitSideOf(from, exit)
  const bounds = to.bounds
  const fallback = to.entry ?? (bounds ? { x: bounds.left + 150, y: (bounds.top + bounds.bottom) / 2 } : { x: playerState.x, y: playerState.y })
  const entry = edgeEntryOf(to, side, boxFromState(playerState)) ?? fallback
  playerState.x = entry.x
  playerState.y = entry.y
  playerState.forceX = 0
  playerState.forceY = 0
  playerState.knockbackMs = 0
  // A walker keeps their momentum, but a Throw ends at the Exit: at Throw speed the player would slide deep into the next room.
  if (playerState.thrown) {
    playerState.vx = 0
    playerState.vy = 0
  }
  playerState.thrown = null
  if (to.restoresHealth && typeof playerState.maxHealth === 'number') {
    playerState.health = playerState.maxHealth
    playerState.alive = true
  }

  state.currentRoomId = to.id
  return { status: 'entered', roomId: to.id, side }
}
