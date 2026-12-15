import { EMPTY_ACC_PREVIEW, resolveAccPreview } from '../commands/accPreview.ts'
import { describe, expect, it, vi } from 'vitest'

vi.mock('phaser', () => {
  class MockScene {
    scene: { key: string }
    constructor(config?: { key: string }) {
      this.scene = { key: config?.key ?? 'mock-scene' }
    }
  }

  return {
    default: {
      Scene: MockScene,
      Scenes: {
        Events: {
          SHUTDOWN: 'shutdown',
          ADDED_TO_SCENE: 'addedtoscene',
        },
      },
      Core: {
        Events: {
          BLUR: 'blur',
        },
      },
    },
  }
})

vi.mock('../presentation/PhaserGameHud.ts', () => ({
  PhaserGameHud: class {
    update = vi.fn()
    destroy = vi.fn()
    getRoot = vi.fn()
    setHelpPopupVisible = vi.fn()
  },
}))

import { GameScene } from './GameScene.ts'
import { createRoomSession } from '../content/createRoomSession.ts'
import { INPUT_BINDINGS } from '../presentation/InputBindings.ts'
import { PLAYER_DEATH_DURATION_MS } from '../presentation/CombatFeedback.ts'

describe('GameScene key handling', () => {
  const memoryStorage = {
    getItem: () => null,
    setItem: () => undefined,
    removeItem: () => undefined,
    clear: () => undefined,
    key: () => null,
    length: 0,
  } as unknown as Storage

  function setupScene(options: { allowRecordedCommands?: boolean } = {}) {
    const scene = new GameScene()
    scene.init({ allowRecordedCommands: options.allowRecordedCommands })
    const session = createRoomSession({ movementBindings: INPUT_BINDINGS.movement, storage: memoryStorage })
    const mockInlineCommandInputView = {
      setVisible: vi.fn(),
      clearInput: vi.fn(),
      setValue: vi.fn(),
      setPlayerPosition: vi.fn(),
      getValue: vi.fn(() => ''),
      submit: vi.fn(),
      getContainer: vi.fn(() => undefined),
    }

    const mockCommandEditor = {
      isOpen: vi.fn(() => false),
      isModalPromptOpen: vi.fn(() => false),
      open: vi.fn(),
      close: vi.fn(),
      toggle: vi.fn(),
      update: vi.fn(),
      destroy: vi.fn(),
    }

    const delayedCalls: { delay: number; callback: () => void }[] = []
    const mockTime = {
      delayedCall: vi.fn((delay: number, callback: () => void) => {
        const item = { delay, callback }
        delayedCalls.push(item)
        return {
          remove: vi.fn(() => {
            const idx = delayedCalls.indexOf(item)
            if (idx !== -1) delayedCalls.splice(idx, 1)
          }),
        }
      }),
    }

    Object.assign(scene, {
      session,
      time: mockTime,
      inlineCommandInputView: mockInlineCommandInputView,
      commandEditor: mockCommandEditor,
    })

    const handleKeyDown = (scene as unknown as { handleKeyDown: (event: KeyboardEvent) => boolean }).handleKeyDown
    const handleKeyUp = (scene as unknown as { handleKeyUp: (event: KeyboardEvent) => void }).handleKeyUp

    return {
      scene,
      session,
      mockInlineCommandInputView,
      mockCommandEditor,
      delayedCalls,
      handleKeyDown,
      handleKeyUp,
    }
  }

  it('moves player with WASD in movement mode', () => {
    const { session, handleKeyDown, handleKeyUp } = setupScene()
    expect(session.inputMode).toBe('movement')

    for (const key of ['w', 'a', 's', 'd']) {
      const preventDefault = vi.fn()
      const result = handleKeyDown({
        key,
        repeat: false,
        preventDefault,
      } as unknown as KeyboardEvent)

      expect(preventDefault).toHaveBeenCalled()
      expect(result).toBe(false)

      handleKeyUp({
        key,
      } as unknown as KeyboardEvent)
    }
  })

  it('enters command mode when Shift is pressed in movement mode', () => {
    const { session, mockInlineCommandInputView, handleKeyDown } = setupScene()
    expect(session.inputMode).toBe('movement')

    const preventDefault = vi.fn()
    const result = handleKeyDown({
      key: 'Shift',
      repeat: false,
      preventDefault,
    } as unknown as KeyboardEvent)

    expect(preventDefault).toHaveBeenCalled()
    expect(session.inputMode).toBe('command')
    expect(mockInlineCommandInputView.setVisible).toHaveBeenCalledWith(true)
    expect(result).toBe(false)
  })

  it('unlocks all command entry controls when Tutorial2 is entered', () => {
    const { scene, session, handleKeyDown, handleKeyUp } = setupScene()
    session.getWorldState().currentRoomId = 'tutorial1'
    scene.setCommandTypingMode('hybrid')
    const enterCommandMode = vi.spyOn(session, 'enterCommandMode')

    handleKeyDown({ key: 'Shift', repeat: false, preventDefault: vi.fn() } as unknown as KeyboardEvent)
    handleKeyUp({ key: 'Shift' } as unknown as KeyboardEvent)
    handleKeyDown({ key: 'Enter', repeat: false, preventDefault: vi.fn() } as unknown as KeyboardEvent)

    expect(enterCommandMode).not.toHaveBeenCalled()
    expect(session.inputMode).toBe('movement')

    session.getWorldState().currentRoomId = 'tutorial2'
    handleKeyDown({ key: 'Enter', repeat: false, preventDefault: vi.fn() } as unknown as KeyboardEvent)
    expect(enterCommandMode).toHaveBeenCalledOnce()
    expect(session.inputMode).toBe('command')
  })

  it('does not re-enter command mode when Shift is repeated in movement mode', () => {
    const { session, mockInlineCommandInputView, handleKeyDown } = setupScene()
    const spy = vi.spyOn(session, 'enterCommandMode')

    const preventDefault = vi.fn()
    const result = handleKeyDown({
      key: 'Shift',
      repeat: true,
      preventDefault,
    } as unknown as KeyboardEvent)

    expect(preventDefault).toHaveBeenCalled()
    expect(spy).not.toHaveBeenCalled()
    expect(mockInlineCommandInputView.setVisible).not.toHaveBeenCalled()
    expect(result).toBe(false)
  })

  it('does not enter command mode when Enter is pressed in movement mode (hold-shift)', () => {
    const { scene, session, mockInlineCommandInputView, handleKeyDown } = setupScene()
    scene.setCommandTypingMode('hold-shift')
    expect(session.inputMode).toBe('movement')

    const preventDefault = vi.fn()
    const result = handleKeyDown({
      key: 'Enter',
      repeat: false,
      preventDefault,
    } as unknown as KeyboardEvent)

    expect(preventDefault).toHaveBeenCalled()
    expect(session.inputMode).toBe('movement')
    expect(mockInlineCommandInputView.setVisible).not.toHaveBeenCalled()
    expect(result).toBe(false)
  })

  it('allows Enter to pass through to command input when already in command mode', () => {
    const { session, handleKeyDown } = setupScene()
    session.enterCommandMode()
    expect(session.inputMode).toBe('command')

    const preventDefault = vi.fn()
    const result = handleKeyDown({
      key: 'Enter',
      repeat: false,
      preventDefault,
    } as unknown as KeyboardEvent)

    // In command mode, typeable is returned so InlineCommandInputView can handle the submission
    expect(result).toBe(true)
  })

  it('opens the pause menu on Space in movement mode', () => {
    const { scene, handleKeyDown } = setupScene()
    const openPause = vi.spyOn(scene, 'openPause').mockImplementation(() => {})
    const preventDefault = vi.fn()
    const result = handleKeyDown({ key: ' ', repeat: false, preventDefault } as unknown as KeyboardEvent)
    expect(openPause).toHaveBeenCalledTimes(1)
    expect(preventDefault).toHaveBeenCalled()
    expect(result).toBe(false)
  })

  it('opens the pause menu on P in movement mode', () => {
    const { scene, handleKeyDown } = setupScene()
    const openPause = vi.spyOn(scene, 'openPause').mockImplementation(() => {})
    const preventDefault = vi.fn()
    const result = handleKeyDown({ key: 'p', repeat: false, preventDefault } as unknown as KeyboardEvent)
    expect(openPause).toHaveBeenCalledTimes(1)
    expect(preventDefault).toHaveBeenCalled()
    expect(result).toBe(false)
  })

  it('opens the pause menu on Escape in movement mode', () => {
    const { scene, handleKeyDown } = setupScene()
    const openPause = vi.spyOn(scene, 'openPause').mockImplementation(() => {})
    const preventDefault = vi.fn()
    const result = handleKeyDown({ key: 'Escape', repeat: false, preventDefault } as unknown as KeyboardEvent)
    expect(openPause).toHaveBeenCalledTimes(1)
    expect(preventDefault).toHaveBeenCalled()
    expect(result).toBe(false)
  })

  it('opens the pause menu on Escape during the Boss Intro', () => {
    const { scene, handleKeyDown } = setupScene()
    const openPause = vi.spyOn(scene, 'openPause').mockImplementation(() => {})
    Object.assign(scene, { bossIntro: { isPlaying: () => true } })
    handleKeyDown({ key: 'Escape', repeat: false, preventDefault: vi.fn() } as unknown as KeyboardEvent)
    expect(openPause).toHaveBeenCalledTimes(1)
  })

  it('allows Space to pass through to command input when in command mode', () => {
    const { scene, session, handleKeyDown } = setupScene()
    const openPause = vi.spyOn(scene, 'openPause').mockImplementation(() => {})
    session.enterCommandMode()
    const result = handleKeyDown({ key: ' ', repeat: false, preventDefault: vi.fn() } as unknown as KeyboardEvent)
    expect(openPause).not.toHaveBeenCalled()
    expect(result).toBe(true)
  })

  it('allows P to pass through to command input when in command mode', () => {
    const { scene, session, handleKeyDown } = setupScene()
    const openPause = vi.spyOn(scene, 'openPause').mockImplementation(() => {})
    session.enterCommandMode()
    const result = handleKeyDown({ key: 'p', repeat: false, preventDefault: vi.fn() } as unknown as KeyboardEvent)
    expect(openPause).not.toHaveBeenCalled()
    expect(result).toBe(true)
  })

  describe('Room Reset (R)', () => {
    function resetSpy(scene: GameScene) {
      return vi.spyOn(scene as unknown as { resetRoom: () => void }, 'resetRoom').mockImplementation(() => {})
    }
    const press = (handleKeyDown: (e: KeyboardEvent) => boolean, repeat = false) =>
      handleKeyDown({ key: 'r', repeat, preventDefault: vi.fn() } as unknown as KeyboardEvent)

    it('resets the room on R in movement mode', () => {
      const { scene, handleKeyDown } = setupScene()
      const reset = resetSpy(scene)
      expect(press(handleKeyDown)).toBe(false)
      expect(reset).toHaveBeenCalledTimes(1)
    })

    it('ignores a held R', () => {
      const { scene, handleKeyDown } = setupScene()
      const reset = resetSpy(scene)
      press(handleKeyDown, true)
      expect(reset).not.toHaveBeenCalled()
    })

    it('lets R be typed in command mode', () => {
      const { scene, session, handleKeyDown } = setupScene()
      const reset = resetSpy(scene)
      session.enterCommandMode()
      expect(press(handleKeyDown)).toBe(true)
      expect(reset).not.toHaveBeenCalled()
    })

    it('ignores R once the game is no longer playing', () => {
      const { scene, session, handleKeyDown } = setupScene()
      const reset = resetSpy(scene)
      session.getWorldState().outcome = 'game-over'
      press(handleKeyDown)
      expect(reset).not.toHaveBeenCalled()
    })

    it('ignores R while the Command Editor is open', () => {
      const { scene, mockCommandEditor, handleKeyDown } = setupScene()
      const reset = resetSpy(scene)
      mockCommandEditor.isOpen.mockReturnValue(true)
      press(handleKeyDown)
      expect(reset).not.toHaveBeenCalled()
    })

    it('triggers whole-screen reset glitch when resetting a saved room', () => {
      const { scene, session } = setupScene()
      vi.spyOn(session, 'loadSavedState').mockReturnValue(true)
      vi.spyOn((scene as unknown as { roomView: { mount: () => void } }).roomView, 'mount').mockImplementation(() => {})
      const triggerSpy = vi.spyOn(scene.getGlitchView(), 'triggerResetGlitch')

      scene.resetRoomFromMenu()

      expect(triggerSpy).toHaveBeenCalledTimes(1)
    })

    it('restarts with playResetGlitch when resetting without a saved state', () => {
      const { scene, session } = setupScene()
      vi.spyOn(session, 'loadSavedState').mockReturnValue(false)
      const restart = vi.fn()
      Object.assign(scene.scene, { restart })

      scene.resetRoomFromMenu()

      expect(restart).toHaveBeenCalledWith({
        resumeFromSave: false,
        startingRoomId: undefined,
        playResetGlitch: true,
        commandPromptsUnlocked: false,
      })
    })

    it('keeps the command prompts unlocked through a restart without a saved state', () => {
      const { scene, session } = setupScene()
      scene.init({ commandPromptsUnlocked: true })
      vi.spyOn(session, 'loadSavedState').mockReturnValue(false)
      const restart = vi.fn()
      Object.assign(scene.scene, { restart })

      scene.resetRoomFromMenu()

      expect(restart).toHaveBeenCalledWith(expect.objectContaining({ commandPromptsUnlocked: true }))
    })
  })

  it('attacks with J in movement mode', () => {
    const { session, handleKeyDown } = setupScene()
    const attackSpy = vi.spyOn(session, 'attack').mockImplementation(() => ({} as any))
    const preventDefault = vi.fn()
    const result = handleKeyDown({ key: 'j', repeat: false, preventDefault } as unknown as KeyboardEvent)
    expect(attackSpy).toHaveBeenCalledTimes(1)
    expect(preventDefault).toHaveBeenCalled()
    expect(result).toBe(false)
  })

  it('floats "immune" and plays the error sound only when the attack hits an immune target', () => {
    const { scene, session, handleKeyDown } = setupScene()
    const internals = scene as unknown as {
      playerPosition: { x: number; y: number }
      errorFloatView: { spawn: (message: string, x: number, y: number) => void }
      audioView: { playCommandResult: (ok: boolean) => void }
    }
    internals.playerPosition = { x: 10, y: 20 }
    const spawn = vi.spyOn(internals.errorFloatView, 'spawn').mockImplementation(() => undefined)
    const sound = vi.spyOn(internals.audioView, 'playCommandResult').mockImplementation(() => undefined)
    const attack = vi.spyOn(session, 'attack').mockReturnValue({ status: 'no-target' })
    const pressJ = () => handleKeyDown({ key: 'j', repeat: false, preventDefault: vi.fn() } as unknown as KeyboardEvent)
    pressJ()
    expect(spawn).not.toHaveBeenCalled()

    attack.mockReturnValue({ status: 'immune', targetId: 'piercedummy1' })
    pressJ()
    expect(spawn).toHaveBeenCalledExactlyOnceWith('immune', 10, 20)
    expect(sound).toHaveBeenCalledExactlyOnceWith(false)
  })

  it('does not attack with J in command mode and allows typing j', () => {
    const { session, handleKeyDown } = setupScene()
    const attackSpy = vi.spyOn(session, 'attack').mockImplementation(() => ({} as any))
    session.enterCommandMode()
    const result = handleKeyDown({ key: 'j', repeat: false, preventDefault: vi.fn() } as unknown as KeyboardEvent)
    expect(attackSpy).not.toHaveBeenCalled()
    expect(result).toBe(true)
  })

  it('plays the execute pose after a successful command and cancels it on input', () => {
    const { scene, session, handleKeyDown } = setupScene()
    const roomView = (scene as unknown as { roomView: { playExecutePose: () => void; cancelExecutePose: () => void } }).roomView
    const play = vi.spyOn(roomView, 'playExecutePose')
    const cancel = vi.spyOn(roomView, 'cancelExecutePose')
    const submitAndShow = (scene as unknown as { submitAndShow: (raw: string) => unknown }).submitAndShow.bind(scene)

    const submit = vi.spyOn(session, 'submitCommand')
    submit.mockReturnValueOnce({ status: 'rejected', feedback: { kind: 'popup', text: 'no' } } as never)
    submitAndShow('nope')
    expect(play).not.toHaveBeenCalled()
    submit.mockReturnValueOnce({ status: 'success', feedback: [] } as never)
    submitAndShow('ls')
    expect(play).toHaveBeenCalledTimes(1)

    handleKeyDown({ key: 'd', repeat: false, preventDefault: vi.fn() } as unknown as KeyboardEvent)
    expect(cancel).toHaveBeenCalled()

    cancel.mockClear()
    session.keyDown('d')
    scene.update(0, 16)
    expect(cancel).toHaveBeenCalled()
  })

  it('exits command mode when Shift is released if entered by Shift with empty draft', () => {
    const { scene, session, mockInlineCommandInputView, handleKeyDown, handleKeyUp } = setupScene()
    scene.setCommandTypingMode('hold-shift')
    handleKeyDown({
      key: 'Shift',
      repeat: false,
      preventDefault: vi.fn(),
    } as unknown as KeyboardEvent)
    expect(session.inputMode).toBe('command')
    expect((scene as any).enteredByShift).toBe(true)

    handleKeyUp({
      key: 'Shift',
    } as unknown as KeyboardEvent)

    expect(session.inputMode).toBe('movement')
    expect(mockInlineCommandInputView.clearInput).toHaveBeenCalled()
    expect(mockInlineCommandInputView.setVisible).toHaveBeenCalledWith(false)
    expect((scene as any).enteredByShift).toBe(false)
  })

  it('submits command when Shift is released if entered by Shift with non-empty draft', () => {
    const { scene, session, mockInlineCommandInputView, handleKeyDown, handleKeyUp } = setupScene()
    scene.setCommandTypingMode('hold-shift')
    handleKeyDown({
      key: 'Shift',
      repeat: false,
      preventDefault: vi.fn(),
    } as unknown as KeyboardEvent)
    expect(session.inputMode).toBe('command')

    mockInlineCommandInputView.getValue.mockReturnValue('ls')

    handleKeyUp({
      key: 'Shift',
    } as unknown as KeyboardEvent)

    expect(mockInlineCommandInputView.submit).toHaveBeenCalled()
    expect((scene as any).enteredByShift).toBe(false)
  })

  describe('enter-sticky typing mode', () => {
    it('opens a sticky prompt with Shift that stays open when Shift is released', () => {
      const { scene, session, mockInlineCommandInputView, handleKeyDown, handleKeyUp } = setupScene()
      scene.setCommandTypingMode('enter-sticky')
      expect(scene.getCommandTypingMode()).toBe('enter-sticky')

      const preventDefault = vi.fn()
      const result = handleKeyDown({
        key: 'Shift',
        repeat: false,
        preventDefault,
      } as unknown as KeyboardEvent)

      expect(preventDefault).toHaveBeenCalled()
      expect(session.inputMode).toBe('command')
      expect(mockInlineCommandInputView.setVisible).toHaveBeenCalledWith(true)
      expect((scene as any).enteredByShift).toBe(false)
      expect(result).toBe(false)

      mockInlineCommandInputView.getValue.mockReturnValue('ls')
      handleKeyUp({ key: 'Shift' } as unknown as KeyboardEvent)
      expect(session.inputMode).toBe('command')
      expect(mockInlineCommandInputView.submit).not.toHaveBeenCalled()
    })

    it('enters command mode when Enter is pressed in movement mode', () => {
      const { scene, session, mockInlineCommandInputView, handleKeyDown } = setupScene()
      scene.setCommandTypingMode('enter-sticky')

      const preventDefault = vi.fn()
      const result = handleKeyDown({
        key: 'Enter',
        repeat: false,
        preventDefault,
      } as unknown as KeyboardEvent)

      expect(preventDefault).toHaveBeenCalled()
      expect(session.inputMode).toBe('command')
      expect(mockInlineCommandInputView.setVisible).toHaveBeenCalledWith(true)
      expect(result).toBe(false)
    })

    it('does not re-enter when Enter is repeated in movement mode', () => {
      const { scene, session, mockInlineCommandInputView, handleKeyDown } = setupScene()
      scene.setCommandTypingMode('enter-sticky')
      const spy = vi.spyOn(session, 'enterCommandMode')

      const preventDefault = vi.fn()
      const result = handleKeyDown({
        key: 'Enter',
        repeat: true,
        preventDefault,
      } as unknown as KeyboardEvent)

      expect(preventDefault).toHaveBeenCalled()
      expect(spy).not.toHaveBeenCalled()
      expect(mockInlineCommandInputView.setVisible).not.toHaveBeenCalled()
      expect(result).toBe(false)
    })

    it('does not exit command mode when Shift is released in enter-sticky mode', () => {
      const { scene, session, mockInlineCommandInputView, handleKeyDown, handleKeyUp } = setupScene()
      scene.setCommandTypingMode('enter-sticky')

      // Enter command mode via Enter
      handleKeyDown({
        key: 'Enter',
        repeat: false,
        preventDefault: vi.fn(),
      } as unknown as KeyboardEvent)
      expect(session.inputMode).toBe('command')

      // Releasing shift should do nothing in enter-sticky mode
      handleKeyUp({
        key: 'Shift',
      } as unknown as KeyboardEvent)

      expect(session.inputMode).toBe('command')
      expect(mockInlineCommandInputView.clearInput).not.toHaveBeenCalled()
    })

    it('closes command prompt on empty submission without error or executing', () => {
      const scene = new GameScene()
      const session = createRoomSession({ movementBindings: INPUT_BINDINGS.movement, storage: memoryStorage })

      const mockInlineCommandInputView = {
        setVisible: vi.fn(),
        clearInput: vi.fn(),
        setPlayerPosition: vi.fn(),
        setKeyGate: vi.fn(),
        destroy: vi.fn(),
      }

      Object.assign(scene, {
        session,
        inlineCommandInputView: mockInlineCommandInputView,
      })
      scene.setCommandTypingMode('enter-sticky')
      session.enterCommandMode()
      expect(session.inputMode).toBe('command')

      const submitCommandSpy = vi.spyOn(session, 'submitCommand')

      const onSubmit = (rawText: string) => {
        if (rawText.trim().length === 0) {
          session.enterMovementMode()
          mockInlineCommandInputView.setVisible(false)
          return
        }
        session.submitCommand(rawText)
        mockInlineCommandInputView.setVisible(false)
      }

      onSubmit('   ')
      expect(session.inputMode).toBe('movement')
      expect(mockInlineCommandInputView.setVisible).toHaveBeenCalledWith(false)
      expect(submitCommandSpy).not.toHaveBeenCalled()
    })
  })

  describe('hybrid typing mode', () => {
    const key = (name: string, repeat = false) =>
      ({ key: name, repeat, preventDefault: vi.fn() }) as unknown as KeyboardEvent

    it('opens the prompt with Shift and closes it on Shift release', () => {
      const { scene, session, mockInlineCommandInputView, handleKeyDown, handleKeyUp } = setupScene()
      scene.setCommandTypingMode('hybrid')

      handleKeyDown(key('Shift'))
      expect(session.inputMode).toBe('command')
      expect((scene as any).enteredByShift).toBe(true)

      handleKeyUp(key('Shift'))
      expect(session.inputMode).toBe('movement')
      expect(mockInlineCommandInputView.setVisible).toHaveBeenLastCalledWith(false)
    })

    it('opens the prompt with Enter and ignores Shift release', () => {
      const { scene, session, mockInlineCommandInputView, handleKeyDown, handleKeyUp } = setupScene()
      scene.setCommandTypingMode('hybrid')

      handleKeyDown(key('Enter'))
      expect(session.inputMode).toBe('command')
      expect((scene as any).enteredByShift).toBe(false)

      handleKeyUp(key('Shift'))
      expect(session.inputMode).toBe('command')
      expect(mockInlineCommandInputView.clearInput).not.toHaveBeenCalled()
    })

    it('does not treat an Enter-opened prompt as Shift-opened after a Shift-opened one was submitted', () => {
      const { scene, session, handleKeyDown, handleKeyUp } = setupScene()
      scene.setCommandTypingMode('hybrid')

      handleKeyDown(key('Shift'))
      session.enterMovementMode() // submitted with Enter while Shift is still held
      handleKeyUp(key('Shift'))
      expect((scene as any).enteredByShift).toBe(false)

      handleKeyDown(key('Enter'))
      handleKeyUp(key('Shift'))
      expect(session.inputMode).toBe('command')
    })
  })

  describe('hold-shift typing mode', () => {
    it('ignores Enter in movement mode', () => {
      const { scene, session, handleKeyDown } = setupScene()
      scene.setCommandTypingMode('hold-shift')
      handleKeyDown({ key: 'Enter', repeat: false, preventDefault: vi.fn() } as unknown as KeyboardEvent)
      expect(session.inputMode).toBe('movement')
    })
  })

  describe('command editor overlay integration (F1)', () => {
    it('toggles command editor when F1 is pressed', () => {
      const { scene, mockCommandEditor, handleKeyDown } = setupScene()
      const toggleSpy = vi.spyOn(scene, 'toggleCommandEditor')

      const preventDefault = vi.fn()
      const result = handleKeyDown({
        key: 'F1',
        repeat: false,
        preventDefault,
      } as unknown as KeyboardEvent)

      expect(preventDefault).toHaveBeenCalled()
      expect(toggleSpy).toHaveBeenCalled()
      expect(mockCommandEditor.toggle).toHaveBeenCalled()
      expect(result).toBe(false)
    })

    it('initializes with openCommandEditor flag from init data', () => {
      const scene = new GameScene()
      scene.init({ openCommandEditor: true })
      expect((scene as any).initialOpenCommandEditor).toBe(true)
    })
  })

  describe('recorded commands (8, 9, 0)', () => {
    it('hides recorded command slot hotkeys and recording in-game by default', () => {
      const { scene, session, handleKeyDown, handleKeyUp, delayedCalls } = setupScene()
      session.getWorldState().currentRoomId = 'storage'
      session.submitCommand('acc dagger guard_a')
      session.setCommandSlot(8, 'acc dagger $mouse')
      const startSpy = vi.spyOn((scene as any).macroIndicatorView, 'startHoldProgress')
      const submitCommand = vi.spyOn(session, 'submitCommand')

      handleKeyDown({
        key: '8',
        repeat: false,
        preventDefault: vi.fn(),
      } as unknown as KeyboardEvent)
      handleKeyUp({ key: '8' } as unknown as KeyboardEvent)

      expect(scene.isRecordedCommandsAllowed()).toBe(false)
      expect(startSpy).not.toHaveBeenCalled()
      expect(delayedCalls).toHaveLength(0)
      expect(submitCommand).not.toHaveBeenCalled()
      expect(session.getCommandSlot(8)).toBe('acc dagger $mouse')
      expect(session.getWorldState().commandHistory).not.toContain('acc dagger $mouse')
    })

    it('does not execute a recorded slot before Tutorial3 even when enabled', () => {
      const { session, handleKeyDown, handleKeyUp, delayedCalls } = setupScene({ allowRecordedCommands: true })
      session.getWorldState().currentRoomId = 'tutorial2'
      session.setCommandSlot(8, 'acc dagger guard_a')
      const submitCommand = vi.spyOn(session, 'submitCommand')

      handleKeyDown({
        key: '8',
        repeat: false,
        preventDefault: vi.fn(),
      } as unknown as KeyboardEvent)
      handleKeyUp({ key: '8' } as unknown as KeyboardEvent)

      expect(delayedCalls).toHaveLength(0)
      expect(submitCommand).not.toHaveBeenCalled()
      expect(session.getWorldState().commandHistory).not.toContain('acc dagger guard_a')
    })

    it('records last command when held for the hold duration in movement mode when enabled', () => {
      const { scene, session, handleKeyDown, handleKeyUp, delayedCalls } = setupScene({ allowRecordedCommands: true })
      session.submitCommand('acc dagger guard_a')

      const startSpy = vi.spyOn((scene as any).macroIndicatorView, 'startHoldProgress')
      const preventDefault = vi.fn()
      handleKeyDown({
        key: '8',
        repeat: false,
        preventDefault,
      } as unknown as KeyboardEvent)

      expect(preventDefault).toHaveBeenCalled()
      expect(startSpy).toHaveBeenCalledWith(8, expect.any(Number), expect.any(Number))
      expect(delayedCalls.length).toBe(1)

      // Hold duration passes -> trigger hold callback
      delayedCalls[0].callback()
      expect(session.getCommandSlot(8)).toBe('acc dagger guard_a')

      // Key release after hold does not execute command
      const historyLength = session.getWorldState().commandHistory.length
      handleKeyUp({ key: '8' } as unknown as KeyboardEvent)
      expect(session.getWorldState().commandHistory.length).toBe(historyLength)
      expect(session.inputMode).toBe('movement')
    })

    it('taps slot key (releases before hold duration) to execute command directly in movement mode when enabled', () => {
      const { scene, session, handleKeyDown, handleKeyUp, delayedCalls } = setupScene({ allowRecordedCommands: true })
      session.setCommandSlot(8, 'acc dagger $mouse')

      const cancelSpy = vi.spyOn((scene as any).macroIndicatorView, 'cancelHoldProgress')
      const preventDefault = vi.fn()
      handleKeyDown({
        key: '8',
        repeat: false,
        preventDefault,
      } as unknown as KeyboardEvent)

      expect(preventDefault).toHaveBeenCalled()
      expect(delayedCalls.length).toBe(1)
      expect(session.inputMode).toBe('movement')

      // Released before hold timer finishes
      handleKeyUp({ key: '8' } as unknown as KeyboardEvent)
      expect(cancelSpy).toHaveBeenCalled()
      expect(delayedCalls.length).toBe(0) // Timer removed
      expect(session.getWorldState().commandHistory).toContain('acc dagger $mouse')
      expect(session.inputMode).toBe('movement')
    })

    it('taps an empty slot key without executing or changing input mode when enabled', () => {
      const { scene, session, handleKeyDown, handleKeyUp, delayedCalls } = setupScene({ allowRecordedCommands: true })
      const cancelSpy = vi.spyOn((scene as any).macroIndicatorView, 'cancelHoldProgress')

      const preventDefault = vi.fn()
      handleKeyDown({
        key: '9',
        repeat: false,
        preventDefault,
      } as unknown as KeyboardEvent)

      expect(session.inputMode).toBe('movement')
      handleKeyUp({ key: '9' } as unknown as KeyboardEvent)
      expect(cancelSpy).toHaveBeenCalled()
      expect(delayedCalls.length).toBe(0)
      expect(session.inputMode).toBe('movement')
    })

    it('advances tutorial3 slot guidance only after recording there and then executing a slot when enabled', () => {
      const { scene, session, handleKeyDown, handleKeyUp, delayedCalls } = setupScene({ allowRecordedCommands: true })
      session.getWorldState().currentRoomId = 'tutorial3'
      session.submitCommand('acc dagger hacker')
      session.setCommandSlot(8, 'acc dagger hacker')

      handleKeyDown({
        key: '8',
        repeat: false,
        preventDefault: vi.fn(),
      } as unknown as KeyboardEvent)
      handleKeyUp({ key: '8' } as unknown as KeyboardEvent)
      expect((scene as any).tutorial3ExecutedSlot).toBeUndefined()

      handleKeyDown({
        key: '9',
        repeat: false,
        preventDefault: vi.fn(),
      } as unknown as KeyboardEvent)
      delayedCalls[0].callback()
      expect((scene as any).tutorial3RecordedSlot).toBe(9)
      handleKeyUp({ key: '9' } as unknown as KeyboardEvent)
      expect((scene as any).tutorial3ExecutedSlot).toBeUndefined()

      handleKeyDown({
        key: '9',
        repeat: false,
        preventDefault: vi.fn(),
      } as unknown as KeyboardEvent)
      handleKeyUp({ key: '9' } as unknown as KeyboardEvent)
      expect((scene as any).tutorial3ExecutedSlot).toBe(9)
    })

    it('cancels hold progress when opening pause menu while holding slot key', () => {
      const { scene, handleKeyDown } = setupScene({ allowRecordedCommands: true })
      Object.assign((scene as any).scene, {
        isActive: vi.fn(() => false),
        launch: vi.fn(),
        pause: vi.fn(),
      })
      const cancelSpy = vi.spyOn((scene as any).macroIndicatorView, 'cancelHoldProgress')

      handleKeyDown({
        key: '0',
        repeat: false,
        preventDefault: vi.fn(),
      } as unknown as KeyboardEvent)

      scene.openPause()
      expect(cancelSpy).toHaveBeenCalled()
    })

    it('closes the death help pop-up when the pause menu opens', () => {
      const { scene, session } = setupScene()
      Object.assign(scene, { scene: { isActive: () => false, launch: vi.fn(), pause: vi.fn() } })
      const dismiss = vi.spyOn((scene as any).deathHelp, 'dismiss')

      scene.openPause()
      expect(dismiss).toHaveBeenCalledWith(session.getWorldState().currentRoomId)
    })

    it('cancels hold progress on blur while holding slot key', () => {
      const { scene, handleKeyDown } = setupScene({ allowRecordedCommands: true })
      const cancelSpy = vi.spyOn((scene as any).macroIndicatorView, 'cancelHoldProgress')

      handleKeyDown({
        key: '8',
        repeat: false,
        preventDefault: vi.fn(),
      } as unknown as KeyboardEvent)

      ;(scene as any).handleBlur()
      expect(cancelSpy).toHaveBeenCalled()
    })

    it('cancels hold progress on game over outcome while holding slot key', () => {
      const { scene, session, handleKeyDown } = setupScene({ allowRecordedCommands: true })
      const cancelSpy = vi.spyOn((scene as any).macroIndicatorView, 'cancelHoldProgress')

      handleKeyDown({
        key: '8',
        repeat: false,
        preventDefault: vi.fn(),
      } as unknown as KeyboardEvent)

      session.getWorldState().outcome = 'game-over'
      scene.update(0, 16)
      expect(cancelSpy).toHaveBeenCalled()
    })

    it('notifies glitchView and roomView of the active input mode and acc preview', () => {
      const { scene, session, handleKeyDown, mockInlineCommandInputView } = setupScene()
      const glitchView = scene.getGlitchView()
      const setModeSpy = vi.spyOn(glitchView, 'setMode')
      const roomViewUpdateSpy = vi.spyOn((scene as unknown as { roomView: { update: (...args: unknown[]) => void } }).roomView, 'update')

      scene.update(0, 16)
      expect(roomViewUpdateSpy).toHaveBeenLastCalledWith(
        expect.anything(),
        expect.any(Function),
        16,
        'movement',
        EMPTY_ACC_PREVIEW,
      )

      handleKeyDown({
        key: 'Shift',
        repeat: false,
        preventDefault: vi.fn(),
      } as unknown as KeyboardEvent)

      expect(session.inputMode).toBe('command')
      expect(setModeSpy).toHaveBeenCalledWith('command')

      mockInlineCommandInputView.getValue.mockReturnValue('acc dagger')
      scene.update(0, 16)
      expect(setModeSpy).toHaveBeenCalledWith('command')
      expect(roomViewUpdateSpy).toHaveBeenLastCalledWith(
        expect.anything(),
        expect.any(Function),
        16,
        'command',
        resolveAccPreview(session.getWorldState(), 'acc dagger'),
      )
    })

    it('exposes uiCamera and isolates camera layers when cameras are configured', () => {
      const { scene } = setupScene()
      expect(scene.getUiCamera()).toBeUndefined()

      const mainCamera = {
        id: 1,
        ignore: vi.fn((obj: { cameraFilter: number }) => { obj.cameraFilter |= 1 }),
      }
      const uiCamera = {
        id: 2,
        ignore: vi.fn((obj: { cameraFilter: number }) => { obj.cameraFilter |= 2 }),
      }
      const hudRoot = { cameraFilter: 0 }
      const mockHud = {
        getRoot: vi.fn(() => hudRoot),
      }
      const worldSprite = { cameraFilter: 0 }
      const nameLabel = { cameraFilter: 0 }
      const mockRoomView = {
        getOverlayElements: vi.fn(() => [nameLabel]),
      }

      Object.assign(scene, {
        cameras: {
          main: mainCamera,
          add: vi.fn(() => uiCamera),
        },
        uiCamera,
        hud: mockHud,
        roomView: mockRoomView,
        children: {
          getChildren: vi.fn(() => [worldSprite, hudRoot, nameLabel]),
        },
      })

      expect(scene.getUiCamera()).toBe(uiCamera)

      const configureCameraFilters = (scene as unknown as { configureCameraFilters: () => void }).configureCameraFilters.bind(scene)
      configureCameraFilters()

      expect(mainCamera.ignore).toHaveBeenCalledWith(hudRoot)
      expect(mainCamera.ignore).toHaveBeenCalledWith(nameLabel)
      expect(uiCamera.ignore).toHaveBeenCalledWith(worldSprite)
    })

    it('blocks gameplay, pause, and command keys during death sequence and activates game-over menu afterward', () => {
      const { scene, session, handleKeyDown } = setupScene()
      const worldState = session.getWorldState()
      const player = worldState.worldObjects.find((o) => o.metadata.role === 'player')!
      ;(player.state as { alive: boolean }).alive = false
      worldState.outcome = 'game-over'

      const mockOutcomePanel = {
        menuActive: false,
        update: vi.fn((state: { outcome: string }, showGameOver = true) => {
          mockOutcomePanel.menuActive = state.outcome === 'game-over' && showGameOver
        }),
      }
      Object.assign(scene, { outcomePanel: mockOutcomePanel })

      const openPause = vi.spyOn(scene, 'openPause').mockImplementation(() => {})
      const enterCommandMode = vi.spyOn(session, 'enterCommandMode')
      const attack = vi.spyOn(session, 'attack')
      const keyDown = vi.spyOn(session, 'keyDown')

      scene.update(0, 16)
      expect(mockOutcomePanel.menuActive).toBe(false)

      for (const key of [' ', 'p', 'Shift', 'Enter', 'j', 'w']) {
        const result = handleKeyDown({ key, repeat: false, preventDefault: vi.fn() } as unknown as KeyboardEvent)
        expect(result).toBe(false)
      }
      expect(openPause).not.toHaveBeenCalled()
      expect(enterCommandMode).not.toHaveBeenCalled()
      expect(attack).not.toHaveBeenCalled()
      expect(keyDown).not.toHaveBeenCalled()

      scene.update(0, PLAYER_DEATH_DURATION_MS)
      expect(mockOutcomePanel.menuActive).toBe(true)
    })

    it('hides the mouse cursor during gameplay and shows it for pause, outcome, and command editor UI', () => {
      const { scene, session, mockCommandEditor } = setupScene()
      const setDefaultCursor = vi.fn()
      const mockOutcomePanel = {
        menuActive: false,
        update: vi.fn((state: { outcome: string }, showGameOver = true) => {
          mockOutcomePanel.menuActive = state.outcome === 'game-over' && showGameOver
        }),
      }
      let editorOpen = false
      mockCommandEditor.isOpen.mockImplementation(() => editorOpen)
      mockCommandEditor.open.mockImplementation(() => { editorOpen = true })
      mockCommandEditor.close.mockImplementation(() => { editorOpen = false })
      Object.assign(scene, {
        input: { setDefaultCursor },
        outcomePanel: mockOutcomePanel,
        scene: {
          key: 'game',
          isActive: vi.fn(() => false),
          launch: vi.fn(),
          pause: vi.fn(),
          resume: vi.fn(),
        },
      })

      scene.update(0, 16)
      expect(setDefaultCursor).toHaveBeenLastCalledWith('none')

      scene.openPause()
      expect(setDefaultCursor).toHaveBeenLastCalledWith('')

      scene.resumeFromPause()
      expect(setDefaultCursor).toHaveBeenLastCalledWith('none')

      scene.openCommandEditor()
      expect(setDefaultCursor).toHaveBeenLastCalledWith('')

      scene.closeCommandEditor()
      expect(setDefaultCursor).toHaveBeenLastCalledWith('none')

      const worldState = session.getWorldState()
      const player = worldState.worldObjects.find((o) => o.metadata.role === 'player')!
      ;(player.state as { alive: boolean }).alive = false
      worldState.outcome = 'game-over'
      scene.update(0, 16)
      expect(mockOutcomePanel.menuActive).toBe(false)
      expect(setDefaultCursor).toHaveBeenLastCalledWith('none')

      scene.update(0, PLAYER_DEATH_DURATION_MS)
      expect(mockOutcomePanel.menuActive).toBe(true)
      expect(setDefaultCursor).toHaveBeenLastCalledWith('')

      mockOutcomePanel.menuActive = false
      worldState.outcome = 'congratulations'
      scene.update(0, 16)
      expect(setDefaultCursor).toHaveBeenLastCalledWith('')
    })
  })
})
