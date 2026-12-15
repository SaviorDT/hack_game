import type Phaser from 'phaser'
import type { WorldState } from '../domain/WorldState.ts'
import type { InputMode } from '../application/InputModeController.ts'
import { DEFAULT_COMMAND_TYPING_MODE, type CommandTypingMode } from '../application/gameSettings.ts'
import {
  StagedTutorialPrompts,
  type TutorialHudContext,
  type TutorialPromptBanner,
} from './StagedTutorialPrompts.ts'
import {
  COLOR_DIM,
  COLOR_PROMPT,
  PANEL_BG,
  PANEL_BG_ALPHA,
  PANEL_BORDER,
  PANEL_BORDER_WIDTH,
  POPUP_FADE_DURATION_MS,
  TERMINAL_FONT,
  TYPING_SPEED_MS,
} from './uiTheme.ts'
import { needsResetPrompt, RESET_PROMPT } from './resetPrompt.ts'
import { WORLD_VIEW_OFFSET_Y } from './worldViewLayout.ts'
import { fadeOut, scrollTransition } from './uiTransitions.ts'

const BANNER_LEFT = 120
const BANNER_CENTER_X = 960
/** The banner overlays the top of the room, so it sits as far below the screen top as the world view does. */
const BANNER_TOP = 96 + WORLD_VIEW_OFFSET_Y
const BANNER_WIDTH = 1680
const MIN_BANNER_WIDTH = 340
const BANNER_HEIGHT = 92
const BANNER_PADDING_X = 30
const HINT_TEXT_X = BANNER_LEFT + BANNER_PADDING_X
const TUTORIAL_MOVE_PROMPT = '<W A S D> Move'
const TUTORIAL_ATTACK_PROMPT = '<J> Attack'
const HELP_POPUP_TEXT = 'try <space> for more info'
/** A Room hint of the form `try: <command>` closes once that command has been run in the Room. */
const TRY_HINT_PREFIX = 'try:'

type TutorialPromptStage = 'move' | 'attack' | 'complete' | null
type HintBanner = TutorialPromptBanner

function sizeHintBanner(banner: HintBanner, value: string): void {
  banner.text.setText(value)
  const measuredWidth = typeof banner.text.width === 'number' ? Math.ceil(banner.text.width) : 0
  const width = Math.max(MIN_BANNER_WIDTH, Math.min(BANNER_WIDTH, measuredWidth + BANNER_PADDING_X * 2))
  const height = Math.max(BANNER_HEIGHT, (banner.text.height || 0) + 30)
  banner.panel.setSize(width, height)
  banner.text.setPosition(BANNER_CENTER_X - width / 2 + BANNER_PADDING_X, BANNER_TOP + height / 2)
}

function createHintBanner(scene: Phaser.Scene, initialText: string): HintBanner {
  const panel = scene.add.rectangle(BANNER_CENTER_X, BANNER_TOP, BANNER_WIDTH, BANNER_HEIGHT, PANEL_BG, PANEL_BG_ALPHA)
    .setOrigin(0.5, 0).setStrokeStyle(PANEL_BORDER_WIDTH, PANEL_BORDER)
  const text = scene.add.text(HINT_TEXT_X, BANNER_TOP + BANNER_HEIGHT / 2, initialText, {
    fontFamily: TERMINAL_FONT,
    fontSize: '15px',
    color: COLOR_PROMPT,
  }).setOrigin(0, 0.5).setAlign('left').setWordWrapWidth(BANNER_WIDTH - BANNER_PADDING_X * 2).setLineSpacing(10)
  const container = scene.add.container(0, 0).setVisible(false)
  const textContainer = scene.add.container(0, 0)
  textContainer.add(text)
  container.add([panel, textContainer])
  const banner: HintBanner = { container, textContainer, panel, text }
  if (initialText) sizeHintBanner(banner, initialText)
  return banner
}
/** Main-game chrome. World coordinates and editor layouts remain independent. */
export class PhaserGameHud {
  private readonly scene: Phaser.Scene
  private readonly viewCamera: Phaser.Cameras.Scene2D.Camera
  private readonly root: Phaser.GameObjects.Container
  private readonly roomText: Phaser.GameObjects.Text
  private readonly hintBanner: HintBanner
  private readonly movePromptBanner: HintBanner
  private readonly attackPromptBanner: HintBanner
  private readonly helpPopup: HintBanner
  /** The Room hint and tutorial prompts, hidden as one while the help pop-up takes their place. */
  private readonly promptLayer: Phaser.GameObjects.Container
  private readonly popupMaskGraphics: Phaser.GameObjects.Graphics
  private readonly popupGeometryMask: Phaser.Display.Masks.GeometryMask
  private readonly stagedTutorialPrompts: StagedTutorialPrompts
  private shownHintRoomId: string | null | undefined
  private shownHintText: string | undefined
  /** Command history length on entering the Room, so only commands run there close its hint. */
  private hintHistoryStart = 0
  private tutorialPromptStage: TutorialPromptStage | undefined
  private typingTimer?: Phaser.Time.TimerEvent
  private scrollTween?: Phaser.Tweens.Tween
  private fadeTween?: Phaser.Tweens.Tween

  /**
   * @param viewCamera The camera that draws the HUD; the banner mask is positioned in its
   * coordinates. It is not the main camera once the world view is shifted.
   */
  constructor(scene: Phaser.Scene, viewCamera?: Phaser.Cameras.Scene2D.Camera) {
    this.scene = scene
    this.viewCamera = viewCamera ?? scene.cameras.main
    this.root = scene.add.container(0, 0).setDepth(8)
    const label = (x: number, y: number, text: string, size = 15, color = COLOR_PROMPT) =>
      scene.add.text(x, y, text, { fontFamily: TERMINAL_FONT, fontSize: `${size}px`, color })

    this.roomText = label(96, 38, '', 16, COLOR_PROMPT)
    const navigation = label(1824, 38, 'press <space> to open menu', 13, COLOR_DIM).setOrigin(1, 0)
    this.hintBanner = createHintBanner(scene, '')
    this.movePromptBanner = createHintBanner(scene, TUTORIAL_MOVE_PROMPT)
    this.attackPromptBanner = createHintBanner(scene, TUTORIAL_ATTACK_PROMPT)
    this.stagedTutorialPrompts = new StagedTutorialPrompts(
      scene,
      [this.movePromptBanner, this.attackPromptBanner],
      (text, value) => this.typeText(text, value),
      () => this.clearTypingTimer(),
    )
    this.helpPopup = createHintBanner(scene, HELP_POPUP_TEXT)
    this.popupMaskGraphics = scene.make.graphics({})
      .fillStyle(0xffffff, 1)
      .fillRect(BANNER_LEFT, BANNER_TOP, BANNER_WIDTH, BANNER_HEIGHT)
    this.popupGeometryMask = this.popupMaskGraphics.createGeometryMask()
    this.applyPopupMask(this.movePromptBanner.container)
    this.applyPopupMask(this.attackPromptBanner.container)

    this.promptLayer = scene.add.container(0, 0)
    this.promptLayer.add([
      this.hintBanner.container,
      this.movePromptBanner.container,
      this.attackPromptBanner.container,
    ])
    this.root.add([this.roomText, navigation, this.promptLayer, this.helpPopup.container])
  }

  private applyPopupMask(container: Phaser.GameObjects.Container): void {
    container.enableFilters()
    const filters = container.filters
    if (filters) {
      const mask = filters.external.addMask(this.popupMaskGraphics, false, this.viewCamera)
      mask.autoUpdate = false
    } else {
      container.setMask(this.popupGeometryMask)
    }
  }

  update(
    state: WorldState,
    mode?: InputMode,
    commandTypingMode: CommandTypingMode = DEFAULT_COMMAND_TYPING_MODE,
    tutorialContext: TutorialHudContext = {},
  ): void {
    this.roomText.setText(`ROOM  /  ${state.currentRoomId ?? 'unknown'}`)

    const room = state.rooms.find((candidate) => candidate.id === state.currentRoomId)
    if (room?.id === 'tutorial1') {
      this.stagedTutorialPrompts.reset()
      this.updateTutorialPrompt(state)
      return
    }

    this.resetTutorialPrompt()
    if (
      (room?.id === 'tutorial2' && tutorialContext.commandPromptsUnlocked === false) ||
      (room?.id === 'tutorial3' && tutorialContext.allowRecordedCommands === false)
    ) {
      this.stagedTutorialPrompts.reset()
      this.hideHintBanner()
      return
    }
    if (room?.id === 'tutorial2' || room?.id === 'tutorial3') {
      if (this.shownHintRoomId !== room.id) {
        this.clearTypingTimer()
        this.shownHintRoomId = room.id
        this.hideHintBanner()
      }
      this.stagedTutorialPrompts.update(
        room.id,
        room.hint ?? '',
        state,
        mode,
        commandTypingMode,
        tutorialContext,
      )
      return
    }

    this.stagedTutorialPrompts.reset()
    this.updateRoomHint(room, state)
  }

  private updateRoomHint(room: WorldState['rooms'][number] | undefined, state: WorldState): void {
    if (room?.id !== this.shownHintRoomId) this.hintHistoryStart = state.commandHistory?.length ?? 0
    const roomHint = this.isTryCommandRun(room?.hint, state) ? undefined : room?.hint
    const hint = needsResetPrompt(state) ? RESET_PROMPT : roomHint
    if (room?.id === this.shownHintRoomId && hint === this.shownHintText) return
    this.shownHintRoomId = room?.id
    this.shownHintText = hint
    this.clearTypingTimer()

    if (hint) {
      sizeHintBanner(this.hintBanner, hint)
      this.hintBanner.container.setVisible(true)
      this.hintBanner.panel.setVisible(true)
      this.hintBanner.text.setVisible(true)

      this.typeText(this.hintBanner.text, hint)
    } else {
      this.hintBanner.text.setText('')
      this.hintBanner.container.setVisible(false)
      this.hintBanner.panel.setVisible(false)
      this.hintBanner.text.setVisible(false)
    }
  }

  private isTryCommandRun(hint: string | undefined, state: WorldState): boolean {
    if (!hint?.startsWith(TRY_HINT_PREFIX)) return false
    const command = hint.slice(TRY_HINT_PREFIX.length).trim()
    return state.commandHistory.slice(this.hintHistoryStart).some((entry) => entry.trim() === command)
  }

  private hideHintBanner(): void {
    this.hintBanner.container.setVisible(false)
    this.hintBanner.panel.setVisible(false)
    this.hintBanner.text.setVisible(false)
  }

  private updateTutorialPrompt(state: WorldState): void {
    if (this.shownHintRoomId !== 'tutorial1') {
      this.clearTypingTimer()
      this.shownHintRoomId = 'tutorial1'
      this.hintBanner.container.setVisible(false)
      this.hintBanner.panel.setVisible(false)
      this.hintBanner.text.setVisible(false)
    }

    const nextStage = this.getTutorialPromptStage(state)
    if (nextStage === this.tutorialPromptStage) return

    const previousStage = this.tutorialPromptStage
    this.tutorialPromptStage = nextStage

    if (previousStage === undefined) {
      this.showTutorialPrompt(nextStage)
    } else if (previousStage === 'move' && nextStage === 'attack') {
      this.scrollTween?.stop()
      this.clearTypingTimer()
      this.attackPromptBanner.text.setText('')
      this.attackPromptBanner.container.setVisible(true)
      this.attackPromptBanner.panel.setVisible(false)
      this.scrollTween = scrollTransition(
        this.scene,
        this.movePromptBanner.textContainer,
        this.attackPromptBanner.textContainer,
        () => {
          this.scrollTween = undefined
          this.movePromptBanner.container.setVisible(false)
          this.movePromptBanner.textContainer.setY(0).setAlpha(1)
          this.attackPromptBanner.textContainer.setY(0).setAlpha(1).setVisible(true)
          this.attackPromptBanner.panel.setVisible(true)
          this.typeText(this.attackPromptBanner.text, TUTORIAL_ATTACK_PROMPT)
        },
      )
    } else if (nextStage === 'complete' && previousStage === 'attack') {
      this.dismissAttackPrompt()
    } else {
      this.showTutorialPrompt(nextStage)
    }
  }

  private getTutorialPromptStage(state: WorldState): TutorialPromptStage {
    const player = state.worldObjects.find(
      (object) => object.id === 'player' || object.metadata.role === 'player',
    )
    const dagger = state.worldObjects.find((object) => object.id === 'tutorial1dagger')
    const dummy = state.worldObjects.find((object) => object.id === 'dummy')
    if (!player || !dagger || !dummy) return null

    const daggerState = dagger.state as Record<string, unknown>
    const dummyState = dummy.state as Record<string, unknown>
    if (dummyState.alive === false) return 'complete'
    return daggerState.equippedBy === player.id ? 'attack' : 'move'
  }

  private showTutorialPrompt(stage: TutorialPromptStage): void {
    this.hideTutorialBanners()
    if (stage === 'move') {
      this.movePromptBanner.container.setVisible(true)
      this.typeText(this.movePromptBanner.text, TUTORIAL_MOVE_PROMPT)
    } else if (stage === 'attack') {
      this.attackPromptBanner.container.setVisible(true)
      this.typeText(this.attackPromptBanner.text, TUTORIAL_ATTACK_PROMPT)
    }
  }

  private dismissAttackPrompt(): void {
    this.clearTypingTimer()
    this.scrollTween?.stop()
    this.scrollTween = undefined
    this.fadeTween?.stop()
    this.fadeTween = fadeOut(this.scene, this.attackPromptBanner.container, () => {
      this.fadeTween = undefined
      this.attackPromptBanner.container.setVisible(false).setY(0).setAlpha(1)
    }, POPUP_FADE_DURATION_MS)
  }

  private hideTutorialBanners(): void {
    this.movePromptBanner.container.setVisible(false).setY(0).setAlpha(1)
    this.attackPromptBanner.container.setVisible(false).setY(0).setAlpha(1)
    this.movePromptBanner.textContainer.setY(0).setAlpha(1).setVisible(true)
    this.attackPromptBanner.textContainer.setY(0).setAlpha(1).setVisible(true)
    this.movePromptBanner.panel.setVisible(true)
    this.attackPromptBanner.panel.setVisible(true)
  }

  private resetTutorialPrompt(): void {
    if (this.tutorialPromptStage === undefined) return
    this.clearTypingTimer()
    this.scrollTween?.stop()
    this.scrollTween = undefined
    this.fadeTween?.stop()
    this.fadeTween = undefined
    this.tutorialPromptStage = undefined
    this.hideTutorialBanners()
  }

  /** The reset prompt takes precedence: the player is stuck until they act on it. */
  setHelpPopupVisible(visible: boolean): void {
    const shown = visible && this.shownHintText !== RESET_PROMPT
    this.helpPopup.container.setVisible(shown)
    this.promptLayer.setVisible(!shown)
  }

  getRoot(): Phaser.GameObjects.Container {
    return this.root
  }

  destroy(): void {
    this.stagedTutorialPrompts.reset()
    this.clearTypingTimer()
    this.scrollTween?.stop()
    this.scrollTween = undefined
    this.fadeTween?.stop()
    this.fadeTween = undefined
    this.root.destroy(true)
    this.popupGeometryMask.destroy()
    this.popupMaskGraphics.destroy()
  }

  private bannerForText(text: Phaser.GameObjects.Text): HintBanner | undefined {
    if (text === this.hintBanner.text) return this.hintBanner
    if (text === this.movePromptBanner.text) return this.movePromptBanner
    if (text === this.attackPromptBanner.text) return this.attackPromptBanner
    return undefined
  }

  private typeText(text: Phaser.GameObjects.Text, value: string): void {
    this.clearTypingTimer()
    const banner = this.bannerForText(text)
    if (banner && value) {
      sizeHintBanner(banner, value)
    }
    text.setText('')
    if (!value) return
    if (!this.scene.time?.addEvent) {
      text.setText(value)
      return
    }

    let charIndex = 0
    this.typingTimer = this.scene.time.addEvent({
      delay: TYPING_SPEED_MS,
      repeat: value.length - 1,
      callback: () => {
        charIndex++
        text.setText(value.slice(0, charIndex))
        if (charIndex === value.length) this.typingTimer = undefined
      },
    })
  }

  private clearTypingTimer(): void {
    this.typingTimer?.remove()
    this.typingTimer = undefined
  }
}
