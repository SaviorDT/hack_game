import { describe, expect, it } from 'vitest'
import {
  computeErrorFloat,
  ERROR_FLOAT_DURATION_MS,
  ERROR_FLOAT_RISE_PX,
} from './PhaserErrorFloatView.ts'
import { roomToScreenY, screenToRoomY, WORLD_VIEW_OFFSET_Y } from './worldViewLayout.ts'

describe('computeErrorFloat', () => {
  it('starts opaque and in place', () => {
    expect(computeErrorFloat(0)).toEqual({ rise: 0, alpha: 1, done: false })
  })

  it('rises and fades as game time passes, then finishes', () => {
    const half = computeErrorFloat(ERROR_FLOAT_DURATION_MS / 2)
    expect(half.rise).toBeCloseTo(ERROR_FLOAT_RISE_PX / 2)
    expect(half.alpha).toBeCloseTo(0.5)
    expect(computeErrorFloat(ERROR_FLOAT_DURATION_MS * 2)).toEqual({
      rise: ERROR_FLOAT_RISE_PX,
      alpha: 0,
      done: true,
    })
  })
})

describe('world view offset', () => {
  it('converts between room and screen y', () => {
    expect(roomToScreenY(123)).toBe(123 + WORLD_VIEW_OFFSET_Y)
    expect(screenToRoomY(roomToScreenY(123))).toBe(123)
  })
})
