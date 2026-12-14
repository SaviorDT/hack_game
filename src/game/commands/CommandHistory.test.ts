import { describe, expect, it } from 'vitest'
import { collapseRepeatedCommands } from './CommandHistory.ts'

describe('collapseRepeatedCommands', () => {
  it('collapses back-to-back duplicate commands into one entry', () => {
    expect(collapseRepeatedCommands(['acc', 'acc', 'mv room', 'mv room', 'acc'])).toEqual(['acc', 'mv room', 'acc'])
  })

  it('treats commands differing only by surrounding whitespace as duplicates', () => {
    expect(collapseRepeatedCommands(['acc', 'acc '])).toEqual(['acc'])
  })

  it('returns an empty list for empty history', () => {
    expect(collapseRepeatedCommands([])).toEqual([])
  })
})
