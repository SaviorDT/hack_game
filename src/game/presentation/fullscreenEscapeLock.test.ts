import { afterEach, describe, expect, it, vi } from 'vitest'
import { keepEscapeInFullscreen } from './fullscreenEscapeLock.ts'

function setup(navigatorStub: object) {
  let onChange = () => {}
  const documentStub = {
    fullscreenElement: null as object | null,
    addEventListener: (_type: string, listener: () => void) => {
      onChange = listener
    },
  }
  vi.stubGlobal('document', documentStub)
  vi.stubGlobal('navigator', navigatorStub)
  keepEscapeInFullscreen()
  return (fullscreen: boolean) => {
    documentStub.fullscreenElement = fullscreen ? {} : null
    onChange()
  }
}

describe('keepEscapeInFullscreen', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('locks Escape on entering fullscreen and unlocks on leaving', () => {
    const keyboard = { lock: vi.fn(() => Promise.resolve()), unlock: vi.fn() }
    const change = setup({ keyboard })

    change(true)
    expect(keyboard.lock).toHaveBeenCalledWith(['Escape'])

    change(false)
    expect(keyboard.unlock).toHaveBeenCalledOnce()
  })

  it('does nothing in a browser without Keyboard Lock', () => {
    const change = setup({})

    expect(() => {
      change(true)
      change(false)
    }).not.toThrow()
  })
})
