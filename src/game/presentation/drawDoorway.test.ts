import { describe, expect, it } from 'vitest'
import { DOORWAY_SPAN, doorwayRect } from './drawDoorway.ts'
import { ROOM_LAYOUT } from '../content/roomConstants.ts'

describe('doorwayRect', () => {
  it('cuts a right-wall doorway through the wall, centred at the Exit height', () => {
    const gap = doorwayRect('right', 400)
    expect(gap.x).toBeLessThan(ROOM_LAYOUT.right)
    expect(gap.x + gap.w).toBeGreaterThan(ROOM_LAYOUT.right)
    expect(gap.y + gap.h / 2).toBe(400)
    expect(gap.h).toBe(DOORWAY_SPAN)
  })

  it('puts a left-wall doorway at the same height, so the two rooms line up when side by side', () => {
    const right = doorwayRect('right', 400)
    const left = doorwayRect('left', 400)
    expect(left.x).toBeLessThan(ROOM_LAYOUT.left)
    expect(left.x + left.w).toBeGreaterThan(ROOM_LAYOUT.left)
    expect({ y: left.y, h: left.h }).toEqual({ y: right.y, h: right.h })
  })

  it('cuts top and bottom doorways across those walls, centred along x', () => {
    const top = doorwayRect('top', 900)
    const bottom = doorwayRect('bottom', 900)
    expect(top.y).toBeLessThan(ROOM_LAYOUT.top)
    expect(bottom.y + bottom.h).toBeGreaterThan(ROOM_LAYOUT.bottom)
    expect(top.x + top.w / 2).toBe(900)
    expect(bottom.w).toBe(DOORWAY_SPAN)
  })
})
