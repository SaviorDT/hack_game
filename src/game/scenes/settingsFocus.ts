import {
  COMMAND_TYPING_MODES,
  SOUND_OPTIONS,
  type CommandTypingMode,
} from '../application/gameSettings.ts'

/** Focus positions on the Settings screen: typing modes, sound options, then RETURN. */
export const SETTING_SOUND_START_FOCUS = COMMAND_TYPING_MODES.length
export const SETTING_RETURN_FOCUS = COMMAND_TYPING_MODES.length + SOUND_OPTIONS.length
export type SettingFocus = number

export type SettingChoice =
  | { readonly kind: 'typing'; readonly value: CommandTypingMode }
  | { readonly kind: 'sound'; readonly value: boolean }
  | { readonly kind: 'return' }

export function focusForMode(mode: CommandTypingMode): SettingFocus {
  return COMMAND_TYPING_MODES.indexOf(mode)
}

export function focusForSound(soundEnabled: boolean): SettingFocus {
  return SETTING_SOUND_START_FOCUS + SOUND_OPTIONS.indexOf(soundEnabled)
}

export function settingFocusRow(focus: SettingFocus): 0 | 1 | 2 {
  if (focus < SETTING_SOUND_START_FOCUS) return 0
  if (focus < SETTING_RETURN_FOCUS) return 1
  return 2
}

/** Returns the new focus for a navigation key, or `undefined` if the key does not navigate. */
export function nextSettingFocus(
  focus: SettingFocus,
  mode: CommandTypingMode,
  key: string,
  soundEnabled = false,
): SettingFocus | undefined {
  const row = settingFocusRow(focus)
  if (key === 'ARROWLEFT' || key === 'A') {
    if (row === 0) return Math.max(0, focus - 1)
    if (row === 1) return Math.max(SETTING_SOUND_START_FOCUS, focus - 1)
    return focus
  }
  if (key === 'ARROWRIGHT' || key === 'D') {
    if (row === 0) return Math.min(SETTING_SOUND_START_FOCUS - 1, focus + 1)
    if (row === 1) return Math.min(SETTING_RETURN_FOCUS - 1, focus + 1)
    return focus
  }
  if (key === 'ARROWUP' || key === 'W') {
    if (row === 0) return SETTING_RETURN_FOCUS
    if (row === 1) return focusForMode(mode)
    return focusForSound(soundEnabled)
  }
  if (key === 'ARROWDOWN' || key === 'S') {
    if (row === 0) return focusForSound(soundEnabled)
    if (row === 1) return SETTING_RETURN_FOCUS
    return focusForMode(mode)
  }
  return undefined
}

/** Applies Enter on the Settings screen: typing mode, sound toggle, or `'return'` to leave. */
export function settingChoiceAt(focus: SettingFocus): SettingChoice {
  if (focus < SETTING_SOUND_START_FOCUS) {
    return { kind: 'typing', value: COMMAND_TYPING_MODES[focus] }
  }
  if (focus < SETTING_RETURN_FOCUS) {
    return { kind: 'sound', value: SOUND_OPTIONS[focus - SETTING_SOUND_START_FOCUS] }
  }
  return { kind: 'return' }
}
