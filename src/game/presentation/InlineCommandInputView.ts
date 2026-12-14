import type Phaser from 'phaser'
import { collapseRepeatedCommands } from '../commands/CommandHistory.ts'
import { gameSoundEngine, type SoundPlayer } from './SoundEngine.ts'
import {
  COLOR_DIM,
  PANEL_BG,
  PANEL_BORDER,
  TERMINAL_FONT,
  TEXT_COLOR,
  TYPING_SPEED_MS,
} from './uiTheme.ts'

export type CommandCompletionProvider = (
  rawText: string,
  cursorIndex: number,
) => readonly string[]

export type CommandHistoryProvider = () => readonly string[]

/** Whether changing the draft from `before` to `after` finishes an argument that has its own cue. */
export type ArgumentFinishProbe = (before: string, after: string) => boolean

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
const AUTO_TYPING_SPEED_MS = TYPING_SPEED_MS * 1.5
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
  private finishProbe: ArgumentFinishProbe | undefined

  private container: Phaser.GameObjects.Container | undefined
  private pillBg: Phaser.GameObjects.Rectangle | undefined
  private textObject: Phaser.GameObjects.Text | undefined
  private ghostTextObject: Phaser.GameObjects.Text | undefined
  private afterTextObject: Phaser.GameObjects.Text | undefined
  private cursorBlock: Phaser.GameObjects.Rectangle | undefined
  private cursorGlyph: Phaser.GameObjects.Text | undefined
  private cursorBlinkEvent: Phaser.Time.TimerEvent | undefined
  private autoTypeEvent: Phaser.Time.TimerEvent | undefined

  private value = ''
  private currentGhostSuffix = ''
  private cursorIndex = 0
  private historyIndex: number | undefined
  private historyDraft = ''
  private cursorVisible = true
  private visible = false
  private playerX = 960
  private playerY = 540
  private charWidth = 13
  private readonly sound: SoundPlayer

  constructor(sound: SoundPlayer = gameSoundEngine) {
    this.sound = sound
  }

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

    this.ghostTextObject = scene.add
      .text(LEFT_ANCHOR_X + PADDING_H, 0, '', {
        fontFamily: FONT_FAMILY,
        fontSize: FONT_SIZE,
        color: COLOR_DIM,
      })
      .setOrigin(0, 0.5)

    this.afterTextObject = scene.add
      .text(LEFT_ANCHOR_X + PADDING_H, 0, '', {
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

    this.container.add([
      this.pillBg,
      this.textObject,
      this.ghostTextObject,
      this.afterTextObject,
      this.cursorBlock,
      this.cursorGlyph,
    ])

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

  /** Typing and completion stay silent when the probe reports a finished argument. */
  setArgumentFinishProbe(probe: ArgumentFinishProbe): void {
    this.finishProbe = probe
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
    this.ghostTextObject = undefined
    this.afterTextObject = undefined
    this.cursorBlock = undefined
    this.cursorGlyph = undefined

    this.scene = undefined
    this.onSubmit = undefined
    this.completionProvider = undefined
    this.historyProvider = undefined
    this.keyGate = undefined
    this.finishProbe = undefined
    this.value = ''
    this.currentGhostSuffix = ''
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
      this.completeCurrentToken()
      return
    }

    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault()
      this.navigateHistory(event.key === 'ArrowUp' ? -1 : 1)
      return
    }

    const characters = Array.from(this.value)

    if (event.key === 'Backspace') {
      event.preventDefault()
      if (this.cursorIndex > 0) {
        this.resetHistoryNavigation()
        if (event.ctrlKey || event.metaKey) {
          let deleteStart = this.cursorIndex
          while (deleteStart > 0 && /\s/.test(characters[deleteStart - 1])) {
            deleteStart -= 1
          }
          while (deleteStart > 0 && !/\s/.test(characters[deleteStart - 1])) {
            deleteStart -= 1
          }
          characters.splice(deleteStart, this.cursorIndex - deleteStart)
          this.cursorIndex = deleteStart
        } else {
          characters.splice(this.cursorIndex - 1, 1)
          this.cursorIndex -= 1
        }
        this.value = characters.join('')
        this.cursorVisible = true
        this.render()
        this.sound.play('keyBackspace')
      }
      return
    }

    if (event.key === 'Delete') {
      event.preventDefault()
      if (this.cursorIndex < characters.length) {
        this.resetHistoryNavigation()
        characters.splice(this.cursorIndex, 1)
        this.value = characters.join('')
        this.cursorVisible = true
        this.render()
        this.sound.play('keyBackspace')
      }
      return
    }

    if (event.key === 'ArrowLeft') {
      event.preventDefault()
      this.cursorIndex = Math.max(0, this.cursorIndex - 1)
      this.cursorVisible = true
      this.render()
      return
    }

    if (event.key === 'ArrowRight') {
      event.preventDefault()
      this.cursorIndex = Math.min(characters.length, this.cursorIndex + 1)
      this.cursorVisible = true
      this.render()
      return
    }

    if (event.key === 'Home') {
      event.preventDefault()
      this.cursorIndex = 0
      this.cursorVisible = true
      this.render()
      return
    }

    if (event.key === 'End') {
      event.preventDefault()
      this.cursorIndex = characters.length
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
      this.resetHistoryNavigation()
      const char = event.shiftKey && /^[a-zA-Z]$/.test(event.key)
        ? event.key.toLowerCase()
        : event.key
      const before = this.value
      characters.splice(this.cursorIndex, 0, char)
      this.cursorIndex += 1
      this.value = characters.join('')
      this.cursorVisible = true
      this.render()
      this.playTypingSound(before)
    }
  }

  private playTypingSound(before: string): void {
    if (!this.finishProbe?.(before, this.value)) {
      this.sound.play('keyType')
    }
  }

  submit(): void {
    this.clearAutoType()
    const textToSubmit = this.value
    this.value = ''
    this.cursorIndex = 0
    this.historyIndex = undefined
    this.historyDraft = ''
    this.render()
    this.onSubmit?.(textToSubmit)
  }

  private startAutoType(command: string): void {
    this.clearAutoType()
    if (!command || !this.scene?.time?.addEvent) {
      return
    }
    let charIndex = 0
    this.autoTypeEvent = this.scene.time.addEvent({
      delay: AUTO_TYPING_SPEED_MS,
      repeat: command.length - 1,
      callback: () => {
        charIndex += 1
        this.value = command.slice(0, charIndex)
        this.cursorIndex = charIndex
        this.cursorVisible = true
        this.render()
        this.sound.play('keyType')
        if (charIndex === command.length) {
          this.autoTypeEvent = undefined
        }
      },
    })
  }

  private clearAutoType(): void {
    this.autoTypeEvent?.remove()
    this.autoTypeEvent = undefined
  }

  private navigateHistory(direction: -1 | 1): void {
    const history = collapseRepeatedCommands(this.historyProvider?.() ?? [])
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

  private resolveTokenCompletion():
    | {
      tokenStart: number
      tokenEnd: number
      prefix: string
      completedToken: string
      isUniqueMatch: boolean
    }
    | undefined {
    if (!this.completionProvider) {
      return undefined
    }

    const characters = Array.from(this.value)
    let tokenStart = this.cursorIndex
    while (tokenStart > 0 && !/\s/.test(characters[tokenStart - 1])) {
      tokenStart -= 1
    }

    let tokenEnd = this.cursorIndex
    while (tokenEnd < characters.length && !/\s/.test(characters[tokenEnd])) {
      tokenEnd += 1
    }

    const prefix = characters.slice(tokenStart, this.cursorIndex).join('')
    const candidates = this.completionProvider(this.value, this.cursorIndex)
    const matches = [
      ...new Set(
        candidates.filter((candidate) => candidate.toLowerCase().startsWith(prefix.toLowerCase())),
      ),
    ]
    if (matches.length === 0) {
      return undefined
    }

    const commonPrefix = this.getCommonPrefix(matches)
    if (matches.length > 1 && commonPrefix.length <= prefix.length) {
      return undefined
    }

    return {
      tokenStart,
      tokenEnd,
      prefix,
      completedToken: matches.length === 1 ? matches[0] : commonPrefix,
      isUniqueMatch: matches.length === 1,
    }
  }

  private getGhostCompletionSuffix(): string {
    const completion = this.resolveTokenCompletion()
    if (!completion || this.cursorIndex < completion.tokenEnd) {
      return ''
    }
    const prefixLength = Array.from(completion.prefix).length
    return Array.from(completion.completedToken).slice(prefixLength).join('')
  }

  private completeCurrentToken(): void {
    const completion = this.resolveTokenCompletion()
    if (!completion) {
      return
    }

    const characters = Array.from(this.value)
    const shouldAddSpace =
      completion.isUniqueMatch && completion.tokenEnd === characters.length
    const replacement = shouldAddSpace
      ? `${completion.completedToken} `
      : completion.completedToken
    characters.splice(
      completion.tokenStart,
      completion.tokenEnd - completion.tokenStart,
      ...Array.from(replacement),
    )
    const completedValue = characters.join('')
    const before = this.value
    this.value = completedValue
    this.cursorIndex = completion.tokenStart + Array.from(replacement).length
    this.cursorVisible = true
    this.render()
    if (completedValue !== before) {
      this.playTypingSound(before)
    }
  }

  private getCommonPrefix(values: readonly string[]): string {
    let prefix = values[0] ?? ''
    for (const value of values.slice(1)) {
      let index = 0
      while (
        index < prefix.length &&
        index < value.length &&
        prefix[index].toLowerCase() === value[index].toLowerCase()
      ) {
        index += 1
      }
      prefix = prefix.slice(0, index)
    }
    return prefix
  }

  private updateCursorVisibility(): void {
    const show = this.visible && this.cursorVisible
    this.cursorBlock?.setVisible(show)
    const hasCharUnderCursor =
      this.currentGhostSuffix.length > 0 || this.cursorIndex < Array.from(this.value).length
    this.cursorGlyph?.setVisible(show && hasCharUnderCursor)
  }

  private render(): void {
    if (
      !this.textObject ||
      !this.ghostTextObject ||
      !this.afterTextObject ||
      !this.pillBg ||
      !this.cursorBlock ||
      !this.cursorGlyph
    ) {
      return
    }

    const characters = Array.from(this.value)
    const ghostSuffix = this.getGhostCompletionSuffix()
    this.currentGhostSuffix = ghostSuffix
    const beforeCursor = characters.slice(0, this.cursorIndex).join('')
    const afterCursor = characters.slice(this.cursorIndex).join('')
    const splitAtCursor = ghostSuffix.length > 0 && afterCursor.length > 0

    this.textObject.setText(`${PROMPT}${splitAtCursor ? beforeCursor : this.value}`)
    this.ghostTextObject.setText(ghostSuffix).setVisible(this.visible && ghostSuffix.length > 0)
    this.afterTextObject
      .setText(splitAtCursor ? afterCursor : '')
      .setVisible(this.visible && splitAtCursor)

    const startX = LEFT_ANCHOR_X + PADDING_H
    this.textObject.setPosition(startX, 0)

    const cursorCharPos = Array.from(PROMPT).length + this.cursorIndex
    const cursorX = startX + cursorCharPos * this.charWidth

    this.ghostTextObject.setPosition(cursorX, 0)
    this.afterTextObject.setPosition(
      cursorX + Array.from(ghostSuffix).length * this.charWidth,
      0,
    )

    const combinedWidth =
      this.textObject.width +
      (ghostSuffix.length > 0 ? this.ghostTextObject.width : 0) +
      (splitAtCursor ? this.afterTextObject.width : 0)
    const textWidth = Math.max(10, combinedWidth)
    const totalWidth = Math.max(PILL_MIN_WIDTH, textWidth + PADDING_H * 2)
    const totalHeight = FONT_SIZE + PADDING_V * 2

    this.pillBg.setSize(totalWidth, totalHeight)

    this.cursorBlock.setPosition(cursorX, 0).setSize(this.charWidth, FONT_SIZE)
    this.cursorGlyph.setPosition(cursorX, 0)

    const charUnderCursor =
      Array.from(ghostSuffix)[0] ?? characters[this.cursorIndex] ?? ''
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

