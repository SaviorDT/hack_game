import type Phaser from 'phaser'
import { ROOM_LAYOUT } from '../content/roomConstants.ts'
import { exitSideOf, type ExitSide } from '../domain/RoomTravel.ts'
import type { WorldState } from '../domain/WorldState.ts'
import { PhaserRoomView } from './PhaserRoomView.ts'

/** How long the camera takes to scroll from one room to the next (ms). Tunable. */
export const ROOM_SCROLL_MS = 550

/** Screen offsets of the two cameras during a scroll: the room being left and the room being entered. */
export interface ScrollOffsets {
  readonly enteringX: number
  readonly enteringY: number
  readonly leavingX: number
  readonly leavingY: number
}

const DIRECTION: Readonly<Record<ExitSide, { readonly x: number; readonly y: number }>> = {
  right: { x: 1, y: 0 },
  left: { x: -1, y: 0 },
  bottom: { x: 0, y: 1 },
  top: { x: 0, y: -1 },
}

export function easeInOutCubic(t: number): number {
  const clamped = Math.min(1, Math.max(0, t))
  return clamped < 0.5 ? 4 * clamped ** 3 : 1 - (-2 * clamped + 2) ** 3 / 2
}

/**
 * Where both rooms sit on screen at `progress` (0 to 1) of a scroll through the `side` wall: the room being entered
 * slides in from that side while the room being left slides out the other way, `distance` px apart (room to room).
 */
export function scrollOffsetsAt(progress: number, side: ExitSide, distance: { x: number; y: number }): ScrollOffsets {
  const eased = easeInOutCubic(progress)
  const direction = DIRECTION[side]
  const dx = direction.x * distance.x
  const dy = direction.y * distance.y
  return {
    enteringX: dx * (1 - eased),
    enteringY: dy * (1 - eased),
    leavingX: -dx * eased,
    leavingY: -dy * eased,
  }
}

export interface RoomScrollOptions {
  readonly scene: Phaser.Scene
  readonly mainCamera: Phaser.Cameras.Scene2D.Camera
  readonly uiCamera?: Phaser.Cameras.Scene2D.Camera
  /** The world as it is now, with `currentRoomId` set to the room being left, for drawing that room. */
  readonly leavingState: WorldState
  readonly side: ExitSide
  /** Room to room: how far apart the two rooms are drawn, so their walls meet. */
  readonly distance: { x: number; y: number }
  /** Overlay objects drawn by the UI camera that belong to the room being entered (labels); they slide with it. */
  readonly overlayElements: readonly Phaser.GameObjects.GameObject[]
  /** The player, drawn in the room being entered: carried from where they left to where they come in. */
  readonly player?: {
    readonly sprite: Phaser.GameObjects.Image
    readonly label?: Phaser.GameObjects.Text
    readonly from: { x: number; y: number }
    readonly to: { x: number; y: number }
  }
  /** The colour behind the rooms; the main camera gets it back when the scroll ends. */
  readonly backgroundColor: string
}

type Positioned = Phaser.GameObjects.GameObject & { x: number; y: number; setPosition(x: number, y: number): unknown }

function isPositioned(object: Phaser.GameObjects.GameObject): object is Positioned {
  const candidate = object as Partial<Positioned>
  return typeof candidate.x === 'number' && typeof candidate.y === 'number' && typeof candidate.setPosition === 'function'
}

/**
 * A Metroid-style screen scroll between two rooms. The room being left is drawn once more by a second room view
 * seen through its own camera; both cameras scroll across while the game stands still. The player is carried
 * from the doorway they left through to the spot they come in at.
 */
export class RoomScrollTransition {
  private elapsedMs = 0
  private readonly leavingView = new PhaserRoomView()
  private readonly leavingCamera: Phaser.Cameras.Scene2D.Camera
  private readonly overlayHome = new Map<Positioned, { x: number; y: number }>()
  /** The main camera's scroll before the scroll began; both cameras scroll relative to it. */
  private readonly baseScroll: { x: number; y: number }
  private finished = false
  private readonly options: RoomScrollOptions

  constructor(options: RoomScrollOptions) {
    this.options = options
    const { scene, mainCamera, uiCamera } = options
    const before = new Set(scene.children.getChildren())
    this.leavingView.mount(scene, options.leavingState, false)
    const leavingObjects = scene.children.getChildren().filter((child) => !before.has(child))

    this.baseScroll = { x: mainCamera.scrollX, y: mainCamera.scrollY }
    this.leavingCamera = scene.cameras.add(mainCamera.x, mainCamera.y, mainCamera.width, mainCamera.height)
    // Drawn first and filling the screen with the background; the main camera then draws the room being entered over
    // it with no background of its own, so where the two rooms meet the player (main camera) stays on top.
    this.leavingCamera.setBackgroundColor(options.backgroundColor)
    const cameras = scene.cameras.cameras
    cameras.splice(cameras.indexOf(this.leavingCamera), 1)
    cameras.splice(Math.max(0, cameras.indexOf(mainCamera)), 0, this.leavingCamera)
    mainCamera.setBackgroundColor('rgba(0,0,0,0)')

    for (const child of before) {
      this.leavingCamera.ignore(child)
    }
    for (const child of leavingObjects) {
      mainCamera.ignore(child)
      uiCamera?.ignore(child)
    }
    for (const element of options.overlayElements) {
      if (isPositioned(element)) {
        this.overlayHome.set(element, { x: element.x, y: element.y })
      }
    }
    this.apply(0)
  }

  /** Advances the scroll; true once it has finished and everything is back in place. */
  update(deltaMs: number): boolean {
    if (this.finished) {
      return true
    }
    this.elapsedMs += deltaMs
    const progress = Math.min(1, this.elapsedMs / ROOM_SCROLL_MS)
    this.apply(progress)
    if (progress >= 1) {
      this.finish()
    }
    return this.finished
  }

  /** Ends the scroll at once: removes the room being left and puts the cameras and labels back. */
  finish(): void {
    if (this.finished) {
      return
    }
    this.finished = true
    const { scene, mainCamera } = this.options
    this.leavingView.destroy()
    scene.cameras.remove(this.leavingCamera, true)
    mainCamera.setScroll(this.baseScroll.x, this.baseScroll.y)
    mainCamera.setBackgroundColor(this.options.backgroundColor)
    for (const [element, home] of this.overlayHome) {
      element.setPosition(home.x, home.y)
    }
    const player = this.options.player
    if (player) {
      player.sprite.setPosition(player.to.x, player.to.y)
    }
  }

  private apply(progress: number): void {
    const { side, distance, mainCamera, player } = this.options
    const offsets = scrollOffsetsAt(progress, side, distance)
    // Both cameras cover the whole screen; scrolling them the other way slides their rooms across it.
    mainCamera.setScroll(this.baseScroll.x - offsets.enteringX, this.baseScroll.y - offsets.enteringY)
    this.leavingCamera.setScroll(this.baseScroll.x - offsets.leavingX, this.baseScroll.y - offsets.leavingY)

    // Carried from the doorway (in the entering room's coordinates) to where the player comes in.
    let carryX = 0
    let carryY = 0
    if (player) {
      const eased = easeInOutCubic(progress)
      const direction = DIRECTION[side]
      const startX = player.from.x - direction.x * distance.x
      const startY = player.from.y - direction.y * distance.y
      const x = startX + (player.to.x - startX) * eased
      const y = startY + (player.to.y - startY) * eased
      player.sprite.setPosition(x, y)
      carryX = x - player.to.x
      carryY = y - player.to.y
    }
    for (const [element, home] of this.overlayHome) {
      const extraX = player && element === player.label ? carryX : 0
      const extraY = player && element === player.label ? carryY : 0
      element.setPosition(home.x + offsets.enteringX + extraX, home.y + offsets.enteringY + extraY)
    }
  }
}

/** Room to room distance on screen: one room's floor plus the two masonry rims where the rooms meet. */
export function roomScrollDistance(): { x: number; y: number } {
  const { left, top, right, bottom } = ROOM_LAYOUT
  return { x: right - left + 40, y: bottom - top + 44 }
}

export interface BeginRoomScrollOptions {
  readonly scene: Phaser.Scene
  readonly mainCamera: Phaser.Cameras.Scene2D.Camera
  readonly uiCamera?: Phaser.Cameras.Scene2D.Camera
  readonly roomView: PhaserRoomView
  /** The world just after the player went through an Exit. */
  readonly state: WorldState
  readonly fromRoomId: string
  readonly playerId: string
  /** Where the player was drawn in the room they left, on the frame before. */
  readonly playerFrom?: { x: number; y: number }
  readonly backgroundColor: string
}

/**
 * Starts a scroll from `fromRoomId` to the current room when the player walked through one of its Exits; undefined
 * for any other change of room (a load or reset), which keeps the instant cut.
 */
export function beginRoomScroll(options: BeginRoomScrollOptions): RoomScrollTransition | undefined {
  const { state, fromRoomId } = options
  const from = state.rooms.find((room) => room.id === fromRoomId)
  const exit = from?.exits.find((candidate) => candidate.targetRoomId === state.currentRoomId && !candidate.endsGame)
  if (!from || !exit || state.outcome !== 'playing') {
    return undefined
  }
  const playerState = state.worldObjects.find((object) => object.id === options.playerId)?.state as
    | { x?: unknown; y?: unknown }
    | undefined
  const display = options.roomView.getObjectDisplay(options.playerId)
  const to = typeof playerState?.x === 'number' && typeof playerState.y === 'number' ? { x: playerState.x, y: playerState.y } : undefined
  return new RoomScrollTransition({
    scene: options.scene,
    mainCamera: options.mainCamera,
    uiCamera: options.uiCamera,
    leavingState: { ...state, currentRoomId: fromRoomId },
    side: exitSideOf(from, exit),
    distance: roomScrollDistance(),
    overlayElements: options.roomView.getOverlayElements(),
    player:
      display.sprite && to && options.playerFrom
        ? { sprite: display.sprite, label: display.label, from: options.playerFrom, to }
        : undefined,
    backgroundColor: options.backgroundColor,
  })
}
