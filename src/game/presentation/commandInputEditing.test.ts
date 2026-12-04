import { describe, expect, it } from 'vitest'
import {
  completeCommandAtCursor,
  deleteWordAfterCursor,
  deleteWordBeforeCursor,
  getWordEndStops,
  moveCursorByWordEnd,
  planCompletionAnimation,
  type CommandCompletionProvider,
} from './commandInputEditing.ts'

function createRoomCompletionProvider(roomEntries: readonly string[]): CommandCompletionProvider {
  return (rawText, cursorIndex) => {
    const before = rawText.slice(0, cursorIndex)
    const commandMatch = before.match(/^\s*(\S+)/)
    const afterCommand = commandMatch ? before.slice(commandMatch[0].length) : ''
    if (commandMatch && /\s/.test(afterCommand)) {
      return commandMatch[1] === 'acc' ? [...roomEntries, '$mouse'] : roomEntries
    }
    return ['acc', ...roomEntries]
  }
}

describe('commandInputEditing', () => {
  describe('completeCommandAtCursor', () => {
    const roomEntries = ['hacker', 'boulder', 'dagger', 'guard_a', 'guard_b', 'guard_c', 'end/']
    const provider = createRoomCompletionProvider(roomEntries)

    it('auto-completes a unique match without adding a trailing space', () => {
      expect(completeCommandAtCursor('acc d', 5, provider, 'auto')).toEqual({
        value: 'acc dagger',
        cursorIndex: 10,
      })
      expect(completeCommandAtCursor('acc $', 5, provider, 'auto')).toEqual({
        value: 'acc $mouse',
        cursorIndex: 10,
      })
    })

    it('auto-completes common prefix when multiple candidates match', () => {
      expect(completeCommandAtCursor('acc g', 5, provider, 'auto')).toEqual({
        value: 'acc guard_',
        cursorIndex: 10,
      })
      expect(completeCommandAtCursor('acc guard_b', 11, provider, 'auto')).toBeNull()
    })

    it('splits and inserts a space when typing a new token right after an exact candidate', () => {
      expect(completeCommandAtCursor('acc hackerd', 11, provider, 'auto')).toEqual({
        value: 'acc hacker dagger',
        cursorIndex: 17,
      })
      expect(completeCommandAtCursor('acc daggerg', 11, provider, 'auto')).toEqual({
        value: 'acc dagger guard_',
        cursorIndex: 17,
      })
      expect(completeCommandAtCursor('acc hacker$', 11, provider, 'auto')).toEqual({
        value: 'acc hacker $mouse',
        cursorIndex: 17,
      })
      expect(completeCommandAtCursor('accd', 4, provider, 'auto')).toEqual({
        value: 'acc dagger',
        cursorIndex: 10,
      })
      expect(completeCommandAtCursor('acc$', 4, provider, 'auto')).toEqual({
        value: 'acc $mouse',
        cursorIndex: 10,
      })
    })

    it('handles rooms where a short candidate is a prefix of longer candidates', () => {
      const storageProvider = createRoomCompletionProvider(['crate', 'crate2', 'plate', 'hacker'])
      expect(completeCommandAtCursor('acc c', 5, storageProvider, 'auto')).toEqual({
        value: 'acc crate',
        cursorIndex: 9,
      })
      expect(completeCommandAtCursor('acc crate2', 10, storageProvider, 'auto')).toBeNull()
      expect(completeCommandAtCursor('acc cratep', 10, storageProvider, 'auto')).toEqual({
        value: 'acc crate plate',
        cursorIndex: 15,
      })

      const arenaProvider = createRoomCompletionProvider(['b', 'br', 'bl', 't', 'tr', 'tl', 'warden'])
      expect(completeCommandAtCursor('acc b', 5, arenaProvider, 'auto')).toBeNull()
      expect(completeCommandAtCursor('acc br', 6, arenaProvider, 'auto')).toBeNull()
      expect(completeCommandAtCursor('acc bt', 6, arenaProvider, 'auto')).toEqual({
        value: 'acc b t',
        cursorIndex: 7,
      })
      expect(completeCommandAtCursor('acc brw', 7, arenaProvider, 'auto')).toEqual({
        value: 'acc br warden',
        cursorIndex: 13,
      })
    })

    it('does not split wildcards or unmatched suffixes', () => {
      const gateProvider = createRoomCompletionProvider(['guard', 'guard_b', 'plate', 'hacker'])
      expect(completeCommandAtCursor('acc guard*', 10, gateProvider, 'auto')).toBeNull()
      expect(completeCommandAtCursor('acc *d', 6, gateProvider, 'auto')).toBeNull()
      expect(completeCommandAtCursor('acc hackerz', 11, gateProvider, 'auto')).toBeNull()
    })

    it('does not auto-complete after whitespace or mid-token, while still completing earlier spaced tokens', () => {
      expect(completeCommandAtCursor('acc ', 4, provider, 'auto')).toBeNull()
      expect(completeCommandAtCursor('acc hacker ', 11, provider, 'auto')).toBeNull()
      expect(completeCommandAtCursor('acc dag', 5, provider, 'auto')).toBeNull()
      expect(completeCommandAtCursor('acc dag', 5, provider, 'tab')).toEqual({
        value: 'acc dagger',
        cursorIndex: 10,
      })
      expect(completeCommandAtCursor('acc b dagger', 5, provider, 'auto')).toEqual({
        value: 'acc boulder dagger',
        cursorIndex: 11,
      })
    })
  })

  describe('word deletion', () => {
    it('deletes the previous whole word and preceding spaces', () => {
      expect(deleteWordBeforeCursor('acc hacker dagger', 17)).toEqual({
        value: 'acc hacker ',
        cursorIndex: 11,
      })
      expect(deleteWordBeforeCursor('acc hacker ', 11)).toEqual({
        value: 'acc ',
        cursorIndex: 4,
      })
      expect(deleteWordBeforeCursor('acc ', 4)).toEqual({
        value: '',
        cursorIndex: 0,
      })
      expect(deleteWordBeforeCursor('acc hacker dagger', 10)).toEqual({
        value: 'acc  dagger',
        cursorIndex: 4,
      })
      expect(deleteWordBeforeCursor('   ', 3)).toEqual({
        value: '',
        cursorIndex: 0,
      })
    })

    it('deletes the next whole word and following spaces', () => {
      expect(deleteWordAfterCursor('acc hacker dagger', 10)).toEqual({
        value: 'acc hacker',
        cursorIndex: 10,
      })
      expect(deleteWordAfterCursor('acc  dagger', 4)).toEqual({
        value: 'acc ',
        cursorIndex: 4,
      })
      expect(deleteWordAfterCursor('acc dagger', 4)).toEqual({
        value: 'acc ',
        cursorIndex: 4,
      })
      expect(deleteWordAfterCursor('acc hacker   ', 10)).toEqual({
        value: 'acc hacker',
        cursorIndex: 10,
      })
      expect(deleteWordAfterCursor('acc dagger', 10)).toEqual({
        value: 'acc dagger',
        cursorIndex: 10,
      })
    })
  })

  describe('word-end cursor movement', () => {
    it('computes word ends while excluding leading acc', () => {
      expect(getWordEndStops('acc hacker dagger')).toEqual([10, 17])
      expect(getWordEndStops('acc ')).toEqual([])
      expect(getWordEndStops('  acc hacker')).toEqual([12])
      expect(getWordEndStops('ls foo bar')).toEqual([2, 6, 10])
    })

    it('moves left and right strictly between non-acc word ends', () => {
      const value = 'acc hacker dagger'
      expect(moveCursorByWordEnd(value, 17, -1)).toBe(10)
      expect(moveCursorByWordEnd(value, 10, -1)).toBe(10)
      expect(moveCursorByWordEnd(value, 10, 1)).toBe(17)
      expect(moveCursorByWordEnd(value, 17, 1)).toBe(17)

      expect(moveCursorByWordEnd('acc ', 4, -1)).toBe(4)
      expect(moveCursorByWordEnd('acc ', 4, 1)).toBe(4)
      expect(moveCursorByWordEnd('acc dagger', 10, -1)).toBe(10)
      expect(moveCursorByWordEnd('acc  dagger', 4, 1)).toBe(11)
      expect(moveCursorByWordEnd('acc  dagger', 4, -1)).toBe(4)
    })
  })

  describe('planCompletionAnimation', () => {
    it('animates only the newly completed suffix after direct and split completions', () => {
      const direct = planCompletionAnimation('acc d', 5, 'acc dagger', 10)
      expect(direct.initial).toEqual({ value: 'acc d', cursorIndex: 5 })
      expect(direct.totalSteps).toBe(5)
      expect(direct.stepAt(1)).toEqual({ value: 'acc da', cursorIndex: 6 })
      expect(direct.stepAt(5)).toEqual({ value: 'acc dagger', cursorIndex: 10 })

      const split = planCompletionAnimation('acc hackerd', 11, 'acc hacker dagger', 17)
      expect(split.initial).toEqual({ value: 'acc hacker d', cursorIndex: 12 })
      expect(split.totalSteps).toBe(5)
      expect(split.stepAt(1)).toEqual({ value: 'acc hacker da', cursorIndex: 13 })
      expect(split.stepAt(5)).toEqual({ value: 'acc hacker dagger', cursorIndex: 17 })

      const midInsert = planCompletionAnimation('acc b dagger', 5, 'acc boulder dagger', 11)
      expect(midInsert.initial).toEqual({ value: 'acc b dagger', cursorIndex: 5 })
      expect(midInsert.totalSteps).toBe(6)
      expect(midInsert.stepAt(1)).toEqual({ value: 'acc bo dagger', cursorIndex: 6 })
      expect(midInsert.stepAt(6)).toEqual({ value: 'acc boulder dagger', cursorIndex: 11 })

      const spaceOnly = planCompletionAnimation('acc bt', 6, 'acc b t', 7)
      expect(spaceOnly.initial).toEqual({ value: 'acc b t', cursorIndex: 7 })
      expect(spaceOnly.totalSteps).toBe(0)
    })
  })
})
