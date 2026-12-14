import type Phaser from 'phaser'
import { ROOM_THEMES, roomThemeName } from './roomTheme.ts'
import { ROOM_LAYOUT } from '../content/roomConstants.ts'

/** Where the wall sconces' flames are, so ambient light and embers can be drawn at them. */
export function torchFlames(): readonly { x: number; y: number }[] {
  const { left, top, right } = ROOM_LAYOUT
  return [left + 170, left + (right - left) / 2, right - 170].map((x) => ({ x, y: top + 14 }))
}

/** Decorative geometry only: the domain still owns all room boundaries. */
export function drawRoomBackdrop(g: Phaser.GameObjects.Graphics, roomId?: string | null): void {
  const name = roomThemeName(roomId)
  const theme = ROOM_THEMES[name]
  const { left, top, right, bottom } = ROOM_LAYOUT
  const width = right - left
  const height = bottom - top
  const rect = (x: number, y: number, w: number, h: number, color: number, alpha = 1) =>
    g.fillStyle(color, alpha).fillRect(x, y, w, h)

  // Raised masonry rim and a dark foundation beneath the floor.
  rect(left - 20, top - 12, width + 40, height + 44, 0x080f17)
  rect(left - 12, top - 8, width + 24, height + 24, theme.rim)
  rect(left, top, width, height, theme.floor)
  const stones = theme.stones
  const { tileWidth, tileHeight } = theme
  for (let row = 0, y = top; y < bottom; row++, y += tileHeight) {
    for (let col = 0, x = left - (row % 2) * (tileWidth / 2); x < right; col++, x += tileWidth) {
      const x0 = Math.max(left, x)
      const w = Math.min(right, x + tileWidth) - x0
      const h = Math.min(tileHeight, bottom - y)
      rect(x0 + 2, y + 2, w - 4, h - 4, stones[(row * 7 + col * 3) % stones.length])
      rect(x0 + 4, y + 3, Math.max(0, w - 8), 2, theme.trim, 0.16)
      rect(x0 + 3, y + h - 5, Math.max(0, w - 6), 2, 0x111f29, 0.45)
      // Sparse chips and moss use deterministic placement, stable across restarts.
      if (name !== 'storage' && (row * 11 + col * 7) % 13 === 0 && w > 40) {
        rect(x0 + 14, y + 20, 16, 3, 0x172b32, 0.7)
        rect(x0 + 27, y + 23, 3, 9, 0x172b32, 0.7)
      }
      if (name === 'dungeon' && (row + col * 3) % 17 === 0 && w > 40) {
        rect(x0 + 6, y + h - 10, 18, 5, 0x42594b, 0.65)
      }
    }
  }
  // North wall faces give a shallow, fixed-camera sense of height.
  for (let x = left; x < right; x += 108) {
    const w = Math.min(108, right - x)
    rect(x + 2, top, w - 4, 26, theme.wallTop)
    rect(x + 2, top + 26, w - 4, 30, theme.wallFace)
    rect(x + 4, top + 2, w - 8, 3, theme.highlight)
    rect(x + 2, top + 53, w - 4, 3, 0x1a2a35)
  }
  // Contact shadows stay inside the walkable boundary and introduce no obstacles.
  rect(left, top + 56, width, 12, 0x0b1722, 0.35)
  rect(left, top + 68, width, 12, 0x0b1722, 0.15)
  rect(left, top, 10, height, 0x0b1722, 0.5)
  rect(right - 10, top, 10, height, 0x0b1722, 0.5)
  rect(left, bottom - 8, width, 8, 0x101f29, 0.65)
  rect(left - 12, bottom + 4, width + 24, 8, 0x58656a)
  rect(left - 12, bottom + 12, width + 24, 8, 0x273845)

  drawThemeDetails(g, name)

  // Pixel sconces with restrained, stepped pools of warm light.
  for (const { x } of torchFlames()) {
    rect(x - 64, top + 30, 128, 100, 0xe7ad61, 0.025)
    rect(x - 40, top + 30, 80, 70, 0xe7ad61, 0.04)
    rect(x - 18, top + 20, 36, 45, 0xf7b55a, 0.08)
    rect(x - 8, top + 18, 16, 26, 0x15232d)
    rect(x - 3, top + 24, 6, 20, 0x8c7160)
    rect(x - 8, top + 12, 16, 16, 0xc97c3f)
    rect(x - 5, top + 8, 10, 18, 0xf1b75d)
    rect(x - 2, top + 12, 4, 10, 0xffe1a1)
  }
}

/** Flat ornament only: no fake crates, switches or extra collision geometry. */
function drawThemeDetails(g: Phaser.GameObjects.Graphics, name: ReturnType<typeof roomThemeName>): void {
  if (name === 'dungeon') return
  const theme = ROOM_THEMES[name]
  const { left, right, top, bottom } = ROOM_LAYOUT
  const cx = (left + right) / 2
  const cy = (top + bottom) / 2 + 16
  const rect = (x: number, y: number, w: number, h: number, color: number, alpha = 1) =>
    g.fillStyle(color, alpha).fillRect(x, y, w, h)
  if (name === 'storage') {
    // Inset nail heads and wood grain are deliberately smaller than interactive props.
    for (let y = top + 110; y < bottom - 20; y += 80) {
      for (let x = left + 40; x < right - 40; x += 192) {
        rect(x, y, 4, 4, 0x191d20, 0.8)
        rect(x + 12, y + 8, 58, 2, theme.trim, 0.12)
      }
    }
  } else {
    // Broken diamond inlay: no filled square that could be mistaken for a pressure plate.
    const radius = name === 'arena' ? 172 : 108
    for (let i = 0; i < radius; i += 12) {
      for (const side of [-1, 1]) {
        rect(cx + side * i, cy - radius + i, 8, 4, theme.trim, 0.18)
        rect(cx + side * i, cy + radius - i, 8, 4, theme.trim, 0.18)
      }
    }
    if (name === 'arena') {
      // Low-contrast crown engraving echoes the Warden's silhouette.
      rect(cx - 42, cy + 10, 84, 10, theme.trim, 0.2)
      for (const dx of [-36, 0, 36]) rect(cx + dx - 6, cy - 28, 12, 38, theme.trim, 0.2)
    }
  }
  // Wall hangings sit between the fixed torches, high above the play area.
  for (const x of [left + 360, right - 360]) {
    rect(x - 30, top + 8, 60, 6, theme.trim)
    rect(x - 24, top + 14, 48, 65, theme.accent)
    rect(x - 24, top + 14, 4, 65, theme.trim, 0.55)
    rect(x + 20, top + 14, 4, 65, theme.trim, 0.55)
    rect(x - 18, top + 79, 36, 6, theme.accent)
    if (name === 'storage') {
      for (const dx of [-10, 6]) rect(x + dx, top + 29, 4, 28, theme.trim, 0.7)
    } else {
      rect(x - 10, top + 38, 20, 5, theme.trim, 0.8)
      rect(x - 3, top + 29, 6, 23, theme.trim, 0.8)
    }
  }
}
