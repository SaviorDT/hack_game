import { describe, expect, it, vi } from 'vitest'
import {
  InlineCommandInputView,
  resolveTypedCharacter,
  type CommandCompletionProvider,
} from './InlineCommandInputView.ts'
import { COLOR_DIM, TYPING_SPEED_MS } from './uiTheme.ts'

describe('InlineCommandInputView', () => {
  function setupView(completionProvider?: CommandCompletionProvider) {
    const keydownListeners: ((event: KeyboardEvent) => void)[] = []
    const texts: {
      x: number
      y: number
      text: string
      style: { color?: string }
      visible: boolean
      width: number
      setOrigin: ReturnType<typeof vi.fn>
      setPosition: ReturnType<typeof vi.fn>
      setText: ReturnType<typeof vi.fn>
      setVisible: ReturnType<typeof vi.fn>
    }[] = []
    const rectangles: {
      x: number
      y: number
      width: number
      height: number
      fillColor: number
      visible: boolean
      setStrokeStyle: ReturnType<typeof vi.fn>
      setOrigin: ReturnType<typeof vi.fn>
      setSize: ReturnType<typeof vi.fn>
      setPosition: ReturnType<typeof vi.fn>
      setVisible: ReturnType<typeof vi.fn>
    }[] = []

    const mockScene = {
      add: {
        container: vi.fn(() => ({
          setDepth: vi.fn().mockReturnThis(),
          setVisible: vi.fn().mockReturnThis(),
          setPosition: vi.fn().mockReturnThis(),
          add: vi.fn(),
          destroy: vi.fn(),
        })),
        rectangle: vi.fn((x: number, y: number, width: number, height: number, fillColor: number) => {
          const rect = {
            x,
            y,
            width,
            height,
            fillColor,
            visible: true,
            setStrokeStyle: vi.fn().mockReturnThis(),
            setOrigin: vi.fn().mockReturnThis(),
            setSize: vi.fn((w: number, h: number) => {
              rect.width = w
              rect.height = h
              return rect
            }),
            setPosition: vi.fn((nx: number, ny: number) => {
              rect.x = nx
              rect.y = ny
              return rect
            }),
            setVisible: vi.fn((v: boolean) => {
              rect.visible = v
              return rect
            }),
          }
          rectangles.push(rect)
          return rect
        }),
        text: vi.fn((x: number, y: number, text: string, style: { color?: string } = {}) => {
          const textObj = {
            x,
            y,
            text,
            style,
            visible: true,
            width: 50,
            setOrigin: vi.fn().mockReturnThis(),
            setPosition: vi.fn((nx: number, ny: number) => {
              textObj.x = nx
              textObj.y = ny
              return textObj
            }),
            setText: vi.fn((nextText: string) => {
              textObj.text = nextText
              textObj.width = nextText.length * 13
              return textObj
            }),
            setVisible: vi.fn((v: boolean) => {
              textObj.visible = v
              return textObj
            }),
          }
          texts.push(textObj)
          return textObj
        }),
      },
      input: {
        keyboard: {
          on: vi.fn((event: string, callback: (e: KeyboardEvent) => void) => {
            if (event === 'keydown') keydownListeners.push(callback)
          }),
          off: vi.fn(),
        },
      },
      time: {
        addEvent: vi.fn((config: { delay: number; repeat?: number; loop?: boolean; callback: () => void }) => {
          const timer = {
            config,
            remove: vi.fn(),
          }
          timers.push(timer)
          return timer
        }),
      },
    } as any

    const timers: {
      config: { delay: number; repeat?: number; loop?: boolean; callback: () => void }
      remove: ReturnType<typeof vi.fn>
    }[] = []
    const onSubmit = vi.fn()
    const view = new InlineCommandInputView()
    view.mount(mockScene, onSubmit, completionProvider)

    const dispatchKeydown = (event: Partial<KeyboardEvent>) => {
      const e = {
        key: '',
        ctrlKey: false,
        metaKey: false,
        altKey: false,
        preventDefault: vi.fn(),
        ...event,
      } as unknown as KeyboardEvent
      for (const listener of keydownListeners) {
        listener(e)
      }
      return e
    }

    return { view, onSubmit, dispatchKeydown, timers, texts, rectangles }
  }

  it('calls keyGate on keydown even when not visible (for movement/mode triggers)', () => {
    const { view, dispatchKeydown } = setupView()
    const keyGate = vi.fn(() => false)
    view.setKeyGate(keyGate)

    // View is not visible initially (movement mode)
    dispatchKeydown({ key: 'w' })
    expect(keyGate).toHaveBeenCalled()
  })

  it('does not type characters when keyGate returns false', () => {
    const { view, dispatchKeydown, onSubmit } = setupView()
    const keyGate = vi.fn(() => false)
    view.setKeyGate(keyGate)

    dispatchKeydown({ key: 'w' })
    view.setVisible(true)
    dispatchKeydown({ key: 'Enter' })
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('types characters and submits when visible and keyGate returns true', () => {
    const { view, dispatchKeydown, onSubmit } = setupView()
    const keyGate = vi.fn(() => true)
    view.setKeyGate(keyGate)

    view.setVisible(true)
    dispatchKeydown({ key: 'l' })
    dispatchKeydown({ key: 's' })
    dispatchKeydown({ key: 'Enter' })

    expect(onSubmit).toHaveBeenCalledWith('ls')
  })

  it('preserves browser typed characters while pressing shift', () => {
    const { view, dispatchKeydown, onSubmit } = setupView()
    const keyGate = vi.fn(() => true)
    view.setKeyGate(keyGate)

    view.setVisible(true)
    // Browser sends uppercase event.key with shiftKey: true when typing while holding Shift
    dispatchKeydown({ key: 'M', shiftKey: true })
    dispatchKeydown({ key: 'V', shiftKey: true })
    dispatchKeydown({ key: ' ', shiftKey: true })
    dispatchKeydown({ key: 'R', shiftKey: true })
    dispatchKeydown({ key: 'O', shiftKey: true })
    dispatchKeydown({ key: 'O', shiftKey: true })
    dispatchKeydown({ key: 'M', shiftKey: true })
    dispatchKeydown({ key: '@', code: 'Digit2', shiftKey: true })

    expect(view.getValue()).toBe('mv room@')
    view.submit()
    expect(onSubmit).toHaveBeenCalledWith('mv room@')
  })

  it('normalizes shifted number row symbols and physical digit codes', () => {
    const shiftedSymbols = ')!@#$%^&*('
    for (let digit = 0; digit <= 9; digit += 1) {
      const symbol = shiftedSymbols[digit]
      expect(resolveTypedCharacter({
        key: symbol,
        code: `Digit${digit}`,
        shiftKey: true,
      } as KeyboardEvent)).toBe(String(digit))
      expect(resolveTypedCharacter({
        key: symbol,
        shiftKey: true,
      } as KeyboardEvent)).toBe(String(digit))
    }
  })

  it('normalizes numpad digit codes while shift is held', () => {
    for (let digit = 0; digit <= 9; digit += 1) {
      expect(resolveTypedCharacter({
        key: String(digit),
        code: `Numpad${digit}`,
        shiftKey: true,
      } as KeyboardEvent)).toBe(String(digit))
    }
  })

  it('leaves unshifted keys unchanged and lowercases shifted letters', () => {
    expect(resolveTypedCharacter({
      key: 'M',
      code: 'KeyM',
      shiftKey: true,
    } as KeyboardEvent)).toBe('m')
    expect(resolveTypedCharacter({
      key: '2',
      code: 'Digit2',
      shiftKey: false,
    } as KeyboardEvent)).toBe('2')
  })

  it('exposes getValue and submit for external triggers such as shift release', () => {
    const { view, dispatchKeydown, onSubmit } = setupView()
    const keyGate = vi.fn(() => true)
    view.setKeyGate(keyGate)

    view.setVisible(true)
    dispatchKeydown({ key: 'm' })
    dispatchKeydown({ key: 'v' })

    expect(view.getValue()).toBe('mv')
    view.submit()
    expect(onSubmit).toHaveBeenCalledWith('mv')
    expect(view.getValue()).toBe('')
  })

  it('automatically types acc at TYPING_SPEED_MS when opened', () => {
    const { view, dispatchKeydown, onSubmit, timers } = setupView()
    view.setKeyGate(() => true)

    view.setVisible(true)

    const autoTypeTimer = timers.find((timer) => timer.config.delay === TYPING_SPEED_MS)
    expect(autoTypeTimer).toBeDefined()
    expect(autoTypeTimer?.config.repeat).toBe(2)
    expect(view.getValue()).toBe('')

    autoTypeTimer!.config.callback()
    expect(view.getValue()).toBe('a')
    autoTypeTimer!.config.callback()
    expect(view.getValue()).toBe('ac')
    autoTypeTimer!.config.callback()
    expect(view.getValue()).toBe('acc')

    dispatchKeydown({ key: ' ' })
    dispatchKeydown({ key: 'm' })
    dispatchKeydown({ key: 'Enter' })
    expect(onSubmit).toHaveBeenCalledWith('acc m')
  })

  it('cancels automatic typing when closed before completion', () => {
    const { view, timers } = setupView()

    view.setVisible(true)
    const autoTypeTimer = timers.find((timer) => timer.config.delay === TYPING_SPEED_MS)
    expect(autoTypeTimer).toBeDefined()

    autoTypeTimer!.config.callback()
    expect(view.getValue()).toBe('a')

    view.setVisible(false)
    expect(autoTypeTimer!.remove).toHaveBeenCalled()
    expect(view.getValue()).toBe('')
  })

  it('shows grayed-out completion suffix in COLOR_DIM at the cursor when a unique match exists', () => {
    const { view, dispatchKeydown, texts, rectangles } = setupView(() => ['dagger', 'guard_a'])
    view.setKeyGate(() => true)
    view.setVisible(true)
    view.setValue('acc ')

    dispatchKeydown({ key: 'd' })

    const ghostText = texts.find((t) => t.style.color === COLOR_DIM)
    const cursorBlock = rectangles.find((r) => r.fillColor === 0xd6d6d6)
    const pillBg = rectangles.find((r) => r.fillColor !== 0xd6d6d6)
    expect(ghostText).toBeDefined()
    expect(ghostText?.text).toBe('agger')
    expect(ghostText?.visible).toBe(true)
    expect(ghostText?.x).toBe(cursorBlock?.x)
    expect(pillBg!.width).toBeGreaterThanOrEqual('$ acc dagger'.length * 13 + 24)
  })

  it('shows grayed-out common prefix when multiple candidates share a longer prefix', () => {
    const { view, dispatchKeydown, texts } = setupView(() => ['guard_a', 'guard_b', 'guard_c'])
    view.setKeyGate(() => true)
    view.setVisible(true)
    view.setValue('acc ')

    dispatchKeydown({ key: 'g' })

    const ghostText = texts.find((t) => t.style.color === COLOR_DIM)
    expect(ghostText?.text).toBe('uard_')
    expect(ghostText?.visible).toBe(true)
  })

  it('hides grayed-out completion text when completion is ambiguous or cursor is inside a token', () => {
    const { view, dispatchKeydown, texts } = setupView(() => ['dagger', 'dummy'])
    view.setKeyGate(() => true)
    view.setVisible(true)
    view.setValue('acc ')

    dispatchKeydown({ key: 'd' })
    const ghostText = texts.find((t) => t.style.color === COLOR_DIM)
    expect(ghostText?.visible && ghostText?.text !== '').toBe(false)

    dispatchKeydown({ key: 'a' })
    expect(ghostText?.text).toBe('gger')

    dispatchKeydown({ key: 'ArrowLeft' })
    expect(ghostText?.visible && ghostText?.text !== '').toBe(false)
  })

  it('renders the first completion character inside the bold cursor in inversed color', () => {
    const { view, dispatchKeydown, texts, rectangles } = setupView(() => ['dagger'])
    view.setKeyGate(() => true)
    view.setVisible(true)
    view.setValue('acc ')

    dispatchKeydown({ key: 'd' })

    const cursorBlock = rectangles.find((r) => r.fillColor === 0xd6d6d6)
    const cursorGlyph = texts.find((t) => t.style.color === '#101010')
    expect(cursorBlock?.visible).toBe(true)
    expect(cursorGlyph?.visible).toBe(true)
    expect(cursorGlyph?.text).toBe('a')
    expect(cursorGlyph?.x).toBe(cursorBlock?.x)
  })

  it('keeps trailing text shifted after grayed-out completion when cursor is before later tokens', () => {
    const { view, dispatchKeydown, texts, rectangles } = setupView(() => ['dagger', 'guard_a'])
    view.setKeyGate(() => true)
    view.setVisible(true)
    view.setValue('acc d guard')

    for (let i = 0; i < ' guard'.length; i += 1) {
      dispatchKeydown({ key: 'ArrowLeft' })
    }

    const ghostText = texts.find((t) => t.style.color === COLOR_DIM)
    const afterText = texts.find((t) => t.text === ' guard')
    const cursorBlock = rectangles.find((r) => r.fillColor === 0xd6d6d6)
    const cursorGlyph = texts.find((t) => t.style.color === '#101010')
    expect(ghostText?.text).toBe('agger')
    expect(afterText).toBeDefined()
    expect(afterText!.x).toBeGreaterThan(ghostText!.x)
    expect(cursorGlyph?.text).toBe('a')
    expect(cursorGlyph?.x).toBe(cursorBlock?.x)
  })
})

