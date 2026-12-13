import { describe, expect, it } from 'vitest'
import { ROOM_SCROLL_MS, easeInOutCubic, roomScrollDistance, scrollOffsetsAt } from './RoomScrollTransition.ts'
import { ROOM_LAYOUT } from '../content/roomConstants.ts'

describe('room scroll', () => {
  const distance = { x: 1768, y: 664 }

  it('has a positive duration', () => {
    expect(ROOM_SCROLL_MS).toBeGreaterThan(0)
  })

  it('eases from 0 to 1, symmetric about the middle, and clamps outside', () => {
    expect(easeInOutCubic(0)).toBe(0)
    expect(easeInOutCubic(1)).toBe(1)
    expect(easeInOutCubic(0.5)).toBeCloseTo(0.5, 10)
    expect(easeInOutCubic(0.25) + easeInOutCubic(0.75)).toBeCloseTo(1, 10)
    expect(easeInOutCubic(-1)).toBe(0)
    expect(easeInOutCubic(2)).toBe(1)
  })

  it('starts with the room being left on screen and the next one a room away on the side the player left by', () => {
    expect(scrollOffsetsAt(0, 'right', distance)).toEqual({ enteringX: 1768, enteringY: 0, leavingX: -0, leavingY: -0 })
    expect(scrollOffsetsAt(0, 'left', distance)).toMatchObject({ enteringX: -1768, enteringY: 0 })
    expect(scrollOffsetsAt(0, 'bottom', distance)).toMatchObject({ enteringX: 0, enteringY: 664 })
    expect(scrollOffsetsAt(0, 'top', distance)).toMatchObject({ enteringX: 0, enteringY: -664 })
  })

  it('ends with the room being entered on screen and the old one pushed a room away the other way', () => {
    expect(scrollOffsetsAt(1, 'right', distance)).toEqual({ enteringX: 0, enteringY: 0, leavingX: -1768, leavingY: -0 })
    expect(scrollOffsetsAt(1, 'top', distance)).toMatchObject({ enteringY: -0, leavingY: 664 })
  })

  it('keeps the two rooms exactly one room apart the whole way', () => {
    for (const progress of [0.1, 0.3, 0.5, 0.8]) {
      const offsets = scrollOffsetsAt(progress, 'right', distance)
      expect(offsets.enteringX - offsets.leavingX).toBeCloseTo(distance.x, 6)
    }
  })

  it('puts the rooms a floor plus two masonry rims apart, so their walls meet', () => {
    const { x, y } = roomScrollDistance()
    expect(x).toBeGreaterThan(ROOM_LAYOUT.right - ROOM_LAYOUT.left)
    expect(y).toBeGreaterThan(ROOM_LAYOUT.bottom - ROOM_LAYOUT.top)
  })
})
