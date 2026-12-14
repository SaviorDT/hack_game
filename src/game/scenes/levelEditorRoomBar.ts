import type Phaser from 'phaser'
import {
  FONT_FAMILY,
  TEXT_COLOR,
  DIM_COLOR,
  ACCENT_COLOR,
  VALUE_COLOR,
  PANEL_BG,
} from './editorTheme.ts'
import {
  createDefaultRoomDefinition,
  getActiveRoomIds,
  getUnusedRoomIds,
  insertNewRoom,
  insertRoomFromUnused,
  isActiveRoom,
  removeRoomToUnused,
  renameUnusedRoom,
  validateRoomId,
  getRoomContentSnapshot,
} from '../content/roomRegistry.ts'
import { generateRoomSequenceSource } from '../content/roomSequenceSerializer.ts'
import { ROOM_LAYOUT } from '../content/roomConstants.ts'

/** Both rows sit between the editor title (y = 16) and the room view (y = 80). */
const ROW_Y = [38, 59] as const

export interface LevelEditorRoomBarScene {
  add: Phaser.GameObjects.GameObjectFactory
  getCurrentRoomId(): string
  syncCurrentRoomObjects(): unknown[]
  selectRoom(roomId: string, syncCurrent?: boolean): void
  selectPreviousRoom(): void
  selectNextRoom(): void
  enterPrefabMode(): void
}

export class LevelEditorRoomBar {
  private readonly scene: LevelEditorRoomBarScene
  private objects: Phaser.GameObjects.GameObject[] = []
  private modalObjects: Phaser.GameObjects.GameObject[] = []
  private cursor: { x: number; row: 0 | 1 } = { x: ROOM_LAYOUT.left, row: 0 }

  constructor(scene: LevelEditorRoomBarScene) {
    this.scene = scene
  }

  public build(): void {
    this.destroy()
    this.cursor = { x: ROOM_LAYOUT.left, row: 0 }
    this.buildActiveGroup()
    this.startSecondRow()
    this.buildUnusedGroup()
    this.place(this.button('SAVE SEQUENCE', '#2e7d32', TEXT_COLOR, () => void this.saveSequence(), 10), 12)
    this.place(this.button('PREFABS', '#00838f', '#d6d6d6', () => this.scene.enterPrefabMode(), 10))
  }

  private buildActiveGroup(): void {
    this.place(this.text('ROOM:', ACCENT_COLOR, 12), 5)
    this.place(this.button('◄', '#37474f', '#d6d6d6', () => this.scene.selectPreviousRoom()))

    for (const roomId of getActiveRoomIds()) {
      const selected = roomId === this.scene.getCurrentRoomId()
      this.place(this.button(
        roomId,
        selected ? '#0288d1' : '#263238',
        selected ? '#ffffff' : '#90a4ae',
        () => this.scene.selectRoom(roomId),
        10,
      ))
    }

    this.place(this.button('►', '#37474f', '#d6d6d6', () => this.scene.selectNextRoom()), 14)
    this.place(this.button('+ INSERT', '#00695c', TEXT_COLOR, () => this.openInsertModal()), 14)
    this.buildMembershipButton()
  }

  private buildMembershipButton(): void {
    if (!isActiveRoom(this.scene.getCurrentRoomId())) {
      this.place(this.button('+ INSERT TO GAME', '#2e7d32', TEXT_COLOR, () => this.insertCurrent(), 10), 14)
      return
    }
    const last = getActiveRoomIds().length <= 1
    this.place(this.button(
      '- REMOVE',
      last ? '#37474f' : '#b71c1c',
      last ? DIM_COLOR : TEXT_COLOR,
      () => this.removeCurrent(),
      10,
    ), 14)
  }

  private buildUnusedGroup(): void {
    this.place(this.text('UNUSED:', ACCENT_COLOR, 12))
    const unused = getUnusedRoomIds()
    if (unused.length === 0) this.place(this.text('(none)', DIM_COLOR, 10))

    for (const roomId of unused) {
      const selected = roomId === this.scene.getCurrentRoomId()
      this.place(this.button(
        roomId,
        selected ? '#e65100' : '#37474f',
        selected ? '#ffffff' : '#ffb74d',
        () => this.scene.selectRoom(roomId),
        10,
      ))
    }
  }

  /** Positions an object at the cursor, wrapping to the second row past the room's right edge. */
  private place(object: Phaser.GameObjects.Text, gap = 6): void {
    if (this.cursor.x + object.width > ROOM_LAYOUT.right) this.startSecondRow()
    object.setPosition(this.cursor.x, ROW_Y[this.cursor.row])
    this.cursor.x += object.width + gap
    this.objects.push(object)
  }

  private startSecondRow(): void {
    if (this.cursor.row === 0) this.cursor = { x: ROOM_LAYOUT.left, row: 1 }
  }

  public refresh(): void {
    this.build()
  }

  public destroy(): void {
    for (const object of [...this.objects, ...this.modalObjects]) object.destroy()
    this.objects = []
    this.modalObjects = []
  }

  private removeCurrent(): void {
    const roomId = this.scene.getCurrentRoomId()
    const active = [...getActiveRoomIds()]
    const removedIndex = active.indexOf(roomId)
    const adjacent = removedIndex >= 0
      ? active[removedIndex + 1] ?? active[removedIndex - 1]
      : active[0]
    if (!removeRoomToUnused(roomId)) return
    this.scene.selectRoom(adjacent)
    this.build()
  }

  private insertCurrent(): void {
    this.insertUnusedRoom(this.scene.getCurrentRoomId())
  }

  private insertUnusedRoom(roomId: string): void {
    this.openPositionModal(roomId, true, (finalRoomId, anchor) => {
      this.scene.syncCurrentRoomObjects()
      if (finalRoomId !== roomId) {
        const renamed = renameUnusedRoom(roomId, finalRoomId)
        if (!renamed.ok) return
      }
      if (!insertRoomFromUnused(finalRoomId, anchor)) return
      this.closeInsertModal()
      this.scene.selectRoom(finalRoomId, false)
      this.build()
    })
  }

  private openInsertModal(): void {
    this.closeInsertModal()
    const overlay = this.scene.add.rectangle(960, 540, 1920, 1080, 0x000000, 0.72)
      .setDepth(90)
      .setInteractive()
    this.modalObjects.push(overlay)

    const panel = this.scene.add.rectangle(960, 540, 760, 420, PANEL_BG, 1)
      .setStrokeStyle(2, 0x4fc3f7, 1)
      .setDepth(91)
    this.modalObjects.push(panel)
    this.modalObjects.push(this.modalText(960, 378, 'INSERT LEVEL', ACCENT_COLOR, 18, 91))

    let y = 455
    for (const roomId of getUnusedRoomIds()) {
      const pill = this.modalButton(960, y, roomId, '#37474f', '#ffb74d', () => this.insertUnusedRoom(roomId))
      this.modalObjects.push(pill)
      y += 55
    }

    this.modalObjects.push(this.modalButton(960, y, '+ NEW EMPTY LEVEL', '#2e7d32', TEXT_COLOR, () => {
      const defaultId = `custom_room_${Date.now().toString(36)}`
      this.openPositionModal(defaultId, false, (finalRoomId, anchor) => {
        const definition = createDefaultRoomDefinition(finalRoomId)
        if (!insertNewRoom(definition, anchor)) return
        this.closeInsertModal()
        this.scene.selectRoom(finalRoomId)
        this.build()
      })
    }))
    y += 55
    this.modalObjects.push(this.modalButton(960, y, 'CANCEL', '#37474f', TEXT_COLOR, () => this.closeInsertModal()))
  }

  private closeInsertModal(): void {
    for (const object of this.modalObjects) object.destroy()
    this.modalObjects = []
  }

  private async saveSequence(): Promise<void> {
    this.scene.syncCurrentRoomObjects()
    const source = generateRoomSequenceSource(
      getActiveRoomIds(),
      getUnusedRoomIds(),
      getRoomContentSnapshot(),
    )
    try {
      const response = await fetch('/api/save-room-sequence', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: source }),
      })
      if (!response.ok) throw new Error(`Server returned ${response.status}: ${response.statusText}`)
      const result = await response.json()
      if (!result.success) throw new Error(result.error ?? 'Unknown save sequence error')
      this.showSaveStatus('SEQUENCE SAVED', '#2e7d32')
    } catch (error) {
      console.error('Failed to save room sequence:', error)
      this.showSaveStatus('SAVE FAILED', '#b71c1c')
    }
  }

  private showSaveStatus(label: string, background: string): void {
    this.place(this.button(label, background, TEXT_COLOR, () => undefined, 10))
  }

  private openPositionModal(
    initialRoomId: string,
    allowCurrentIdOnValidate: boolean,
    onInsert: (finalRoomId: string, anchor: string | undefined) => void,
  ): void {
    this.closeInsertModal()

    let pendingRoomId = initialRoomId
    const active = [...getActiveRoomIds()]
    const panelHeight = 220 + active.length * 46
    const panelTop = 540 - panelHeight / 2
    this.modalObjects.push(
      this.scene.add.rectangle(960, 540, 1920, 1080, 0x000000, 0.72)
        .setDepth(90)
        .setInteractive(),
    )
    this.modalObjects.push(
      this.scene.add.rectangle(960, 540, 760, panelHeight, PANEL_BG, 1)
        .setStrokeStyle(2, 0x4fc3f7, 1)
        .setDepth(91),
    )

    const titleText = this.modalText(960, panelTop + 26, `INSERT ${pendingRoomId} AFTER`, ACCENT_COLOR, 16, 91)
    const nameText = this.modalText(620, panelTop + 68, `NAME: ${pendingRoomId}`, VALUE_COLOR, 12, 91).setOrigin(0, 0)
    const errorText = this.modalText(960, panelTop + 104, '', '#e3595b', 10, 91)
    const renameBtn = this.modalButton(1245, panelTop + 60, 'RENAME', '#37474f', TEXT_COLOR, () => {
      const result = this.promptRoomRename(
        pendingRoomId,
        allowCurrentIdOnValidate ? initialRoomId : undefined,
      )
      if (!result) return
      if (!result.ok) {
        errorText.setText(result.error)
        return
      }
      pendingRoomId = result.id
      titleText.setText(`INSERT ${pendingRoomId} AFTER`)
      nameText.setText(`NAME: ${pendingRoomId}`)
      errorText.setText('')
    })
    this.modalObjects.push(titleText, nameText, errorText, renameBtn)

    let y = panelTop + 138
    for (const anchor of active) {
      this.modalObjects.push(this.modalButton(
        960,
        y,
        anchor,
        '#263238',
        '#90a4ae',
        () => onInsert(pendingRoomId, anchor),
      ))
      y += 46
    }

    this.modalObjects.push(this.modalButton(
      960,
      y,
      'CANCEL',
      '#37474f',
      TEXT_COLOR,
      () => this.closeInsertModal(),
    ))
  }

  private promptRoomRename(
    currentName: string,
    allowedExistingId?: string,
  ): ReturnType<typeof validateRoomId> | null {
    const input = window.prompt('Enter room name (lowercase, no spaces):', currentName)
    if (input === null) return null
    return validateRoomId(input, allowedExistingId)
  }

  private text(
    label: string,
    color: string,
    size: number,
  ): Phaser.GameObjects.Text {
    return this.scene.add.text(0, 0, label, {
      fontFamily: FONT_FAMILY,
      fontSize: size,
      color,
    }).setOrigin(0, 0).setDepth(50)
  }

  private button(
    label: string,
    background: string,
    color: string,
    onClick: () => void,
    size = 12,
  ): Phaser.GameObjects.Text {
    const object = this.scene.add.text(0, 0, label, {
      fontFamily: FONT_FAMILY,
      fontSize: size,
      color,
      backgroundColor: background,
      padding: { x: 7, y: 4 },
    }).setOrigin(0, 0).setDepth(50).setInteractive({ useHandCursor: true })
    object.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      pointer.event?.stopPropagation?.()
      onClick()
    })
    return object
  }

  private modalText(
    x: number,
    y: number,
    label: string,
    color: string,
    size: number,
    depth: number,
  ): Phaser.GameObjects.Text {
    return this.scene.add.text(x, y, label, {
      fontFamily: FONT_FAMILY,
      fontSize: size,
      color,
    }).setOrigin(0.5, 0).setDepth(depth)
  }

  private modalButton(
    x: number,
    y: number,
    label: string,
    background: string,
    color: string,
    onClick: () => void,
  ): Phaser.GameObjects.Text {
    const object = this.scene.add.text(x, y, label, {
      fontFamily: FONT_FAMILY,
      fontSize: 12,
      color,
      backgroundColor: background,
      padding: { x: 14, y: 8 },
    }).setOrigin(0.5, 0).setDepth(92).setInteractive({ useHandCursor: true })
    object.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      pointer.event?.stopPropagation?.()
      onClick()
    })
    return object
  }
}
