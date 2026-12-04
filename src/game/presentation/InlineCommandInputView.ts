import type Phaser from 'phaser'
import {
  completeCommandAtCursor,
  deleteWordAfterCursor,
  deleteWordBeforeCursor,
  moveCursorByWordEnd,
  planCompletionAnimation,
  type CommandCompletionProvider,
  type CompletionTrigger,
  type EditResult,
} from './commandInputEditing.ts'
import {
  PANEL_BG,
  PANEL_BORDER,
  TERMINAL_FONT,
  TEXT_COLOR,
  TYPING_SPEED_MS,
} from './uiTheme.ts'

export type { CommandCompletionProvider }

export type CommandHistoryProvider = () => readonly string[]

const FONT_FAMILY = TERMINAL_FONT
const FONT_SIZE = 16
const CURSOR_COLOR = 0xd6d6d6
const FIELD_COLOR = '#101010'
const CURSOR_BLINK_MS = 500
const PADDING_H = 12
const PADDING_V = 6
const PILL_MIN_WIDTH = 120
const LEFT_ANCHOR_X = -PILL_MIN_WIDTH / 2
const PROMPT = '$ '
const AUTO_OPEN_COMMAND = 'acc '
const OFFSET_Y = 90
const VIEW_DEPTH = 20
const SHIFT_DIGIT_MAP: Record<string, string> = {
  ')': '0',
  '!': '1',
  '@': '2',
  '#': '3',
  '$': '4',
  '%': '5',
  '^': '6',
  '&': '7',
  '*': '8',
  '(': '9',
}

export function resolveTypedCharacter(event: KeyboardEvent): string {
  if (!event.shiftKey) {
    return event.key
  }

  if (event.code) {
    const digitMatch = /^(?:Digit|Numpad)([0-9])$/.exec(event.code)
    if (digitMatch) {
      return digitMatch[1]
    }
  }

  if (event.key in SHIFT_DIGIT_MAP) {
    return SHIFT_DIGIT_MAP[event.key]
  }

  return event.key.toLowerCase()
}

export class InlineCommandInputView {
  private scene: Phaser.Scene | undefined
  private onSubmit: ((rawText: string) => void) | undefined
  private completionProvider: CommandCompletionProvider | undefined
  private historyProvider: CommandHistoryProvider | undefined
  private keyGate: ((event: KeyboardEvent) => boolean) | undefined

  private container: Phaser.GameObjects.Container | undefined
  private pillBg: Phaser.GameObjects.Rectangle | undefined
  private textObject: Phaser.GameObjects.Text | undefined
  private cursorBlock: Phaser.GameObjects.Rectangle | undefined
  private cursorGlyph: Phaser.GameObjects.Text | undefined
  private cursorBlinkEvent: Phaser.Time.TimerEvent | undefined
  private autoTypeEvent: Phaser.Time.TimerEvent | undefined
  private pendingCompletionTarget: EditResult | undefined

  private value = ''
  private cursorIndex = 0
  private historyIndex: number | undefined
  private historyDraft = ''
  private cursorVisible = true
  private visible = false
  private playerX = 960
  private playerY = 540
  private charWidth = 13

  mount(
    scene: Phaser.Scene,
    onSubmit: (rawText: string) => void,
    completionProvider?: CommandCompletionProvider,
    historyProvider?: CommandHistoryProvider,
  ): void {
    this.destroy()
    this.scene = scene
    this.onSubmit = onSubmit
    this.completionProvider = completionProvider
    this.historyProvider = historyProvider

    this.charWidth = this.measureCharacterWidth()

    this.container = scene.add.container(this.playerX, this.playerY + OFFSET_Y).setDepth(VIEW_DEPTH).setVisible(false)

    this.pillBg = scene.add
      .rectangle(LEFT_ANCHOR_X, 0, PILL_MIN_WIDTH, FONT_SIZE + PADDING_V * 2, PANEL_BG, 0.92)
      .setStrokeStyle(2, PANEL_BORDER)
      .setOrigin(0, 0.5)

    this.textObject = scene.add
      .text(LEFT_ANCHOR_X + PADDING_H, 0, PROMPT, {
        fontFamily: FONT_FAMILY,
        fontSize: FONT_SIZE,
        color: TEXT_COLOR,
      })
      .setOrigin(0, 0.5)

    this.cursorBlock = scene.add
      .rectangle(LEFT_ANCHOR_X + PADDING_H, 0, this.charWidth, FONT_SIZE, CURSOR_COLOR)
      .setOrigin(0, 0.5)

    this.cursorGlyph = scene.add
      .text(LEFT_ANCHOR_X + PADDING_H, 0, '', {
        fontFamily: FONT_FAMILY,
        fontSize: FONT_SIZE,
        color: FIELD_COLOR,
      })
      .setOrigin(0, 0.5)

    this.container.add([this.pillBg, this.textObject, this.cursorBlock, this.cursorGlyph])

    const keyboard = scene.input.keyboard
    if (keyboard) {
      keyboard.on('keydown', this.handleKeyboardEvent)
    }

    this.cursorBlinkEvent = scene.time.addEvent({
      delay: CURSOR_BLINK_MS,
      loop: true,
      callback: () => {
        this.cursorVisible = !this.cursorVisible
        this.updateCursorVisibility()
      },
    })

    this.render()
  }

  setVisible(visible: boolean): void {
    if (this.visible === visible) {
      return
    }
    this.visible = visible
    this.container?.setVisible(visible)
    if (!visible) {
      this.clearInput()
    } else {
      this.cursorVisible = true
      this.render()
      this.startAutoType(AUTO_OPEN_COMMAND)
    }
  }

  clearInput(): void {
    this.clearAutoType()
    this.value = ''
    this.cursorIndex = 0
    this.historyIndex = undefined
    this.historyDraft = ''
    this.cursorVisible = true
    this.render()
  }

  setValue(text: string): void {
    this.clearAutoType()
    this.value = text
    this.cursorIndex = Array.from(text).length
    this.historyIndex = undefined
    this.historyDraft = ''
    this.cursorVisible = true
    this.render()
  }

  getValue(): string {
    return this.value
  }

  setPlayerPosition(x: number, y: number): void {
    this.playerX = x
    this.playerY = y
    this.container?.setPosition(x, y + OFFSET_Y)
  }

  setKeyGate(gate: (event: KeyboardEvent) => boolean): void {
    this.keyGate = gate
  }

  destroy(): void {
    this.clearAutoType()
    this.scene?.input.keyboard?.off('keydown', this.handleKeyboardEvent)
    this.cursorBlinkEvent?.remove()
    this.cursorBlinkEvent = undefined

    this.container?.destroy(true)
    this.container = undefined
    this.pillBg = undefined
    this.textObject = undefined
    this.cursorBlock = undefined
    this.cursorGlyph = undefined

    this.scene = undefined
    this.onSubmit = undefined
    this.completionProvider = undefined
    this.historyProvider = undefined
    this.keyGate = undefined
    this.value = ''
    this.cursorIndex = 0
    this.historyIndex = undefined
    this.historyDraft = ''
    this.visible = false
  }

  private readonly handleKeyboardEvent = (event: KeyboardEvent): void => {
    if (this.keyGate && !this.keyGate(event)) {
      return
    }

    if (!this.visible) {
      return
    }

    if (event.key === 'Enter') {
      event.preventDefault()
      this.submit()
      return
    }

    if (event.key === 'Tab') {
      event.preventDefault()
      this.flushCompletionOrClearAutoType()
      this.completeCurrentToken('tab')
      return
    }

    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault()
      this.clearAutoType()
      this.navigateHistory(event.key === 'ArrowUp' ? -1 : 1)
      return
    }

    if (event.key === 'Backspace') {
      event.preventDefault()
      this.clearAutoType()
      if (this.cursorIndex > 0) {
        this.resetHistoryNavigation()
        const next = deleteWordBeforeCursor(this.value, this.cursorIndex)
        this.value = next.value
        this.cursorIndex = next.cursorIndex
        this.cursorVisible = true
        this.render()
      }
      return
    }

    if (event.key === 'Delete') {
      event.preventDefault()
      this.flushCompletionOrClearAutoType()
      const currentChars = Array.from(this.value)
      if (this.cursorIndex < currentChars.length) {
        this.resetHistoryNavigation()
        const next = deleteWordAfterCursor(this.value, this.cursorIndex)
        this.value = next.value
        this.cursorIndex = next.cursorIndex
        this.cursorVisible = true
        this.render()
      }
      return
    }

    if (event.key === 'ArrowLeft') {
      event.preventDefault()
      this.flushCompletionOrClearAutoType()
      this.cursorIndex = moveCursorByWordEnd(this.value, this.cursorIndex, -1)
      this.cursorVisible = true
      this.render()
      return
    }

    if (event.key === 'ArrowRight') {
      event.preventDefault()
      this.flushCompletionOrClearAutoType()
      this.cursorIndex = moveCursorByWordEnd(this.value, this.cursorIndex, 1)
      this.cursorVisible = true
      this.render()
      return
    }

    if (event.key === 'Home') {
      event.preventDefault()
      this.flushCompletionOrClearAutoType()
      this.cursorIndex = 0
      this.cursorVisible = true
      this.render()
      return
    }

    if (event.key === 'End') {
      event.preventDefault()
      this.flushCompletionOrClearAutoType()
      this.cursorIndex = Array.from(this.value).length
      this.cursorVisible = true
      this.render()
      return
    }

    if (
      event.key.length === 1 &&
      /^[\x20-\x7e]$/.test(event.key) &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey
    ) {
      event.preventDefault()
      this.flushCompletionOrClearAutoType()
      this.resetHistoryNavigation()
      const char = event.shiftKey && /^[a-zA-Z]$/.test(event.key)
        ? event.key.toLowerCase()
        : event.key
      const currentChars = Array.from(this.value)
      currentChars.splice(this.cursorIndex, 0, char)
      this.cursorIndex += 1
      this.value = currentChars.join('')
      this.completeCurrentToken('auto')
      this.cursorVisible = true
      this.render()
    }
  }

  submit(): void {
    this.flushCompletionOrClearAutoType()
    const textToSubmit = this.value
    this.value = ''
    this.cursorIndex = 0
    this.historyIndex = undefined
    this.historyDraft = ''
    this.render()
    this.onSubmit?.(textToSubmit)
  }

  private startAutoType(command: string): void {
    if (!command || !this.scene?.time?.addEvent) {
      this.clearAutoType()
      return
    }
    this.startTypingSteps(command.length, (step) => ({
      value: command.slice(0, step),
      cursorIndex: step,
    }))
  }

  private startTypingSteps(
    totalSteps: number,
    stepAt: (step: number) => EditResult,
    completionTarget?: EditResult,
  ): void {
    this.clearAutoType()
    if (totalSteps <= 0) {
      return
    }
    if (!this.scene?.time?.addEvent) {
      const finalState = completionTarget ?? stepAt(totalSteps)
      this.value = finalState.value
      this.cursorIndex = finalState.cursorIndex
      return
    }
    this.pendingCompletionTarget = completionTarget
    let step = 0
    this.autoTypeEvent = this.scene.time.addEvent({
      delay: TYPING_SPEED_MS,
      repeat: totalSteps - 1,
      callback: () => {
        step += 1
        const next = stepAt(step)
        this.value = next.value
        this.cursorIndex = next.cursorIndex
        this.cursorVisible = true
        this.render()
        if (step === totalSteps) {
          this.autoTypeEvent = undefined
          this.pendingCompletionTarget = undefined
        }
      },
    })
  }

  private flushCompletionOrClearAutoType(): void {
    const target = this.pendingCompletionTarget
    this.clearAutoType()
    if (target) {
      this.value = target.value
      this.cursorIndex = target.cursorIndex
    }
  }

  private clearAutoType(): void {
    this.autoTypeEvent?.remove()
    this.autoTypeEvent = undefined
    this.pendingCompletionTarget = undefined
  }

  private navigateHistory(direction: -1 | 1): void {
    const history = this.historyProvider?.() ?? []
    if (history.length === 0) {
      return
    }

    if (this.historyIndex === undefined) {
      if (direction > 0) {
        return
      }
      this.historyDraft = this.value
      this.historyIndex = history.length - 1
    } else {
      const nextIndex = this.historyIndex + direction
      if (nextIndex < 0) {
        return
      }
      if (nextIndex >= history.length) {
        this.historyIndex = undefined
        this.value = this.historyDraft
        this.cursorIndex = Array.from(this.value).length
        this.cursorVisible = true
        this.render()
        return
      }
      this.historyIndex = nextIndex
    }

    this.value = history[this.historyIndex] ?? ''
    this.cursorIndex = Array.from(this.value).length
    this.cursorVisible = true
    this.render()
  }

  private resetHistoryNavigation(): void {
    this.historyIndex = undefined
    this.historyDraft = ''
  }

  private completeCurrentToken(trigger: CompletionTrigger): void {
    if (!this.completionProvider) {
      return
    }
    const completed = completeCommandAtCursor(
      this.value,
      this.cursorIndex,
      this.completionProvider,
      trigger,
    )
    if (!completed) {
      return
    }
    const plan = planCompletionAnimation(
      this.value,
      this.cursorIndex,
      completed.value,
      completed.cursorIndex,
    )
    this.value = plan.initial.value
    this.cursorIndex = plan.initial.cursorIndex
    this.startTypingSteps(plan.totalSteps, plan.stepAt, plan.target)
    if (trigger === 'tab') {
      this.cursorVisible = true
      this.render()
    }
  }

  private updateCursorVisibility(): void {
    const show = this.visible && this.cursorVisible
    this.cursorBlock?.setVisible(show)
    const hasCharUnderCursor = this.cursorIndex < Array.from(this.value).length
    this.cursorGlyph?.setVisible(show && hasCharUnderCursor)
  }

  private render(): void {
    if (!this.textObject || !this.pillBg || !this.cursorBlock || !this.cursorGlyph) {
      return
    }

    const fullLine = `${PROMPT}${this.value}`
    this.textObject.setText(fullLine)

    const textWidth = Math.max(10, this.textObject.width)
    const totalWidth = Math.max(PILL_MIN_WIDTH, textWidth + PADDING_H * 2)
    const totalHeight = FONT_SIZE + PADDING_V * 2

    this.pillBg.setSize(totalWidth, totalHeight)

    const startX = LEFT_ANCHOR_X + PADDING_H
    this.textObject.setPosition(startX, 0)

    const cursorCharPos = Array.from(PROMPT).length + this.cursorIndex
    const cursorX = startX + cursorCharPos * this.charWidth

    this.cursorBlock.setPosition(cursorX, 0).setSize(this.charWidth, FONT_SIZE)
    this.cursorGlyph.setPosition(cursorX, 0)

    const charUnderCursor = Array.from(this.value)[this.cursorIndex] ?? ''
    this.cursorGlyph.setText(charUnderCursor)

    this.updateCursorVisibility()
  }

  getContainer(): Phaser.GameObjects.Container | undefined {
    return this.container
  }

  private measureCharacterWidth(): number {
    if (typeof document === 'undefined') {
      return FONT_SIZE
    }
    const measurementCanvas = document.createElement('canvas')
    const context = measurementCanvas.getContext('2d')
    if (!context) {
      return FONT_SIZE
    }
    context.font = `${FONT_SIZE}px ${FONT_FAMILY}`
    const measuredWidth = context.measureText('M').width
    return measuredWidth > 0 ? measuredWidth : FONT_SIZE
  }
}

