export type CommandTypingMode = 'hold-shift' | 'hybrid' | 'enter-sticky'

/** Display / cycling order of the Command Typing Mode choices. */
export const COMMAND_TYPING_MODES: readonly CommandTypingMode[] = ['hold-shift', 'hybrid', 'enter-sticky']

/** Whether holding Shift opens the Command Input (and releasing it closes it). */
export function shiftOpensCommandInput(mode: CommandTypingMode): boolean {
  return mode !== 'enter-sticky'
}

/** Whether pressing Enter or Tab opens the Command Input from Movement Mode. */
export function enterOpensCommandInput(mode: CommandTypingMode): boolean {
  return mode !== 'hold-shift'
}

export const COMMAND_TYPING_MODE_KEY = 'hack-game.command-typing-mode'
export const DEFAULT_COMMAND_TYPING_MODE: CommandTypingMode = 'hybrid'

export const SOUND_ENABLED_KEY = 'hack-game.sound-enabled'
export const DEFAULT_SOUND_ENABLED = true
export const SOUND_OPTIONS: readonly boolean[] = [false, true]

function resolveStorage(storage?: Storage): Storage | undefined {
  return storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined)
}

export function loadCommandTypingMode(storage?: Storage): CommandTypingMode {
  try {
    const val = resolveStorage(storage)?.getItem(COMMAND_TYPING_MODE_KEY)
    if (val === 'enter-sticky' || val === 'hold-shift' || val === 'hybrid') {
      return val
    }
  } catch {}
  return DEFAULT_COMMAND_TYPING_MODE
}

export function saveCommandTypingMode(mode: CommandTypingMode, storage?: Storage): void {
  try {
    resolveStorage(storage)?.setItem(COMMAND_TYPING_MODE_KEY, mode)
  } catch {}
}

export function loadSoundEnabled(storage?: Storage): boolean {
  try {
    const val = resolveStorage(storage)?.getItem(SOUND_ENABLED_KEY)
    if (val === 'true') return true
    if (val === 'false') return false
  } catch {}
  return DEFAULT_SOUND_ENABLED
}

export function saveSoundEnabled(enabled: boolean, storage?: Storage): void {
  try {
    resolveStorage(storage)?.setItem(SOUND_ENABLED_KEY, String(enabled))
  } catch {}
}
