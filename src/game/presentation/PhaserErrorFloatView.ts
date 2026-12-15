import type Phaser from 'phaser'
import { COLOR_ERROR, TERMINAL_FONT } from './uiTheme.ts'
import { roomToScreenY } from './worldViewLayout.ts'

const FONT_SIZE = 16
const DEPTH = 22
/** Real time over which an error rises and fades out. */
export const ERROR_FLOAT_DURATION_MS = 3000
export const ERROR_FLOAT_RISE_PX = 60
/** Shown when a held weapon strikes a target it cannot hurt. */
export const IMMUNE_MESSAGE = 'immune'
/** Distance from the player's centre to the bottom of the error text, clearing the name label. */
export const ERROR_FLOAT_HEAD_OFFSET_PX = 112

/** Rise and opacity of a floating error after `ageMs` of real time. */
export function computeErrorFloat(ageMs: number): { rise: number; alpha: number; done: boolean } {
  const progress = Math.min(1, Math.max(0, ageMs / ERROR_FLOAT_DURATION_MS))
  return { rise: ERROR_FLOAT_RISE_PX * progress, alpha: 1 - progress, done: progress >= 1 }
}

interface FloatingError {
  readonly text: Phaser.GameObjects.Text
  readonly baseY: number
  ageMs: number
}

/** Red error text that drifts up from above the Player Character and fades, in real time. */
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

  /**
   * Starts an error above a player standing at the given Room coordinates. It replaces the same message if that has
   * not yet risen clear of it, so repeated attacks do not pile up unreadable text.
   */
  spawn(message: string, playerRoomX: number, playerRoomY: number): void {
    if (!this.scene || !this.container) return
    this.removeFloats((float) => float.text.text === message && computeErrorFloat(float.ageMs).rise < FONT_SIZE)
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

  /** `deltaMs` is the unscaled frame delta, so Command Mode does not slow the float. */
  update(deltaMs: number): void {
    if (this.floats.length === 0) return
    for (const float of this.floats) {
      float.ageMs += deltaMs
      const state = computeErrorFloat(float.ageMs)
      float.text.setY(float.baseY - state.rise).setAlpha(state.alpha)
    }
    this.removeFloats((float) => computeErrorFloat(float.ageMs).done)
  }

  private removeFloats(shouldRemove: (float: FloatingError) => boolean): void {
    const removed = this.floats.filter(shouldRemove)
    for (const float of removed) float.text.destroy()
    this.floats = this.floats.filter((float) => !removed.includes(float))
  }

  destroy(): void {
    this.floats = []
    this.container?.destroy()
    this.container = undefined
    this.scene = undefined
  }
}
