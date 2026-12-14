import type { WorldState } from '../../domain/WorldState.ts'
import { isDormant } from '../../domain/Dormant.ts'
import type { WorldObject } from '../../domain/WorldObject.ts'
import { getMutableWorldObjectState } from '../../domain/WorldObjectState.ts'
import { isDestroyed } from '../../domain/MvLimit.ts'
import { canBeThrown } from '../../domain/Throwable.ts'
import { visibleExitsOf } from '../../domain/RoomTravel.ts'
import { isMouseTarget, MOUSE_TARGET, type MousePoint } from '../CommandContext.ts'
import { displayName, findObjectInRoom, wildcardToRegExp } from './commandHelpers.ts'

/** What the second argument of `acc` names. */
export interface AccTarget {
  readonly x: number
  readonly y: number
  readonly name: string
  /** Set when the target is a World Object. */
  readonly object?: WorldObject
}

export interface AccSources {
  readonly objects: readonly WorldObject[]
  /** The label names an object that `acc` may not throw. */
  readonly unthrowable: boolean
}

/** Resolves a World Object, an Exit, or (only when `mouse` is given) the Mouse Target. */
export function resolveAccTarget(state: WorldState, label: string, mouse?: MousePoint): AccTarget | undefined {
  if (mouse && isMouseTarget(label)) return { x: mouse.x, y: mouse.y, name: MOUSE_TARGET }

  const object = findObjectInRoom(state, label)
  if (object) {
    const { x, y } = getMutableWorldObjectState<{ x: number; y: number }>(object)
    return { x, y, name: displayName(object), object }
  }

  const currentRoom = state.rooms.find((room) => room.id === state.currentRoomId)
  if (!currentRoom) return undefined
  const normalized = label.trim().toLowerCase().replace(/\/$/, '')
  const exit = visibleExitsOf(state, currentRoom).find(
    (candidate) => candidate.label.toLowerCase() === normalized || candidate.targetRoomId.toLowerCase() === normalized,
  )
  return exit ? { x: exit.x, y: exit.y, name: exit.label } : undefined
}

/** Resolves what `acc` throws; a wildcard label matches every throwable object except the target. */
export function resolveAccSources(state: WorldState, label: string, targetId?: string): AccSources {
  if (!label.includes('*')) {
    const object = findObjectInRoom(state, label)
    if (!object) return { objects: [], unthrowable: false }
    return canBeThrown(object) ? { objects: [object], unthrowable: false } : { objects: [], unthrowable: true }
  }

  const currentRoom = state.rooms.find((room) => room.id === state.currentRoomId)
  const matcher = wildcardToRegExp(label)
  const objects = state.worldObjects.filter((obj) =>
    obj.roomId === state.currentRoomId &&
    currentRoom?.objectIds.includes(obj.id) === true &&
    obj.metadata.hidden !== true &&
    !isDormant(obj) &&
    !isDestroyed(obj) &&
    canBeThrown(obj) &&
    obj.id !== targetId &&
    matcher.test(displayName(obj)),
  )
  return { objects, unthrowable: false }
}
