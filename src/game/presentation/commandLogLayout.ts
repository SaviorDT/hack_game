import type { CommandLogEntry } from '../commands/CommandLog.ts'

export interface CommandLogRow {
  readonly text: string
  readonly isError: boolean
}

const COMMAND_PREFIX = '$ '
const ERROR_INDENT = '  '

function wrap(text: string, prefix: string, continuation: string, cols: number): string[] {
  const rows: string[] = []
  let rest = text
  let lead = prefix
  const width = Math.max(1, cols - lead.length)
  do {
    rows.push(lead + rest.slice(0, width))
    rest = rest.slice(width)
    lead = continuation
  } while (rest.length > 0)
  return rows
}

/**
 * Lays entries out as fixed-width rows, oldest first, keeping only the newest `maxRows`
 * so that older rows fall off the top.
 */
export function layoutCommandLog(
  entries: readonly CommandLogEntry[],
  cols: number,
  maxRows: number,
): CommandLogRow[] {
  const rows: CommandLogRow[] = []
  for (const entry of entries) {
    for (const text of wrap(entry.command, COMMAND_PREFIX, ERROR_INDENT, cols)) {
      rows.push({ text, isError: false })
    }
    if (entry.error === undefined) continue
    for (const line of entry.error.split(/\r?\n/)) {
      for (const text of wrap(line, ERROR_INDENT, ERROR_INDENT, cols)) {
        rows.push({ text, isError: true })
      }
    }
  }
  return maxRows > 0 ? rows.slice(-maxRows) : []
}
