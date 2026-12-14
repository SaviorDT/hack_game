import type Phaser from 'phaser'
import { ROOM_LAYOUT } from '../content/roomConstants.ts'
import {
  BOSS_INTRO_TITLE,
  BOSS_INTRO_WARNING,
  bossIntroEvents,
  bossIntroFrame,
  type BossIntroEvent,
  type BossReveal,
} from './bossIntroTimeline.ts'
import { gameSoundEngine, type SoundPlayer } from './SoundEngine.ts'
import { COLOR_ERROR, COLOR_WHITE, TERMINAL_FONT } from './uiTheme.ts'
import { WORLD_VIEW_OFFSET_Y } from './worldViewLayout.ts'

/** Height of each letterbox bar (px). Tunable. */
export const BOSS_INTRO_BAR_HEIGHT = 150
/** Each typed title character shakes the world camera this long (ms) and this hard (share of the view). Tunable. */
export const BOSS_INTRO_SHAKE = { durationMs: 140, intensity: 0.008 } as const

/** Above the room view and its ambience (vignette at 7), so the letterbox covers the world. */
const LETTERBOX_DEPTH = 1000
const BAR_COLOR = 0x000000
const EDGE_COLOR = 0xe3595b
const EDGE_WIDTH = 3
const BOSS_RED = 0xff2a2a
const TITLE_LETTER_SPACING = 24
/** Phaser 4 `TintModes`: MULTIPLY (the usual tint) and FILL (the tint colour replaces the texture's). */
const TINT_MODE = { multiply: 0, fill: 1 } as const

type TintableImage = Phaser.GameObjects.Image & {
  setTintMode?: (mode: number) => unknown
}

/** The Boss as drawn: its sprite and name tag. */
export interface BossDisplay {
  readonly sprite?: Phaser.GameObjects.Image
  readonly label?: Phaser.GameObjects.Text
}

export interface BossIntroOptions {
  readonly boss: BossDisplay
  readonly mainCamera: Phaser.Cameras.Scene2D.Camera
  /** Starts a world-only glitch burst of `strength` (0 to 1); the letterbox is on the world camera, so it tears too. */
  readonly glitch: (strength: number) => void
}

type Positionable = Phaser.GameObjects.GameObject & {
  setScrollFactor(x: number, y?: number): unknown
  setDepth(depth: number): unknown
}

/**
 * The Boss Intro: a letterbox that pops in over the room the moment the scroll into the Boss's room ends, types a
 * warning and the Boss's name (each letter shaking the camera), then three glitches, small, small and big, reveal
 * the Boss, red then as usual. It is drawn by the world camera, fixed to the screen, so the world glitch tears it with
 * the room while the UI stays intact. Drawing and sound only; the scene keeps the game still while it plays.
 */
export class BossIntroView {
  private elapsedMs = 0
  private objects: Positionable[] = []
  private warning?: Phaser.GameObjects.Text
  private title?: Phaser.GameObjects.Text
  private options?: BossIntroOptions
  private reveal: BossReveal = 'hidden'
  private finished = false
  private readonly sound: SoundPlayer

  constructor(sound: SoundPlayer = gameSoundEngine) {
    this.sound = sound
  }

  /** Hides the Boss and its name tag, so it does not show while the room scrolls in. */
  static hideBoss(boss: BossDisplay): void {
    boss.sprite?.setVisible(false)
    boss.label?.setVisible(false)
  }

  start(scene: Phaser.Scene, options: BossIntroOptions): void {
    this.options = options
    this.elapsedMs = 0
    this.finished = false
    this.reveal = 'hidden'
    BossIntroView.hideBoss(options.boss)
    this.buildLetterbox(scene)
    this.fire(bossIntroEvents(-Infinity, 0))
  }

  /** Letterbox objects, drawn by the world camera; they must not be registered as UI elements. */
  getObjects(): readonly Phaser.GameObjects.GameObject[] {
    return this.objects
  }

  /** Advances the intro by `deltaMs` (real time); true once it has finished and the letterbox is gone. */
  update(deltaMs: number): boolean {
    if (this.finished) return true
    const previous = this.elapsedMs
    this.elapsedMs += deltaMs
    this.fire(bossIntroEvents(previous, this.elapsedMs))
    const frame = bossIntroFrame(this.elapsedMs)
    this.warning?.setText(BOSS_INTRO_WARNING.slice(0, frame.warningChars))
    this.title?.setText(BOSS_INTRO_TITLE.slice(0, frame.titleChars))
    this.applyReveal(frame.bossReveal)
    if (!frame.letterbox) this.removeLetterbox()
    if (frame.done) this.finish()
    return this.finished
  }

  /** Ends the intro at once: removes the letterbox and shows the Boss as usual. Safe to call more than once. */
  finish(): void {
    if (this.finished) return
    this.finished = true
    this.removeLetterbox()
    this.applyReveal('normal')
  }

  private removeLetterbox(): void {
    for (const object of this.objects) object.destroy()
    this.objects = []
    this.warning = undefined
    this.title = undefined
  }

  private fire(events: readonly BossIntroEvent[]): void {
    for (const event of events) {
      if (event.sound) this.sound.play(event.sound)
      if (event.shake) this.options?.mainCamera.shake(BOSS_INTRO_SHAKE.durationMs, BOSS_INTRO_SHAKE.intensity)
      if (event.glitch !== undefined) this.options?.glitch(event.glitch)
    }
  }

  private applyReveal(reveal: BossReveal): void {
    if (reveal === this.reveal) return
    this.reveal = reveal
    const { sprite, label } = this.options?.boss ?? {}
    const image = sprite as TintableImage | undefined
    if (reveal === 'red') {
      image?.setTint(BOSS_RED)
      image?.setTintMode?.(TINT_MODE.fill)
      image?.setVisible(true)
      return
    }
    if (reveal === 'normal') {
      image?.setTintMode?.(TINT_MODE.multiply)
      image?.clearTint()
      image?.setVisible(true)
      label?.setVisible(true)
    }
  }

  private buildLetterbox(scene: Phaser.Scene): void {
    const width = scene.scale?.width ?? ROOM_LAYOUT.width
    const top = WORLD_VIEW_OFFSET_Y
    const bottom = WORLD_VIEW_OFFSET_Y + ROOM_LAYOUT.height
    const bars = scene.add.graphics()
    bars.fillStyle(BAR_COLOR, 1)
    bars.fillRect(0, top, width, BOSS_INTRO_BAR_HEIGHT)
    bars.fillRect(0, bottom - BOSS_INTRO_BAR_HEIGHT, width, BOSS_INTRO_BAR_HEIGHT)
    bars.fillStyle(EDGE_COLOR, 1)
    bars.fillRect(0, top + BOSS_INTRO_BAR_HEIGHT - EDGE_WIDTH, width, EDGE_WIDTH)
    bars.fillRect(0, bottom - BOSS_INTRO_BAR_HEIGHT, width, EDGE_WIDTH)

    this.warning = typedLine(scene, width / 2, top + BOSS_INTRO_BAR_HEIGHT / 2, BOSS_INTRO_WARNING, {
      fontFamily: TERMINAL_FONT,
      fontSize: '24px',
      color: COLOR_ERROR,
    })
    this.title = typedLine(
      scene,
      width / 2,
      bottom - BOSS_INTRO_BAR_HEIGHT / 2,
      BOSS_INTRO_TITLE,
      { fontFamily: TERMINAL_FONT, fontSize: '64px', color: COLOR_WHITE },
      TITLE_LETTER_SPACING,
    )

    this.objects = [bars, this.warning, this.title] as Positionable[]
    for (const object of this.objects) {
      object.setScrollFactor(0)
      object.setDepth(LETTERBOX_DEPTH)
    }
  }
}

/**
 * An empty text line that will be typed out to `fullText`, centred on `centerX` as it will be once complete: it is
 * measured full, then anchored at its left edge, so the letters do not shift while it types.
 */
function typedLine(
  scene: Phaser.Scene,
  centerX: number,
  y: number,
  fullText: string,
  style: Phaser.Types.GameObjects.Text.TextStyle,
  letterSpacing = 0,
): Phaser.GameObjects.Text {
  const text = scene.add.text(centerX, y, fullText, style)
  if (letterSpacing) text.setLetterSpacing?.(letterSpacing)
  text.setOrigin(0, 0.5)
  text.setX(centerX - (text.width ?? 0) / 2)
  return text.setText('')
}
