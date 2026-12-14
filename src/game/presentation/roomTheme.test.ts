import { describe, expect, it } from 'vitest'
import { roomThemeName } from './roomTheme.ts'
import { ACTIVE_ROOM_IDS } from '../content/roomSequence.ts'

describe('room themes', () => {
  it('keeps custom and missing rooms on the original dungeon theme', () => {
    for (const roomId of [null, undefined, 'custom-room', 'lane', 'gate']) {
      expect(roomThemeName(roomId)).toBe('dungeon')
    }
  })

  it('gives the active training rooms a shared theme and distinct destination rooms', () => {
    for (const roomId of ACTIVE_ROOM_IDS.filter(id => id.startsWith('tutorial') || ['fetch', 'pierce', 'swarm', 'nest', 'reflect'].includes(id))) {
      expect(roomThemeName(roomId)).toBe('training')
    }
    expect(roomThemeName('storage')).toBe('storage')
    expect(roomThemeName('arena')).toBe('arena')
  })
})
