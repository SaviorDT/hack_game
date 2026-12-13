import type { CommandParser } from './CommandParser.ts'
import type { CommandRegistry } from './CommandRegistry.ts'
import type { CommandRequirementChecker } from './CommandRequirementChecker.ts'
import type { CommandResult } from './CommandResult.ts'
import type { WorldState } from '../domain/WorldState.ts'
import { MOUSE_TARGET } from './CommandContext.ts'
import type { CommandContext } from './CommandContext.ts'
import { visibleExitsOf } from '../domain/RoomTravel.ts'
import { getRoomDirectoryEntries } from './RoomDirectory.ts'

export interface CommandSubmissionServiceOptions {
  readonly allowMouseTarget?: boolean
}

export class CommandSubmissionService {
  private readonly parser: CommandParser
  private readonly registry: CommandRegistry
  private readonly requirementChecker: CommandRequirementChecker
  private readonly allowMouseTarget: boolean

  constructor(
    parser: CommandParser,
    registry: CommandRegistry,
    requirementChecker: CommandRequirementChecker,
    options: CommandSubmissionServiceOptions = {},
  ) {
    this.parser = parser
    this.registry = registry
    this.requirementChecker = requirementChecker
    this.allowMouseTarget = options.allowMouseTarget ?? true
  }

  submit(rawText: string, state: WorldState, context: CommandContext = {}): CommandResult {
    const parseResult = this.parser.parse(rawText)
    if (!parseResult.ok) {
      return { status: 'rejected', feedback: { kind: 'popup', text: parseResult.reason } }
    }

    const registeredCommand = this.registry.resolve(parseResult.command.name)
    if (!registeredCommand) {
      return {
        status: 'rejected',
        feedback: { kind: 'popup', text: `Unknown command: ${parseResult.command.name}` },
      }
    }

    const requirementResult = this.requirementChecker.check(
      registeredCommand.requirements,
      parseResult.command,
      state,
    )
    if (!requirementResult.ok) {
      return { status: 'rejected', feedback: { kind: 'popup', text: requirementResult.reason } }
    }

    return registeredCommand.executor.execute(parseResult.command, state, context)
  }

  getCompletionCandidates(rawText: string, cursorIndex: number, state: WorldState): readonly string[] {
    const currentRoom = state.rooms.find((room) => room.id === state.currentRoomId)
    if (!currentRoom) {
      return this.registry.names()
    }

    const directoryEntries = getRoomDirectoryEntries(state, currentRoom, false, true)
    const roomEntries = directoryEntries.map((entry) =>
      visibleExitsOf(state, currentRoom).some((exit) => exit.label === entry) ? `${entry}/` : entry,
    )

    const textBeforeCursor = rawText.slice(0, cursorIndex)
    const commandMatch = textBeforeCursor.match(/^\s*(\S+)/)
    const textAfterCommand = commandMatch
      ? textBeforeCursor.slice(commandMatch[0].length)
      : ''
    const isCompletingArgument = Boolean(commandMatch && /\s/.test(textAfterCommand))

    if (isCompletingArgument) {
      const isThrowCommand = this.allowMouseTarget && commandMatch?.[1] === 'acc'
      return [...new Set(isThrowCommand ? [...roomEntries, MOUSE_TARGET] : roomEntries)]
    }

    return [...new Set([...this.registry.names(), ...roomEntries])]
  }
}
