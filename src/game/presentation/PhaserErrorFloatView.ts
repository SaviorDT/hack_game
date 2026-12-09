import type Phaser from 'phaser'
import { COLOR_ERROR, TERMINAL_FONT } from './uiTheme.ts'
import { roomToScreenY } from './worldViewLayout.ts'

const FONT_SIZE = 16
const DEPTH = 22
/** Game time over which an error rises and fades out. */
export const ERROR_FLOAT_DURATION_MS = 3000
export const ERROR_FLOAT_RISE_PX = 60
/** Distance from the player's centre to the bottom of the error text, clearing the name label. */
export const ERROR_FLOAT_HEAD_OFFSET_PX = 112

/** Rise and opacity of a floating error after `ageMs` of game time. */
export function computeErrorFloat(ageMs: number): { rise: number; alpha: number; done: boolean } {
  const progress = Math.min(1, Math.max(0, ageMs / ERROR_FLOAT_DURATION_MS))
  return { rise: ERROR_FLOAT_RISE_PX * progress, alpha: 1 - progress, done: progress >= 1 }
}

interface FloatingError {
  readonly text: Phaser.GameObjects.Text
  readonly baseY: number
  ageMs: number
}

/** Red error text that drifts up from above the Player Character and fades, in game time. */
export class PhaserErrorFloatView {
  private container: Phaser.GameObjects.Container | undefined
  private scene: Phaser.Scene | undefined
  private floats: FloatingError[] = []

  private readonly onContentChanged: () => void

  constructor(onContentChanged: () => void = () => {}) {
    this.onContentChanged = onContentChanged
  }

  mount(scene: Phaser.Scene): void {
    this.destroy()
    this.scene = scene
    this.container = scene.add.container(0, 0).setDepth(DEPTH)
  }

  getContainer(): Phaser.GameObjects.Container | undefined {
    return this.container
  }

  /** Starts an error above a player standing at the given Room coordinates. */
  spawn(message: string, playerRoomX: number, playerRoomY: number): void {
    if (!this.scene || !this.container) return
    const baseY = roomToScreenY(playerRoomY) - ERROR_FLOAT_HEAD_OFFSET_PX
    const text = this.scene.add
      .text(playerRoomX, baseY, message, {
        fontFamily: TERMINAL_FONT,
        fontSize: FONT_SIZE,
        color: COLOR_ERROR,
        align: 'center',
      })
      .setOrigin(0.5, 1)
    this.container.add(text)
    this.floats.push({ text, baseY, ageMs: 0 })
    this.onContentChanged()
  }

  /** `gameDeltaMs` is already scaled by the Time Scale, so Command Mode slows the float. */
  update(gameDeltaMs: number): void {
    if (this.floats.length === 0) return
    for (const float of this.floats) {
      float.ageMs += gameDeltaMs
      const state = computeErrorFloat(float.ageMs)
      float.text.setY(float.baseY - state.rise).setAlpha(state.alpha)
    }
    const finished = this.floats.filter((float) => computeErrorFloat(float.ageMs).done)
    for (const float of finished) float.text.destroy()
    this.floats = this.floats.filter((float) => !finished.includes(float))
  }

  destroy(): void {
    this.floats = []
    this.container?.destroy()
    this.container = undefined
    this.scene = undefined
  }
}
