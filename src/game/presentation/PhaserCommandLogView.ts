import type Phaser from 'phaser'
import type { CommandLogEntry } from '../commands/CommandLog.ts'
import { layoutCommandLog } from './commandLogLayout.ts'
import { COLOR_ERROR, COLOR_PROMPT, TERMINAL_FONT } from './uiTheme.ts'

const FONT_SIZE = 14
const LINE_HEIGHT = 20
/** The log shows this many rows; older rows are not shown. */
export const COMMAND_LOG_ROWS = 12
/** Fixed height of the log. */
export const COMMAND_LOG_HEIGHT = COMMAND_LOG_ROWS * LINE_HEIGHT
export const COMMAND_LOG_COLUMNS = 48
const RIGHT_X = 1824
const BOTTOM_Y = 1040
const DEPTH = 15

/** Bottom-right log of submitted commands; only rejected ones show their result, in red. */
export class PhaserCommandLogView {
  private container: Phaser.GameObjects.Container | undefined
  private scene: Phaser.Scene | undefined

  private readonly onContentChanged: () => void

  constructor(onContentChanged: () => void = () => {}) {
    this.onContentChanged = onContentChanged
  }

  mount(scene: Phaser.Scene): void {
    this.destroy()
    this.scene = scene
    this.container = scene.add.container(RIGHT_X, BOTTOM_Y).setDepth(DEPTH)
  }

  getContainer(): Phaser.GameObjects.Container | undefined {
    return this.container
  }

  render(entries: readonly CommandLogEntry[]): void {
    if (!this.scene || !this.container) return
    this.container.removeAll(true)
    const rows = layoutCommandLog(entries, COMMAND_LOG_COLUMNS, COMMAND_LOG_ROWS)
    rows.forEach((row, index) => {
      const y = -(rows.length - 1 - index) * LINE_HEIGHT
      const text = this.scene!.add
        .text(0, y, row.text, {
          fontFamily: TERMINAL_FONT,
          fontSize: FONT_SIZE,
          color: row.isError ? COLOR_ERROR : COLOR_PROMPT,
        })
        .setOrigin(1, 1)
      this.container!.add(text)
    })
    this.onContentChanged()
  }

  destroy(): void {
    this.container?.destroy()
    this.container = undefined
    this.scene = undefined
  }
}
