import { describe, expect, it } from 'vitest'
import {
  COMMAND_TYPING_MODE_KEY,
  COMMAND_TYPING_MODES,
  enterOpensCommandInput,
  shiftOpensCommandInput,
  shiftReleaseClosesCommandInput,
  DEFAULT_COMMAND_TYPING_MODE,
  DEFAULT_SOUND_ENABLED,
  SOUND_ENABLED_KEY,
  loadCommandTypingMode,
  saveCommandTypingMode,
  loadSoundEnabled,
  saveSoundEnabled,
} from './gameSettings.ts'

describe('gameSettings', () => {
  function createMockStorage(): Storage {
    const map = new Map<string, string>()
    return {
      getItem: (key: string) => map.get(key) ?? null,
      setItem: (key: string, value: string) => {
        map.set(key, value)
      },
      removeItem: (key: string) => {
        map.delete(key)
      },
      clear: () => {
        map.clear()
      },
      key: (index: number) => Array.from(map.keys())[index] ?? null,
      get length() {
        return map.size
      },
    }
  }

  it('returns default mode when storage is empty', () => {
    const storage = createMockStorage()
    expect(loadCommandTypingMode(storage)).toBe(DEFAULT_COMMAND_TYPING_MODE)
    expect(DEFAULT_COMMAND_TYPING_MODE).toBe('enter-sticky')
  })

  it('loads valid stored modes', () => {
    const storage = createMockStorage()
    storage.setItem(COMMAND_TYPING_MODE_KEY, 'enter-sticky')
    expect(loadCommandTypingMode(storage)).toBe('enter-sticky')

    storage.setItem(COMMAND_TYPING_MODE_KEY, 'hold-shift')
    expect(loadCommandTypingMode(storage)).toBe('hold-shift')
  })

  it('falls back to default for invalid stored values', () => {
    const storage = createMockStorage()
    storage.setItem(COMMAND_TYPING_MODE_KEY, 'invalid-mode')
    expect(loadCommandTypingMode(storage)).toBe(DEFAULT_COMMAND_TYPING_MODE)
  })

  it('saves typing mode to storage', () => {
    const storage = createMockStorage()
    saveCommandTypingMode('enter-sticky', storage)
    expect(storage.getItem(COMMAND_TYPING_MODE_KEY)).toBe('enter-sticky')

    saveCommandTypingMode('hold-shift', storage)
    expect(storage.getItem(COMMAND_TYPING_MODE_KEY)).toBe('hold-shift')
  })

  it('defaults sound to enabled and persists sound toggle', () => {
    const storage = createMockStorage()
    expect(loadSoundEnabled(storage)).toBe(DEFAULT_SOUND_ENABLED)
    expect(DEFAULT_SOUND_ENABLED).toBe(true)

    saveSoundEnabled(false, storage)
    expect(storage.getItem(SOUND_ENABLED_KEY)).toBe('false')
    expect(loadSoundEnabled(storage)).toBe(false)

    saveSoundEnabled(true, storage)
    expect(storage.getItem(SOUND_ENABLED_KEY)).toBe('true')
    expect(loadSoundEnabled(storage)).toBe(true)
  })

  it('handles missing or throwing storage gracefully', () => {
    const throwingStorage: Storage = {
      getItem: () => {
        throw new Error('Denied')
      },
      setItem: () => {
        throw new Error('Denied')
      },
      removeItem: () => {},
      clear: () => {},
      key: () => null,
      length: 0,
    }

    expect(loadCommandTypingMode(throwingStorage)).toBe(DEFAULT_COMMAND_TYPING_MODE)
    expect(() => saveCommandTypingMode('enter-sticky', throwingStorage)).not.toThrow()
  })

  it('round-trips hybrid and lists modes in selector order', () => {
    const storage = createMockStorage()
    saveCommandTypingMode('hybrid', storage)
    expect(loadCommandTypingMode(storage)).toBe('hybrid')
    expect(COMMAND_TYPING_MODES).toEqual(['hold-shift', 'hybrid', 'enter-sticky'])
  })

  it('maps each mode to the keys that open the Command Input', () => {
    expect(COMMAND_TYPING_MODES.map((m) => [shiftOpensCommandInput(m), enterOpensCommandInput(m)])).toEqual([
      [true, false],
      [true, true],
      [true, true],
    ])
  })

  it('closes a Shift-opened Command Input on Shift release except in Sticky mode', () => {
    expect(COMMAND_TYPING_MODES.map(shiftReleaseClosesCommandInput)).toEqual([true, true, false])
  })
})
