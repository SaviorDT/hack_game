import type Phaser from 'phaser'
import { ROOM_LAYOUT } from '../content/roomConstants.ts'
import type { ExitSide } from '../domain/RoomTravel.ts'

/** How a doorway looks: an open Exit, a locked one (barred), or the way the player came in. */
export type DoorwayLook = 'open' | 'locked' | 'entrance'

/** Doorway opening along its wall (px): a little taller than an Exit zone. */
export const DOORWAY_SPAN = 168

/** How far the room's masonry rim reaches outside the floor on each side (see `drawRoomBackdrop`). */
const RIM = { left: 20, right: 20, top: 12, bottom: 32 } as const
/** How far into the floor the opening is cut, so it reads as a gap in the wall. */
const INSET = 12

const FLOOR = 0x26343d
const FLOOR_STONE = 0x2b3d47
const JAMB = 0x52636a
const OPEN_ACCENT = 0xa7dcc5
const LOCKED_ACCENT = 0xe07a72

interface Rect {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
}

/** The gap cut through the room's wall for a doorway on `side`, centred at `along` (y for side walls, x otherwise). */
export function doorwayRect(side: ExitSide, along: number): Rect {
  const { left, top, right, bottom } = ROOM_LAYOUT
  const half = DOORWAY_SPAN / 2
  switch (side) {
    case 'right':
      return { x: right - INSET, y: along - half, w: INSET + RIM.right, h: DOORWAY_SPAN }
    case 'left':
      return { x: left - RIM.left, y: along - half, w: INSET + RIM.left, h: DOORWAY_SPAN }
    case 'top':
      return { x: along - half, y: top - RIM.top, w: DOORWAY_SPAN, h: INSET + RIM.top }
    case 'bottom':
      return { x: along - half, y: bottom - INSET, w: DOORWAY_SPAN, h: INSET + RIM.bottom }
  }
}

/**
 * Cuts a doorway through the room's wall: floor running out through the rim, with stone jambs either side. A locked
 * Exit is barred across the gap; an open one has a chevron on the floor pointing through it.
 */
export function drawDoorway(g: Phaser.GameObjects.Graphics, side: ExitSide, along: number, look: DoorwayLook): void {
  const gap = doorwayRect(side, along)
  const vertical = side === 'left' || side === 'right'
  g.fillStyle(FLOOR, 1).fillRect(gap.x, gap.y, gap.w, gap.h)
  g.fillStyle(FLOOR_STONE, 1).fillRect(gap.x + 2, gap.y + 2, gap.w - 4, gap.h - 4)
  g.fillStyle(JAMB, 1)
  if (vertical) {
    g.fillRect(gap.x, gap.y - 6, gap.w, 6).fillRect(gap.x, gap.y + gap.h, gap.w, 6)
  } else {
    g.fillRect(gap.x - 6, gap.y, 6, gap.h).fillRect(gap.x + gap.w, gap.y, 6, gap.h)
  }

  if (look === 'locked') {
    g.fillStyle(LOCKED_ACCENT, 0.14).fillRect(gap.x, gap.y, gap.w, gap.h)
    g.fillStyle(LOCKED_ACCENT, 1)
    for (let bar = 0; bar < 3; bar++) {
      const offset = 4 + bar * ((vertical ? gap.w : gap.h) - 14) / 2
      if (vertical) {
        g.fillRect(gap.x + offset, gap.y, 6, gap.h)
      } else {
        g.fillRect(gap.x, gap.y + offset, gap.w, 6)
      }
    }
  } else if (look === 'open') {
    drawChevron(g, side, along)
  }
}

/** A floor arrow just inside the room, pointing out through an open doorway. */
function drawChevron(g: Phaser.GameObjects.Graphics, side: ExitSide, along: number): void {
  const { left, top, right, bottom } = ROOM_LAYOUT
  const reach = 40
  const size = 12
  g.lineStyle(4, OPEN_ACCENT, 0.85)
  switch (side) {
    case 'right':
      g.lineBetween(right - reach, along - size, right - reach + size, along).lineBetween(right - reach + size, along, right - reach, along + size)
      return
    case 'left':
      g.lineBetween(left + reach, along - size, left + reach - size, along).lineBetween(left + reach - size, along, left + reach, along + size)
      return
    case 'top':
      g.lineBetween(along - size, top + reach, along, top + reach - size).lineBetween(along, top + reach - size, along + size, top + reach)
      return
    case 'bottom':
      g.lineBetween(along - size, bottom - reach, along, bottom - reach + size).lineBetween(along, bottom - reach + size, along + size, bottom - reach)
  }
}
