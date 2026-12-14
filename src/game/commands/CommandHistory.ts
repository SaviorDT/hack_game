export type CommandHistory = string[]

/** History for Up/Down recall: back-to-back repeats (e.g. `acc`, `acc`) collapse to one entry. */
export function collapseRepeatedCommands(history: readonly string[]): string[] {
  return history.filter((command, index) => index === 0 || command.trim() !== history[index - 1].trim())
}
