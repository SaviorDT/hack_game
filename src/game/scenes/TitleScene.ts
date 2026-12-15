import Phaser from 'phaser'
import { clearDeathHelp } from '../application/DeathHelpTracker.ts'
import {
  loadCommandTypingMode,
  loadSoundEnabled,
  saveCommandTypingMode,
  saveSoundEnabled,
  COMMAND_TYPING_MODES,
  type CommandTypingMode,
  DEFAULT_COMMAND_TYPING_MODE,
  DEFAULT_SOUND_ENABLED,
} from '../application/gameSettings.ts'
import { LocalStorageSaveRepository } from '../persistence/LocalStorageSaveRepository.ts'
import { SAVE_SCHEMA_VERSION } from '../application/GameSession.ts'
import { gameSoundEngine } from '../presentation/SoundEngine.ts'
import { gameMusic, themeAfterRoom } from '../presentation/BackgroundMusicView.ts'
import { getTutorialFeatureUnlocks, type TutorialFeatureUnlocks } from '../content/tutorialRooms.ts'
import {
  focusForMode,
  nextSettingFocus,
  settingChoiceAt,
  settingFocusRow,
  type SettingFocus,
} from './settingsFocus.ts'
import {
  buildHelpScreen,
  buildSettingScreen,
  getHelpLines,
  scrollTransition,
  typeCommand,
  updateSettingDisplay,
  EXECUTION_PAUSE_MS,
  shrinkToPoint,
  TERMINAL_FONT,
  COLOR_WHITE,
  COLOR_DIM,
  COLOR_MUTED,
  COLOR_PROMPT,
  buildConfirmDialog,
  CONFIRM_OPTIONS,
  type ConfirmDialogRefs,
  type ConfirmOption,
} from './pauseSceneHelpers.ts'

export {
  TYPING_SPEED_MS,
  SCROLL_SPEED_MS,
  PAUSE_DURATION_MS,
  EXECUTION_PAUSE_MS,
  SHRINK_MS,
} from './pauseSceneHelpers.ts'

export const TITLE_MENU_ITEMS = ['START', 'HELP'] as const
export const ALL_TITLE_MENU_ITEMS = ['NEW GAME', 'RESUME', 'HELP'] as const
export type TitleMenuItem = (typeof TITLE_MENU_ITEMS)[number] | (typeof ALL_TITLE_MENU_ITEMS)[number] | 'SETTING'

export const TYPING_MODES: readonly CommandTypingMode[] = COMMAND_TYPING_MODES
export { CONFIRM_OPTIONS }


export class TitleScene extends Phaser.Scene {
  private selectedIndex = 0
  private menuItems: readonly TitleMenuItem[] = TITLE_MENU_ITEMS
  private menuTexts: Phaser.GameObjects.Text[] = []
  private mainMenuContainer!: Phaser.GameObjects.Container
  private helpScreenContainer!: Phaser.GameObjects.Container
  private settingsScreenContainer!: Phaser.GameObjects.Container
  private mainPromptCommand!: Phaser.GameObjects.Text
  private helpPromptCommand!: Phaser.GameObjects.Text
  private settingsPromptCommand!: Phaser.GameObjects.Text
  private settingsReturnBtn?: Phaser.GameObjects.Text
  private settingModeTexts: Phaser.GameObjects.Text[] = []
  private settingSoundTexts: Phaser.GameObjects.Text[] = []
  private settingSeparators: Phaser.GameObjects.Text[] = []
  private settingDescText?: Phaser.GameObjects.Text
  private settingSoundDescText?: Phaser.GameObjects.Text
  private helpManualText?: Phaser.GameObjects.Text
  private helpDescText?: Phaser.GameObjects.Text
  private currentTypingMode: CommandTypingMode = DEFAULT_COMMAND_TYPING_MODE
  private currentSoundEnabled = DEFAULT_SOUND_ENABLED
  private tutorialUnlocks: TutorialFeatureUnlocks = getTutorialFeatureUnlocks(null)
  private hasSavedGame = false
  private settingFocusIndex: SettingFocus = 0
  private inHelp = false
  private inSettings = false
  private isTransitioning = false
  private inConfirm = false
  private confirmIndex = 1
  private confirmDialog?: ConfirmDialogRefs
  private confirmQuestion?: Phaser.GameObjects.Text
  private static readonly PLAYER_SPAWN_X = 424
  private static readonly PLAYER_SPAWN_Y = 439

  constructor() {
    super({ key: 'title' })
  }

  create(): void {
    this.selectedIndex = 0
    this.hasSavedGame = this.hasValidSave()
    this.menuItems = this.hasSavedGame
      ? ALL_TITLE_MENU_ITEMS
      : TITLE_MENU_ITEMS
    // The first item, START or NEW GAME, is selected even with a save: RESUME is one step down.
    this.selectedIndex = 0
    this.inHelp = false
    this.inSettings = false
    this.isTransitioning = false
    this.inConfirm = false
    this.confirmIndex = 1
    this.cameras.main.setBackgroundColor('#000000')

    this.currentTypingMode = loadCommandTypingMode()
    this.currentSoundEnabled = loadSoundEnabled()
    gameSoundEngine.setMuted(!this.currentSoundEnabled)
    // The music keeps playing from wherever the game left it; the title hears only its melody. A save in the arena
    // means the arena theme, even on a fresh page load.
    gameMusic.setTheme(themeAfterRoom(this.loadSavedRoomId(), gameMusic.getTheme()))
    gameMusic.mount(this)
    gameMusic.setMix('melody')
    this.tutorialUnlocks = this.loadTutorialUnlocks()
    this.settingFocusIndex = focusForMode(this.currentTypingMode)

    this.mainMenuContainer = this.add.container(0, 0)
    this.helpScreenContainer = this.add.container(0, 0).setVisible(false)
    this.settingsScreenContainer = this.add.container(0, 0).setVisible(false)

    this.buildDecorations()
    this.buildTitle()
    this.buildMenu()
    this.buildPrompt()
    this.buildHelpScreen()
    this.buildSettingScreen()
    this.buildRestartConfirm()
    this.setupInput()
    this.updateSelection()
  }

  public getSelectedIndex(): number {
    return this.selectedIndex
  }

  public getSelectedChoice(): TitleMenuItem {
    return this.menuItems[this.selectedIndex]
  }

  public getMenuItems(): readonly TitleMenuItem[] {
    return this.menuItems
  }

  public isInHelp(): boolean {
    return this.inHelp
  }

  public isInSettings(): boolean {
    return this.inSettings
  }

  public getCurrentTypingMode(): CommandTypingMode {
    return this.currentTypingMode
  }

  public getSettingSelectedIndex(): number {
    return focusForMode(this.currentTypingMode)
  }

  public isSoundEnabled(): boolean {
    return this.currentSoundEnabled
  }

  public getSettingFocusRow(): number {
    return settingFocusRow(this.settingFocusIndex)
  }

  public getSettingFocusIndex(): number {
    return this.settingFocusIndex
  }

  public isMenuTransitioning(): boolean {
    return this.isTransitioning
  }

  public isInRestartConfirm(): boolean {
    return this.inConfirm
  }

  public isInConfirm(): boolean {
    return this.inConfirm
  }

  public getConfirmChoice(): ConfirmOption {
    return CONFIRM_OPTIONS[this.confirmIndex]
  }

  public getConfirmQuestionText(): string {
    return this.confirmQuestion?.text ?? ''
  }

  public showHelp(animated = true): void {
    this.transitionToSubscreen(this.helpScreenContainer, 'help', () => {
      this.inHelp = true
    }, animated)
  }

  public exitHelp(animated = true): void {
    this.transitionFromSubscreen(this.helpScreenContainer, this.helpPromptCommand, () => {
      this.inHelp = false
    }, animated)
  }

  public showSettings(animated = true): void {
    this.settingFocusIndex = focusForMode(this.currentTypingMode)
    this.updateSettingDisplay()
    this.transitionToSubscreen(this.settingsScreenContainer, './setting', () => {
      this.inSettings = true
    }, animated)
  }

  public exitSettings(animated = true): void {
    this.transitionFromSubscreen(this.settingsScreenContainer, this.settingsPromptCommand, () => {
      this.inSettings = false
    }, animated)
  }

  public confirmSelection(): TitleMenuItem {
    const choice = this.getSelectedChoice()
    gameSoundEngine.play('uiConfirm')
    console.log(`[TitleScene] selected: ${choice}`)
    if (choice === 'NEW GAME') {
      this.showRestartConfirm()
    } else if (choice === 'START') {
      this.startWithAnimation()
    } else if (choice === 'RESUME') {
      this.resumeWithAnimation()
    } else if (choice === 'HELP') {
      this.showHelp()
    } else if (choice === 'SETTING') {
      this.showSettings()
    }
    return choice
  }

  private hasValidSave(): boolean {
    try {
      const snapshot = new LocalStorageSaveRepository().load()
      return snapshot?.schemaVersion === SAVE_SCHEMA_VERSION
        && snapshot.worldState !== undefined
    } catch {
      return false
    }
  }

  private startWithAnimation(): void {
    this.launchGameWithAnimation()
  }

  public resumeWithAnimation(): void {
    this.launchGameWithAnimation({ resumeFromSave: true })
  }

  private launchGameWithAnimation(data?: { resumeFromSave?: boolean }): void {
    if (this.isTransitioning) return
    this.isTransitioning = true
    this.typeCommand(this.mainPromptCommand, './main', () => {
      this.time.delayedCall(EXECUTION_PAUSE_MS, () => {
        shrinkToPoint(
          this,
          TitleScene.PLAYER_SPAWN_X,
          TitleScene.PLAYER_SPAWN_Y,
          () => {
            this.isTransitioning = false
            if (data) {
              this.scene.start('game', data)
            } else {
              // A game from the beginning (START or NEW GAME) is the only way back to the main theme.
              gameMusic.setTheme('main')
              clearDeathHelp()
              // Without data Phaser reuses the last start's, so an earlier RESUME or RESET would load the save again.
              this.scene.start('game', { resumeFromSave: false })
            }
          },
        )
      })
    })
  }

  private transitionToSubscreen(
    targetContainer: Phaser.GameObjects.Container,
    commandText: string,
    onEntered: () => void,
    animated: boolean,
  ): void {
    if (this.isTransitioning) return
    onEntered()

    if (!animated) {
      this.mainMenuContainer.setVisible(false).setY(0)
      targetContainer.setVisible(true).setY(0)
      this.mainPromptCommand?.setText('')
      return
    }

    this.isTransitioning = true
    this.typeCommand(this.mainPromptCommand, commandText, () => {
      this.time.delayedCall(EXECUTION_PAUSE_MS, () => {
        this.scrollTransition(this.mainMenuContainer, targetContainer, () => {
          this.mainMenuContainer.setVisible(false).setY(0)
          this.mainPromptCommand?.setText('')
          this.isTransitioning = false
        })
      })
    })
  }

  private transitionFromSubscreen(
    sourceContainer: Phaser.GameObjects.Container,
    promptText: Phaser.GameObjects.Text | undefined,
    onExited: () => void,
    animated: boolean,
  ): void {
    if (this.isTransitioning) return
    onExited()

    if (!animated) {
      sourceContainer.setVisible(false).setY(0)
      this.mainMenuContainer.setVisible(true).setY(0)
      promptText?.setText('')
      this.updateSelection()
      return
    }

    this.isTransitioning = true
    this.typeCommand(promptText!, './menu', () => {
      this.time.delayedCall(EXECUTION_PAUSE_MS, () => {
        this.scrollTransition(sourceContainer, this.mainMenuContainer, () => {
          sourceContainer.setVisible(false).setY(0)
          promptText?.setText('')
          this.isTransitioning = false
          this.updateSelection()
        })
      })
    })
  }

  private typeCommand(
    textObj: Phaser.GameObjects.Text,
    command: string,
    onComplete: () => void,
  ): void {
    typeCommand(this, textObj, command, onComplete)
  }

  private scrollTransition(
    fromContainer: Phaser.GameObjects.Container,
    toContainer: Phaser.GameObjects.Container,
    onComplete: () => void,
  ): void {
    scrollTransition(this, fromContainer, toContainer, onComplete)
  }

  private buildDecorations(): void {
    const graphics = this.add.graphics()
    graphics.lineStyle(2, 0x333333, 1)
    graphics.strokeRect(40, 40, 1840, 1000)

    graphics.lineStyle(1, 0x222222, 1)
    graphics.strokeRect(48, 48, 1824, 984)

    const kernelText = this.add.text(80, 70, [
      '> SYS.KERNEL: V1.0.4-LTS',
      '> TERMINAL DISPLAY 1920x1080 (MONOCHROME)',
      '> READY FOR INPUT',
    ], {
      fontFamily: TERMINAL_FONT,
      fontSize: '14px',
      color: COLOR_MUTED,
      lineSpacing: 8,
    })

    const modeText = this.add.text(1840, 70, 'MODE: TTY-0\nBAUD: 115200', {
      fontFamily: TERMINAL_FONT,
      fontSize: '12px',
      color: COLOR_MUTED,
      align: 'right',
      lineSpacing: 6,
    }).setOrigin(1, 0)

    this.mainMenuContainer.add([kernelText, modeText])
  }

  private buildTitle(): void {
    const titleText = this.add.text(960, 240, 'H A C K _ G A M E', {
      fontFamily: TERMINAL_FONT,
      fontSize: '52px',
      color: COLOR_WHITE,
      align: 'center',
    }).setOrigin(0.5, 0.5)

    const line = this.add.graphics()
    line.lineStyle(2, 0xffffff, 1)
    line.lineBetween(660, 290, 1260, 290)

    const subtitleText = this.add.text(960, 330, 'A COMMAND-DRIVEN RTS ADVENTURE', {
      fontFamily: TERMINAL_FONT,
      fontSize: '18px',
      color: COLOR_PROMPT,
      align: 'center',
    }).setOrigin(0.5, 0.5)

    this.mainMenuContainer.add([titleText, line, subtitleText])
  }

  private buildMenu(): void {
    const box = this.add.graphics()
    box.lineStyle(2, 0x333333, 1)
    box.strokeRect(710, 430, 500, 270)
    this.mainMenuContainer.add(box)

    const boxCenterY = 565
    const gapY = 55
    const baseY = Math.round(boxCenterY - ((this.menuItems.length - 1) * gapY) / 2)
    this.menuTexts = this.menuItems.map((item, index) => {
      const text = this.add.text(960, baseY + index * gapY, `[ ${item} ]`, {
        fontFamily: TERMINAL_FONT,
        fontSize: '22px',
        color: COLOR_DIM,
        align: 'center',
      }).setOrigin(0.5, 0.5)

      this.mainMenuContainer.add(text)
      return text
    })
  }

  private buildPrompt(): void {
    const navText = this.add.text(960, 860, '<W A S D> <ARROWS> SELECT    <ENTER> CONFIRM', {
      fontFamily: TERMINAL_FONT,
      fontSize: '14px',
      color: COLOR_DIM,
      align: 'center',
    }).setOrigin(0.5, 0.5)

    const promptText = this.add.text(80, 920, 'guest_terminal:~$ ', {
      fontFamily: TERMINAL_FONT,
      fontSize: '16px',
      color: COLOR_PROMPT,
    })

    const prefixWidth = promptText.width || 304
    this.mainPromptCommand = this.add.text(80 + prefixWidth, 920, '', {
      fontFamily: TERMINAL_FONT,
      fontSize: '16px',
      color: COLOR_WHITE,
    })

    this.mainMenuContainer.add([navText, promptText, this.mainPromptCommand])
  }

  private getHelpLines(mode: CommandTypingMode): string[] {
    return getHelpLines(mode, this.tutorialUnlocks, this.hasSavedGame)
  }

  private updateHelpText(): void {
    this.helpManualText?.setText(this.getHelpLines(this.currentTypingMode))
  }

  private buildHelpScreen(): void {
    const refs = buildHelpScreen(
      this,
      this.helpScreenContainer,
      this.currentTypingMode,
      this.tutorialUnlocks,
      this.hasSavedGame,
    )
    this.helpPromptCommand = refs.promptCommand
    this.helpManualText = refs.manualText
    this.helpDescText = refs.descText
  }

  private loadTutorialUnlocks(): TutorialFeatureUnlocks {
    return getTutorialFeatureUnlocks(this.loadSavedRoomId())
  }

  private loadSavedRoomId(): string | null {
    try {
      return new LocalStorageSaveRepository().load()?.worldState?.currentRoomId ?? null
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error
      console.warn('Ignoring invalid saved game while reading its room.', error)
      return null
    }
  }

  private buildSettingScreen(): void {
    const refs = buildSettingScreen(
      this,
      this.settingsScreenContainer,
      this.currentTypingMode,
      this.currentSoundEnabled,
    )
    this.settingsPromptCommand = refs.promptCommand
    this.settingsReturnBtn = refs.returnBtn
    this.settingModeTexts = refs.modeTexts
    this.settingSoundTexts = refs.soundTexts
    this.settingSeparators = refs.separators
    this.settingDescText = refs.descText
    this.settingSoundDescText = refs.soundDescText
    this.updateSettingDisplay()
  }

  private updateSettingDisplay(): void {
    if (!this.settingsReturnBtn || !this.settingDescText) return
    updateSettingDisplay({
      typingMode: this.currentTypingMode,
      soundEnabled: this.currentSoundEnabled,
      focusIndex: this.settingFocusIndex,
      returnBtn: this.settingsReturnBtn,
      modeTexts: this.settingModeTexts,
      soundTexts: this.settingSoundTexts,
      descText: this.settingDescText,
      soundDescText: this.settingSoundDescText,
    })
  }

  private updateSelection(): void {
    this.menuTexts.forEach((textObj, index) => {
      const isSelected = index === this.selectedIndex
      const label = this.menuItems[index]
      if (isSelected) {
        textObj.setText(`> [ ${label} ] <`)
        textObj.setColor(COLOR_WHITE)
      } else {
        textObj.setText(`  [ ${label} ]  `)
        textObj.setColor(COLOR_DIM)
      }
    })
  }

  private buildRestartConfirm(): void {
    this.confirmDialog = buildConfirmDialog(
      this,
      this.mainMenuContainer,
      'START A NEW GAME\nFROM THE BEGINNING?',
      510,
      600,
    )
    this.confirmQuestion = this.confirmDialog.question
  }

  public showRestartConfirm(): void {
    if (this.isTransitioning) return
    this.inConfirm = true
    this.confirmIndex = 1
    this.menuTexts.forEach((text) => text.setVisible(false))
    this.confirmDialog?.show(1)
  }

  public cancelRestartConfirm(): void {
    this.inConfirm = false
    this.confirmIndex = 1
    this.confirmDialog?.hide()
    this.menuTexts.forEach((text) => text.setVisible(true))
    this.updateSelection()
  }

  private handleConfirmKey(key: string, event: KeyboardEvent): void {
    if (key === 'ARROWLEFT' || key === 'A' || key === 'ARROWRIGHT' || key === 'D') {
      event.preventDefault()
      this.confirmIndex = this.confirmIndex === 0 ? 1 : 0
      this.confirmDialog?.updateSelection(this.confirmIndex)
      gameSoundEngine.play('uiMove')
    } else if (key === 'ENTER') {
      event.preventDefault()
      if (this.getConfirmChoice() === 'YES') {
        gameSoundEngine.play('uiConfirm')
        this.cancelRestartConfirm()
        this.startWithAnimation()
      } else {
        gameSoundEngine.play('uiCancel')
        this.cancelRestartConfirm()
      }
    }
  }

  private moveSelection(delta: -1 | 1): void {
    if (this.inHelp || this.inSettings || this.inConfirm || this.isTransitioning) return
    const count = this.menuItems.length
    this.selectedIndex = (this.selectedIndex + delta + count) % count
    this.updateSelection()
    gameSoundEngine.play('uiMove')
  }

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (this.isTransitioning) {
      event.preventDefault()
      return
    }

    const key = event.key.toUpperCase()

    if (this.inHelp) {
      if (key === 'ENTER') {
        event.preventDefault()
        this.exitHelp()
      }
      return
    }

    if (this.inConfirm) {
      this.handleConfirmKey(key, event)
      return
    }

    if (this.inSettings) {
      const nextFocus = nextSettingFocus(
        this.settingFocusIndex,
        this.currentTypingMode,
        key,
        this.currentSoundEnabled,
      )
      if (nextFocus !== undefined) {
        event.preventDefault()
        if (nextFocus !== this.settingFocusIndex) {
          this.settingFocusIndex = nextFocus
          this.updateSettingDisplay()
          gameSoundEngine.play('uiMove')
        }
        return
      }

      if (key === 'ENTER') {
        event.preventDefault()
        const choice = settingChoiceAt(this.settingFocusIndex)
        if (choice.kind === 'return') {
          gameSoundEngine.play('uiConfirm')
          this.exitSettings()
        } else if (choice.kind === 'sound') {
          this.currentSoundEnabled = choice.value
          saveSoundEnabled(choice.value)
          gameSoundEngine.setMuted(!choice.value)
          this.updateSettingDisplay()
          gameSoundEngine.play('uiConfirm')
        } else {
          this.currentTypingMode = choice.value
          saveCommandTypingMode(this.currentTypingMode)
          this.updateSettingDisplay()
          this.updateHelpText()
          gameSoundEngine.play('uiConfirm')
        }
      }
      return
    }

    if (key === 'ARROWUP' || key === 'W') {
      event.preventDefault()
      this.moveSelection(-1)
    } else if (key === 'ARROWDOWN' || key === 'S') {
      event.preventDefault()
      this.moveSelection(1)
    } else if (key === 'ENTER') {
      event.preventDefault()
      this.confirmSelection()
    }
  }

  private setupInput(): void {
    const keyboard = this.input.keyboard
    keyboard?.on('keydown', this.handleKeyDown)

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      keyboard?.off('keydown', this.handleKeyDown)
      this.menuTexts = []
      this.settingsReturnBtn = undefined
      this.settingModeTexts = []
      this.settingSoundTexts = []
      this.settingSeparators.forEach((text) => text.destroy?.())
      this.settingSeparators = []
      this.settingDescText = undefined
      this.settingSoundDescText = undefined
      this.helpManualText = undefined
      this.helpDescText?.destroy?.()
      this.helpDescText = undefined
    })
  }
}
