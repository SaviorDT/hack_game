import { describe, expect, it } from 'vitest'
import { layoutCommandLog } from './commandLogLayout.ts'

describe('layoutCommandLog', () => {
  it('shows the command, then an indented error row marked as an error', () => {
    const rows = layoutCommandLog([{ command: 'acc a b', error: 'Nope.' }], 40, 10)
    expect(rows).toEqual([
      { text: '$ acc a b', isError: false },
      { text: '  Nope.', isError: true },
    ])
  })

  it('shows only the command row for a success', () => {
    expect(layoutCommandLog([{ command: 'ls' }], 40, 10)).toEqual([{ text: '$ ls', isError: false }])
  })

  it('keeps only the newest rows when they do not fit', () => {
    const entries = ['a', 'b', 'c', 'd'].map((command) => ({ command }))
    expect(layoutCommandLog(entries, 40, 2).map((row) => row.text)).toEqual(['$ c', '$ d'])
  })

  it('wraps rows longer than the column count', () => {
    const rows = layoutCommandLog([{ command: 'abcdefgh' }], 6, 10)
    expect(rows.map((row) => row.text)).toEqual(['$ abcd', '  efgh'])
    expect(rows.every((row) => row.text.length <= 6)).toBe(true)
  })
})
