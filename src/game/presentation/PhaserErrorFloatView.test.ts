import type Phaser from 'phaser'
import { describe, expect, it, vi } from 'vitest'
import {
  computeErrorFloat,
  ERROR_FLOAT_DURATION_MS,
  ERROR_FLOAT_RISE_PX,
  PhaserErrorFloatView,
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

describe('PhaserErrorFloatView', () => {
  it('replaces a repeated message that has not risen clear, and leaves others alone', () => {
    const texts: { text: string; destroy: ReturnType<typeof vi.fn> }[] = []
    const container = { setDepth: () => container, add: () => undefined, destroy: () => undefined }
    const scene = {
      add: {
        container: () => container,
        text: (_x: number, _y: number, message: string) => {
          const text = { text: message, setOrigin: () => text, setY: () => text, setAlpha: () => text, destroy: vi.fn() }
          texts.push(text)
          return text
        },
      },
    } as unknown as Phaser.Scene
    const view = new PhaserErrorFloatView()
    view.mount(scene)
    view.spawn('immune', 0, 0)
    view.spawn('other', 0, 0)
    view.spawn('immune', 0, 0)
    expect(texts.map(({ destroy }) => destroy.mock.calls.length)).toEqual([1, 0, 0])

    view.update(ERROR_FLOAT_DURATION_MS / 2)
    view.spawn('immune', 0, 0)
    expect(texts[2].destroy).not.toHaveBeenCalled()
  })
})

describe('world view offset', () => {
  it('converts between room and screen y', () => {
    expect(roomToScreenY(123)).toBe(123 + WORLD_VIEW_OFFSET_Y)
    expect(screenToRoomY(roomToScreenY(123))).toBe(123)
  })
})
