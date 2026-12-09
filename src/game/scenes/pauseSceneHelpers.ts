import type Phaser from 'phaser'
import { COMMAND_TYPING_MODES, SOUND_OPTIONS, type CommandTypingMode } from '../application/gameSettings.ts'
import type { TutorialFeatureUnlocks } from '../content/tutorialRooms.ts'
import {
  focusForMode,
  SETTING_RETURN_FOCUS,
  SETTING_SOUND_START_FOCUS,
  type SettingFocus,
} from './settingsFocus.ts'
import {
  COLOR_DIM,
  COLOR_MUTED,
  COLOR_PROMPT,
  COLOR_WHITE,
  TEXT_COLOR,
  POPUP_DISPLAY_DURATION_MS,
  POPUP_FADE_DURATION_MS,
  TERMINAL_FONT,
  TYPING_SPEED_MS,
} from '../presentation/uiTheme.ts'

export {
  COLOR_DIM,
  COLOR_MUTED,
  COLOR_PROMPT,
  COLOR_WHITE,
  TEXT_COLOR,
  POPUP_DISPLAY_DURATION_MS,
  POPUP_FADE_DURATION_MS,
  TERMINAL_FONT,
  TYPING_SPEED_MS,
}
import {
  offsetDisplayObject,
  SCROLL_SPEED_MS,
  tweenPointScale,
} from '../presentation/uiTransitions.ts'
export { SCROLL_SPEED_MS, scrollTransition } from '../presentation/uiTransitions.ts'
const LEGACY_DIM = '#555555'
const LEGACY_PROMPT = '#888888'

export const PAUSE_DURATION_MS = 150
export const EXECUTION_PAUSE_MS = PAUSE_DURATION_MS
export const SHRINK_MS = 50
export const EXPAND_MS = 75

export interface SubscreenChrome {
  bottomCommandText: Phaser.GameObjects.Text
  returnBtn: Phaser.GameObjects.Text
}

export const CONFIRM_OPTIONS = ['YES', 'NO'] as const
export type ConfirmOption = (typeof CONFIRM_OPTIONS)[number]

export interface ConfirmDialogRefs {
  question: Phaser.GameObjects.Text
  optionTexts: Phaser.GameObjects.Text[]
  show: (initialIndex?: number) => void
  hide: () => void
  updateSelection: (selectedIndex: number) => void
}

export function buildConfirmDialog(
  scene: Phaser.Scene,
  container: Phaser.GameObjects.Container,
  question: string,
  questionY: number,
  optionsY: number,
): ConfirmDialogRefs {
  const questionText = scene.add.text(960, questionY, question, {
    fontFamily: TERMINAL_FONT,
    fontSize: '18px',
    color: TEXT_COLOR,
    align: 'center',
    lineSpacing: 12,
  }).setOrigin(0.5, 0.5).setVisible(false)
  const optionTexts = CONFIRM_OPTIONS.map((option, index) =>
    scene.add.text(960 + (index === 0 ? -100 : 100), optionsY, `[ ${option} ]`, {
      fontFamily: TERMINAL_FONT,
      fontSize: '22px',
      color: COLOR_DIM,
      align: 'center',
    }).setOrigin(0.5, 0.5).setVisible(false))

  container.add([questionText, ...optionTexts])

  const updateSelection = (selectedIndex: number): void => {
    CONFIRM_OPTIONS.forEach((option, index) => {
      optionTexts[index]?.setText(index === selectedIndex ? `> [ ${option} ] <` : `  [ ${option} ]  `)
      optionTexts[index]?.setColor(index === selectedIndex ? COLOR_WHITE : COLOR_DIM)
    })
  }

  return {
    question: questionText,
    optionTexts,
    show: (initialIndex = 1) => {
      questionText.setVisible(true)
      optionTexts.forEach((text) => text.setVisible(true))
      updateSelection(initialIndex)
    },
    hide: () => {
      questionText.setVisible(false)
      optionTexts.forEach((text) => text.setVisible(false))
    },
    updateSelection,
  }
}

export interface HelpScreenRefs {
  promptCommand: Phaser.GameObjects.Text
  manualText: Phaser.GameObjects.Text
  descText: Phaser.GameObjects.Text
}

export interface SettingScreenRefs {
  promptCommand: Phaser.GameObjects.Text
  returnBtn: Phaser.GameObjects.Text
  /** One selector label per entry of `COMMAND_TYPING_MODES`, in order. */
  modeTexts: Phaser.GameObjects.Text[]
  /** One selector label per entry of `SOUND_OPTIONS`, in order. */
  soundTexts: Phaser.GameObjects.Text[]
  separators: Phaser.GameObjects.Text[]
  descText: Phaser.GameObjects.Text
  soundDescText: Phaser.GameObjects.Text
}

export function typeCommand(
  scene: Phaser.Scene,
  textObj: Phaser.GameObjects.Text,
  command: string,
  onComplete: () => void,
): void {
  if (!textObj) {
    onComplete()
    return
  }
  textObj.setText('')
  scene.time.delayedCall(TYPING_SPEED_MS, () => {
    textObj.setText(command.slice(0, 1))
    scene.time.delayedCall(TYPING_SPEED_MS, () => {
      textObj.setText(command.slice(0, 2))
      scene.time.delayedCall(TYPING_SPEED_MS, () => {
        textObj.setText(command)
        onComplete()
      })
    })
  })
}

/** Scrolls a single container off the top of the screen and calls onComplete. */
export function scrollOut(
  scene: Phaser.Scene,
  container: Phaser.GameObjects.Container,
  onComplete: () => void,
): void {
  if (scene.tweens?.add) {
    scene.tweens.add({
      targets: container,
      y: '-=850',
      duration: SCROLL_SPEED_MS,
      ease: 'Linear',
      onComplete,
    })
  } else {
    container.setY(-850)
    onComplete()
  }
}

export function shrinkToPoint(
  scene: Phaser.Scene,
  targetX: number,
  targetY: number,
  onComplete: () => void,
): void {
  const pivot = wrapChildrenAtPoint(scene, targetX, targetY)
  tweenPointScale(scene, pivot, 0, SHRINK_MS, 'Quad.easeIn', onComplete)
}

export function expandFromPoint(
  scene: Phaser.Scene,
  sourceX: number,
  sourceY: number,
  onComplete: () => void,
): void {
  const pivot = wrapChildrenAtPoint(scene, sourceX, sourceY)
  pivot.setScale(0)
  tweenPointScale(scene, pivot, 1, EXPAND_MS, 'Quad.easeOut', () => {
    restoreChildrenAtOrigin(pivot, sourceX, sourceY)
    onComplete()
  })
}

function wrapChildrenAtPoint(
  scene: Phaser.Scene,
  pointX: number,
  pointY: number,
): Phaser.GameObjects.Container {
  const allChildren = [...(scene.children?.list ?? [])]
  const pivot = scene.add.container(pointX, pointY)

  for (const child of allChildren) {
    offsetDisplayObject(child, -pointX, -pointY)
    pivot.add(child)
  }

  return pivot
}

function restoreChildrenAtOrigin(
  pivot: Phaser.GameObjects.Container,
  offsetX: number,
  offsetY: number,
): void {
  for (const child of pivot.list) {
    offsetDisplayObject(child, offsetX, offsetY)
  }
  pivot.setPosition(0, 0)
}

export function buildSubscreenChrome(
  scene: Phaser.Scene,
  container: Phaser.GameObjects.Container,
  command: string,
  navHint: string,
): SubscreenChrome {
  const promptPrefix = scene.add.text(80, 70, 'guest_terminal:~$ ', {
    fontFamily: TERMINAL_FONT,
    fontSize: '16px',
    color: COLOR_PROMPT,
  })
  const prefixWidth = promptPrefix.width || 304
  const promptCommand = scene.add.text(80 + prefixWidth, 70, command, {
    fontFamily: TERMINAL_FONT,
    fontSize: '16px',
    color: COLOR_WHITE,
  })

  const topLine = scene.add.graphics()
  topLine.lineStyle(1, 0x333333, 1)
  topLine.lineBetween(80, 105, 1840, 105)

  const bottomLine = scene.add.graphics()
  bottomLine.lineStyle(1, 0x333333, 1)
  bottomLine.lineBetween(80, 750, 1840, 750)

  const returnBtn = scene.add.text(960, 810, '> [ RETURN ] <', {
    fontFamily: TERMINAL_FONT,
    fontSize: '22px',
    color: COLOR_WHITE,
    align: 'center',
  }).setOrigin(0.5, 0.5)

  const navText = scene.add.text(960, 860, navHint, {
    fontFamily: TERMINAL_FONT,
    fontSize: '14px',
    color: COLOR_DIM,
    align: 'center',
  }).setOrigin(0.5, 0.5)

  const bottomPrompt = scene.add.text(80, 920, 'guest_terminal:~$ ', {
    fontFamily: TERMINAL_FONT,
    fontSize: '16px',
    color: COLOR_PROMPT,
  })
  const bottomPrefixWidth = bottomPrompt.width || 304
  const bottomCommandText = scene.add.text(80 + bottomPrefixWidth, 920, '', {
    fontFamily: TERMINAL_FONT,
    fontSize: '16px',
    color: COLOR_WHITE,
  })

  container.add([
    promptPrefix,
    promptCommand,
    topLine,
    bottomLine,
    returnBtn,
    navText,
    bottomPrompt,
    bottomCommandText,
  ])

  return { bottomCommandText, returnBtn }
}

const HOLD_SHIFT_HELP = [
  '  HOLD SHIFT           Open command prompt beneath hacker (slows time to 0.25x)',
  '  RELEASE SHIFT        Execute typed command (empty input cancels & closes)',
]
const ENTER_STICKY_HELP = [
  '  ENTER                Open command prompt (slows time to 0.25x)',
  '  ENTER on empty bar   Close command prompt without executing',
]
const HYPER_SHIFT_HELP = [
  '  HOLD SHIFT / ENTER   Open command prompt',
  '  RELEASE SHIFT/ENTER  Execute typed command',
]

const COMMAND_LINE_HELP: Record<CommandTypingMode, string[]> = {
  'hold-shift': HOLD_SHIFT_HELP,
  'enter-sticky': ENTER_STICKY_HELP,
  hybrid: HYPER_SHIFT_HELP,
}

const ALL_TUTORIAL_FEATURES_UNLOCKED: TutorialFeatureUnlocks = {
  commandInput: true,
  recordedCommands: true,
}

export function getHelpLines(
  mode: CommandTypingMode,
  unlocks: TutorialFeatureUnlocks = ALL_TUTORIAL_FEATURES_UNLOCKED,
  hasSavedGame = true,
): string[] {
  const commandHelp = unlocks.commandInput
    ? [
      '',
      '-- COMMAND LINE --',
      ...COMMAND_LINE_HELP[mode],
      '',
      '-- VIRTUAL COMMANDS --',
      '  acc <src> <target>   Accelerate object towards target',
      '  acc <src> $mouse     Throw object towards the mouse cursor',
      '',
      '-- TYPEING TIPS --',
      '  TAB                  Auto-complete object labels',
      '  CTRL+BACKSPACE       Delete a whole word in prompt',
      '  UP / DOWN            Browse command history',
    ]
    : []
  const recordedCommandHelp = unlocks.recordedCommands
    ? [
      '  8, 9, 0              Execute recorded command',
      '  HOLD 8, 9, 0         Record last executed command to slot (0.5s)',
    ]
    : []

  return [
    ...(hasSavedGame
      ? [
        '-- MOVEMENT & COMBAT --',
        '  WASD                 Move',
        '  J                    Attack',
        '',
      ]
      : []),
    ...commandHelp,
    '',
    '-- SHORTCUTS --',
    ...recordedCommandHelp,
    '  SPACE / P            Open pause menu',
    '  R                    Reset current room',
  ]
}

export function buildHelpScreen(
  scene: Phaser.Scene,
  container: Phaser.GameObjects.Container,
  typingMode: CommandTypingMode,
  unlocks: TutorialFeatureUnlocks = ALL_TUTORIAL_FEATURES_UNLOCKED,
  hasSavedGame = true,
): HelpScreenRefs {
  const chrome = buildSubscreenChrome(scene, container, 'help', '<ENTER> CONFIRM')
  const manualText = scene.add.text(80, 125, '', {
    fontFamily: TERMINAL_FONT,
    fontSize: '15px',
    color: LEGACY_PROMPT,
    lineSpacing: 10,
  })
  const descText = scene.add.text(80, 125, '', {
    fontFamily: TERMINAL_FONT,
    fontSize: '15px',
    color: LEGACY_DIM,
    lineSpacing: 10,
  })

  const originalSetText = manualText.setText.bind(manualText)
  manualText.setText = ((value: string | string[]) => {
    const lines = Array.isArray(value) ? value : [value]
    descText.setText(lines.map((line) => line.startsWith('-- ') ? '' : line))
    return originalSetText(lines.map((line) => line.startsWith('-- ') ? line : ''))
  }) as typeof manualText.setText

  manualText.setText(getHelpLines(typingMode, unlocks, hasSavedGame))
  container.add([manualText, descText])

  return { promptCommand: chrome.bottomCommandText, manualText, descText }
}

const MODE_LABELS: Record<CommandTypingMode, string> = {
  'hold-shift': 'HOLD SHIFT',
  hybrid: 'HYBRID',
  'enter-sticky': 'ENTER + STICKY',
}

const MODE_DESCRIPTIONS: Record<CommandTypingMode, string> = {
  'hold-shift': 'Hold Shift to type commands; release Shift to submit or cancel.',
  hybrid: 'Hold Shift (release submits) or press Enter (Enter submits) to type commands.',
  'enter-sticky': 'Press Enter to open/submit; Enter on empty bar closes; Shift disabled.',
}

/** Left edge of each mode label; widths differ, so positions are fixed per slot. */
const MODE_LABEL_X = [110, 460, 750]
const SOUND_LABEL_X = [110, 310]

function formatToggleOption(
  text: Phaser.GameObjects.Text | undefined,
  label: string,
  selected: boolean,
  focused: boolean,
): void {
  if (!text) return
  const tag = `${selected ? '* ' : '  '}${label}${selected ? ' *' : '  '}`
  text.setText(focused ? `> [${tag}] <` : `  [${tag}]  `)
  text.setColor(focused ? COLOR_WHITE : LEGACY_DIM)
}

export function buildSettingScreen(
  scene: Phaser.Scene,
  container: Phaser.GameObjects.Container,
  typingMode: CommandTypingMode,
  soundEnabled = false,
): SettingScreenRefs {
  const chrome = buildSubscreenChrome(
    scene,
    container,
    './setting',
    '<W A S D> <ARROWS> SELECT    <ENTER> CONFIRM',
  )
  const header = scene.add.text(80, 125, '-- IN-GAME COMMAND TYPING MODE --', {
    fontFamily: TERMINAL_FONT,
    fontSize: '15px',
    color: COLOR_PROMPT,
  })
  const modeTexts = COMMAND_TYPING_MODES.map((_mode, index) =>
    scene.add.text(MODE_LABEL_X[index], 165, '', {
      fontFamily: TERMINAL_FONT,
      fontSize: '15px',
      color: LEGACY_DIM,
    }))
  const separators = MODE_LABEL_X.slice(1).map((x) =>
    scene.add.text(x - 35, 165, '-', {
      fontFamily: TERMINAL_FONT,
      fontSize: '15px',
      color: COLOR_DIM,
    }))
  const descText = scene.add.text(110, 210, '', {
    fontFamily: TERMINAL_FONT,
    fontSize: '14px',
    color: COLOR_DIM,
  })

  const soundHeader = scene.add.text(80, 285, '-- SOUND (PC SPEAKER) --', {
    fontFamily: TERMINAL_FONT,
    fontSize: '15px',
    color: COLOR_PROMPT,
  })
  const soundTexts = SOUND_OPTIONS.map((_opt, index) =>
    scene.add.text(SOUND_LABEL_X[index], 325, '', {
      fontFamily: TERMINAL_FONT,
      fontSize: '15px',
      color: LEGACY_DIM,
    }))
  const soundSep = scene.add.text(SOUND_LABEL_X[1] - 35, 325, '-', {
    fontFamily: TERMINAL_FONT,
    fontSize: '15px',
    color: COLOR_DIM,
  })
  const soundDescText = scene.add.text(110, 370, '', {
    fontFamily: TERMINAL_FONT,
    fontSize: '14px',
    color: COLOR_DIM,
  })

  container.add([
    header,
    ...modeTexts,
    ...separators,
    descText,
    soundHeader,
    ...soundTexts,
    soundSep,
    soundDescText,
  ])
  updateSettingDisplay({
    typingMode,
    soundEnabled,
    focusIndex: focusForMode(typingMode),
    returnBtn: chrome.returnBtn,
    modeTexts,
    soundTexts,
    descText,
    soundDescText,
  })

  return {
    promptCommand: chrome.bottomCommandText,
    returnBtn: chrome.returnBtn,
    modeTexts,
    soundTexts,
    separators: [...separators, soundSep],
    descText,
    soundDescText,
  }
}

export function updateSettingDisplay({
  typingMode,
  soundEnabled = false,
  focusIndex,
  returnBtn,
  modeTexts,
  soundTexts = [],
  descText,
  soundDescText,
}: {
  typingMode: CommandTypingMode
  soundEnabled?: boolean
  focusIndex: SettingFocus
  returnBtn: Phaser.GameObjects.Text
  modeTexts: Phaser.GameObjects.Text[]
  soundTexts?: Phaser.GameObjects.Text[]
  descText: Phaser.GameObjects.Text
  soundDescText?: Phaser.GameObjects.Text
}): void {
  COMMAND_TYPING_MODES.forEach((mode, index) => {
    formatToggleOption(modeTexts[index], MODE_LABELS[mode], mode === typingMode, focusIndex === index)
  })
  descText.setText(MODE_DESCRIPTIONS[COMMAND_TYPING_MODES[focusIndex] ?? typingMode])

  SOUND_OPTIONS.forEach((opt, index) => {
    formatToggleOption(
      soundTexts[index],
      opt ? 'ON' : 'OFF',
      opt === soundEnabled,
      focusIndex === SETTING_SOUND_START_FOCUS + index,
    )
  })
  const focusedSound = SOUND_OPTIONS[focusIndex - SETTING_SOUND_START_FOCUS] ?? soundEnabled
  soundDescText?.setText(
    focusedSound
      ? 'PC-speaker buzzer sound effects enabled.'
      : 'Sound effects muted.',
  )

  const isReturnFocused = focusIndex === SETTING_RETURN_FOCUS
  returnBtn.setText(isReturnFocused ? '> [ RETURN ] <' : '  [ RETURN ]  ')
  returnBtn.setColor(isReturnFocused ? COLOR_WHITE : COLOR_DIM)
}
