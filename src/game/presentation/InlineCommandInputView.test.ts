import { describe, expect, it, vi } from 'vitest'
import {
  InlineCommandInputView,
  resolveTypedCharacter,
  type CommandCompletionProvider,
} from './InlineCommandInputView.ts'
import { TYPING_SPEED_MS } from './uiTheme.ts'

describe('InlineCommandInputView', () => {
  function setupView(completionProvider?: CommandCompletionProvider) {
    const keydownListeners: ((event: KeyboardEvent) => void)[] = []
    const mockScene = {
      add: {
        container: vi.fn(() => ({
          setDepth: vi.fn().mockReturnThis(),
          setVisible: vi.fn().mockReturnThis(),
          setPosition: vi.fn().mockReturnThis(),
          add: vi.fn(),
          destroy: vi.fn(),
        })),
        rectangle: vi.fn(() => ({
          setStrokeStyle: vi.fn().mockReturnThis(),
          setOrigin: vi.fn().mockReturnThis(),
          setSize: vi.fn().mockReturnThis(),
          setPosition: vi.fn().mockReturnThis(),
          setVisible: vi.fn().mockReturnThis(),
        })),
        text: vi.fn(() => ({
          setOrigin: vi.fn().mockReturnThis(),
          setPosition: vi.fn().mockReturnThis(),
          setText: vi.fn().mockReturnThis(),
          setVisible: vi.fn().mockReturnThis(),
          width: 50,
        })),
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

    return { view, onSubmit, dispatchKeydown, timers }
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
    expect(autoTypeTimer?.config.repeat).toBe(3)
    expect(view.getValue()).toBe('')

    autoTypeTimer!.config.callback()
    expect(view.getValue()).toBe('a')
    autoTypeTimer!.config.callback()
    expect(view.getValue()).toBe('ac')
    autoTypeTimer!.config.callback()
    expect(view.getValue()).toBe('acc')
    autoTypeTimer!.config.callback()
    expect(view.getValue()).toBe('acc ')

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

  it('auto-completes with typing animation at TYPING_SPEED_MS and inserts space without pressing space', () => {
    const completionProvider: CommandCompletionProvider = () => [
      'hacker',
      'dagger',
      'boulder',
      'guard_a',
      'guard_b',
      '$mouse',
    ]
    const { view, dispatchKeydown, onSubmit, timers } = setupView(completionProvider)
    const runAllCompletionTicks = () => {
      const timer = timers.at(-1)!
      const count = (timer.config.repeat ?? 0) + 1
      for (let i = 0; i < count; i += 1) {
        timer.config.callback()
      }
    }

    view.setKeyGate(() => true)
    view.setVisible(true)
    view.setValue('acc ')

    dispatchKeydown({ key: 'h' })
    expect(view.getValue()).toBe('acc h')
    const hackerTimer = timers.at(-1)!
    expect(hackerTimer.config.delay).toBe(TYPING_SPEED_MS)
    expect(hackerTimer.config.repeat).toBe(4)
    hackerTimer.config.callback()
    expect(view.getValue()).toBe('acc ha')
    for (let i = 0; i < 4; i += 1) {
      hackerTimer.config.callback()
    }
    expect(view.getValue()).toBe('acc hacker')

    dispatchKeydown({ key: 'd' })
    expect(view.getValue()).toBe('acc hacker d')
    const daggerTimer = timers.at(-1)!
    expect(daggerTimer.config.delay).toBe(TYPING_SPEED_MS)
    expect(daggerTimer.config.repeat).toBe(4)
    runAllCompletionTicks()
    expect(view.getValue()).toBe('acc hacker dagger')

    // Fast typing / submit before animation finishes still preserves the completed target
    view.setValue('acc ')
    dispatchKeydown({ key: 'h' })
    expect(view.getValue()).toBe('acc h')
    dispatchKeydown({ key: 'd' })
    expect(view.getValue()).toBe('acc hacker d')
    dispatchKeydown({ key: 'Enter' })
    expect(onSubmit).toHaveBeenCalledWith('acc hacker dagger')

    view.setValue('acc ')
    dispatchKeydown({ key: 'g' })
    expect(view.getValue()).toBe('acc g')
    runAllCompletionTicks()
    expect(view.getValue()).toBe('acc guard_')
    dispatchKeydown({ key: 'a' })
    expect(view.getValue()).toBe('acc guard_a')
  })

  it('deletes whole words on Backspace and Delete without re-triggering auto-complete', () => {
    const completionProvider: CommandCompletionProvider = () => ['hacker', 'dagger', 'boulder']
    const { view, dispatchKeydown, timers } = setupView(completionProvider)
    view.setKeyGate(() => true)
    view.setVisible(true)
    view.setValue('acc ')

    dispatchKeydown({ key: 'h' })
    dispatchKeydown({ key: 'd' })
    const timer = timers.at(-1)!
    for (let i = 0; i <= (timer.config.repeat ?? 0); i += 1) {
      timer.config.callback()
    }
    expect(view.getValue()).toBe('acc hacker dagger')

    dispatchKeydown({ key: 'Backspace' })
    expect(view.getValue()).toBe('acc hacker ')

    dispatchKeydown({ key: 'Backspace', ctrlKey: true })
    expect(view.getValue()).toBe('acc ')

    dispatchKeydown({ key: 'Backspace' })
    expect(view.getValue()).toBe('')

    // Pressing Backspace mid-animation cancels completion and deletes the partial word
    view.setValue('acc ')
    dispatchKeydown({ key: 'd' })
    timers.at(-1)!.config.callback()
    expect(view.getValue()).toBe('acc da')
    dispatchKeydown({ key: 'Backspace' })
    expect(view.getValue()).toBe('acc ')

    view.setValue('acc hacker dagger')
    dispatchKeydown({ key: 'ArrowLeft' })
    dispatchKeydown({ key: 'Delete' })
    expect(view.getValue()).toBe('acc hacker')
  })

  it('moves cursor only to word ends on ArrowLeft and ArrowRight while skipping acc', () => {
    const completionProvider: CommandCompletionProvider = () => ['hacker', 'dagger', 'boulder']
    const { view, dispatchKeydown, timers } = setupView(completionProvider)
    view.setKeyGate(() => true)
    view.setVisible(true)
    view.setValue('acc hacker dagger')

    // ArrowLeft moves from end of dagger to end of hacker, and cannot move to end of acc
    dispatchKeydown({ key: 'ArrowLeft' })
    dispatchKeydown({ key: 'ArrowLeft' })
    dispatchKeydown({ key: 'Backspace' })
    expect(view.getValue()).toBe('acc  dagger')

    dispatchKeydown({ key: 'b' })
    expect(view.getValue()).toBe('acc b dagger')
    const boulderTimer = timers.at(-1)!
    for (let i = 0; i <= (boulderTimer.config.repeat ?? 0); i += 1) {
      boulderTimer.config.callback()
    }
    expect(view.getValue()).toBe('acc boulder dagger')

    dispatchKeydown({ key: 'ArrowRight' })
    dispatchKeydown({ key: 'Backspace' })
    expect(view.getValue()).toBe('acc boulder ')
  })
})

