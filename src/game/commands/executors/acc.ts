import type { ParsedCommand } from '../ParsedCommand.ts'
import type { CommandResult } from '../CommandResult.ts'
import type { WorldState } from '../../domain/WorldState.ts'
import type { CommandExecutor } from './base.ts'
import type { CommandContext } from '../CommandContext.ts'
import { isMouseTarget } from '../CommandContext.ts'
import { getMutableWorldObjectState, type MutableWorldObjectState } from '../../domain/WorldObjectState.ts'
import { destroyWorldObject, shouldDestroyWeaponOnArrival, spendMvLimit } from '../../domain/MvLimit.ts'
import { WORLD_OBJECT_IDS } from '../../content/roomConstants.ts'
import { displayName } from './commandHelpers.ts'
import { resolveAccSources, resolveAccTarget } from './accTargets.ts'

export interface AccCommandExecutorOptions {
  readonly allowMouseTarget?: boolean
}

export class AccCommandExecutor implements CommandExecutor {
  private readonly allowMouseTarget: boolean

  constructor(options: AccCommandExecutorOptions = {}) {
    this.allowMouseTarget = options.allowMouseTarget ?? true
  }

  execute(command: ParsedCommand, state: WorldState, context: CommandContext = {}): CommandResult {
    if (state.outcome !== 'playing') {
      return { status: 'rejected', feedback: { kind: 'popup', text: 'This game has ended.' } }
    }
    if (command.arguments.length !== 2 || command.options.length > 0) {
      const usage = this.allowMouseTarget
        ? 'Usage: acc <label1> <label2|$mouse>'
        : 'Usage: acc <label1> <label2>'
      return { status: 'rejected', feedback: { kind: 'popup', text: usage } }
    }

    const currentRoom = state.rooms.find((room) => room.id === state.currentRoomId)
    if (!currentRoom) {
      return { status: 'rejected', feedback: { kind: 'popup', text: 'No room is currently active.' } }
    }

    const label1 = command.arguments[0]
    const label2 = command.arguments[1]
    const toMouse = this.allowMouseTarget && isMouseTarget(label2)
    if (toMouse && !context.mouse) {
      return { status: 'rejected', feedback: { kind: 'popup', text: 'Move the mouse over the game first.' } }
    }

    const target = resolveAccTarget(state, label2, this.allowMouseTarget ? context.mouse : undefined)
    if (!target) {
      return { status: 'rejected', feedback: { kind: 'popup', text: `Cannot find "${label2}".` } }
    }
    const targetObject = target.object

    const { objects: sources, unthrowable } = resolveAccSources(state, label1, targetObject?.id)
    if (unthrowable) {
      return { status: 'rejected', feedback: { kind: 'popup', text: `"${label1}" cannot be thrown.` } }
    }
    if (sources.length === 0) {
      return { status: 'rejected', feedback: { kind: 'popup', text: `Cannot find "${label1}".` } }
    }

    if (targetObject && sources.some((source) => source.id === targetObject.id)) {
      return {
        status: 'rejected',
        feedback: { kind: 'popup', text: `"${label1}" and "${label2}" are the same object.` },
      }
    }

    const { x: targetX, y: targetY, name: targetName } = target
    const targetObjectId = targetObject?.id

    const thrownNames: string[] = []
    const usedUpNames: string[] = []
    for (const sourceObject of sources) {
      if (!spendMvLimit(state, sourceObject)) {
        usedUpNames.push(displayName(sourceObject))
        continue
      }
      thrownNames.push(displayName(sourceObject))
      const sourceState = getMutableWorldObjectState<MutableWorldObjectState>(sourceObject)
      sourceState.discovered = true
      const currentX = (sourceState.x as number) ?? 0
      const currentY = (sourceState.y as number) ?? 0
      const distance = Math.hypot(targetX - currentX, targetY - currentY)

      if (distance === 0) {
        sourceState.x = targetX
        sourceState.y = targetY
        sourceState.vx = 0
        sourceState.vy = 0
        sourceState.thrown = null
        if (shouldDestroyWeaponOnArrival(sourceObject, targetObject)) {
          destroyWorldObject(state, sourceObject)
        }
      } else {
        sourceState.vx = (sourceState.vx as number | undefined) ?? 0
        sourceState.vy = (sourceState.vy as number | undefined) ?? 0
        sourceState.thrown = { targetX, targetY, targetObjectId: targetObjectId ?? null }
        if (sourceObject.metadata.role === 'weapon' || 'immuneId' in sourceState) {
          // A Weapon or Blade the player throws spares the player.
          sourceState.immuneId = WORLD_OBJECT_IDS.player
        }
      }
    }

    const feedback: { kind: 'popup'; text: string }[] = []
    if (thrownNames.length > 0) {
      feedback.push({ kind: 'popup', text: `Threw ${thrownNames.join(', ')} to ${targetName}.` })
    }
    if (usedUpNames.length > 0) {
      feedback.push({
        kind: 'popup',
        text: `${usedUpNames.join(', ')} ${usedUpNames.length === 1 ? 'is' : 'are'} used up.`,
      })
    }
    return { status: 'success', feedback }
  }
}
