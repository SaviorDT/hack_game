import { describe, expect, it } from 'vitest'
import { CommandLog } from './CommandLog.ts'

describe('CommandLog', () => {
  it('records a success without any result text', () => {
    const log = new CommandLog()
    log.record('ls', { status: 'success', feedback: [{ kind: 'popup', text: 'a b c' }] })
    expect(log.entries).toEqual([{ command: 'ls' }])
  })

  it('records the message of a rejected command as an error', () => {
    const log = new CommandLog()
    log.record('acc x y', { status: 'rejected', feedback: { kind: 'popup', text: 'Cannot find "x".' } })
    expect(log.entries).toEqual([{ command: 'acc x y', error: 'Cannot find "x".' }])
  })

  it('clears all entries', () => {
    const log = new CommandLog()
    log.record('ls', { status: 'success', feedback: [] })
    log.clear()
    expect(log.entries).toEqual([])
  })
})
