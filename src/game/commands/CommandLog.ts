import type { CommandResult } from './CommandResult.ts'

/** One submitted command; `error` is set only when the command was rejected. */
export interface CommandLogEntry {
  readonly command: string
  readonly error?: string
}

/** In-memory record of submitted commands for display. Not saved and separate from CommandHistory. */
export class CommandLog {
  private items: CommandLogEntry[] = []

  get entries(): readonly CommandLogEntry[] {
    return this.items
  }

  record(command: string, result: CommandResult): void {
    this.items.push(
      result.status === 'rejected' ? { command, error: result.feedback.text } : { command },
    )
  }

  clear(): void {
    this.items = []
  }
}
