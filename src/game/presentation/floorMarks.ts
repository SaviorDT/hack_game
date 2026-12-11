import type Phaser from 'phaser'
import { ROOM_LAYOUT } from '../content/roomConstants.ts'

/** A decal on a room's floor: purely decorative, never an obstacle. */
export type FloorMark =
  | { readonly kind: 'crack'; readonly points: readonly { x: number; y: number }[] }
  | { readonly kind: 'moss'; readonly x: number; readonly y: number; readonly size: number }
  | { readonly kind: 'bones'; readonly x: number; readonly y: number; readonly flip: boolean }
  | { readonly kind: 'grate'; readonly x: number; readonly y: number }
  | { readonly kind: 'circuit'; readonly points: readonly { x: number; y: number }[] }

/** How many marks of each kind a room gets. */
const MARK_COUNTS = { crack: 5, moss: 6, bones: 2, grate: 1, circuit: 2 } as const

/** A small deterministic random generator (mulberry32), so a room always gets the same marks. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function hashString(text: string): number {
  let hash = 2166136261
  for (let i = 0; i < text.length; i++) {
    hash = Math.imul(hash ^ text.charCodeAt(i), 16777619)
  }
  return hash >>> 0
}

/** Snaps to the 4 px pixel grid the rest of the art uses. */
const snap = (value: number) => Math.round(value / 4) * 4

/** The floor area marks are placed in: inside the walls, below the north wall face. */
const AREA = {
  left: ROOM_LAYOUT.left + 30,
  right: ROOM_LAYOUT.right - 30,
  top: ROOM_LAYOUT.top + 90,
  bottom: ROOM_LAYOUT.bottom - 30,
}

function randomPoint(random: () => number): { x: number; y: number } {
  return {
    x: snap(AREA.left + random() * (AREA.right - AREA.left)),
    y: snap(AREA.top + random() * (AREA.bottom - AREA.top)),
  }
}

/** A jagged line wandering from `start`: `steps` segments of up to `reach` px each. */
function wander(random: () => number, start: { x: number; y: number }, steps: number, reach: number, rightAngles: boolean) {
  const points = [start]
  let heading = rightAngles ? Math.floor(random() * 4) * (Math.PI / 2) : random() * Math.PI * 2
  for (let i = 0; i < steps; i++) {
    const last = points[points.length - 1]
    heading = rightAngles ? heading + (random() < 0.5 ? Math.PI / 2 : -Math.PI / 2) : heading + (random() - 0.5) * 1.6
    const length = reach * (0.5 + random() * 0.5)
    points.push({
      x: snap(Math.min(AREA.right, Math.max(AREA.left, last.x + Math.cos(heading) * length))),
      y: snap(Math.min(AREA.bottom, Math.max(AREA.top, last.y + Math.sin(heading) * length))),
    })
  }
  return points
}

/** The marks on a room's floor, the same every time for the same room. */
export function floorMarksFor(roomId: string): FloorMark[] {
  const random = seededRandom(hashString(roomId))
  const marks: FloorMark[] = []
  for (let i = 0; i < MARK_COUNTS.crack; i++) {
    marks.push({ kind: 'crack', points: wander(random, randomPoint(random), 3 + Math.floor(random() * 3), 26, false) })
  }
  for (let i = 0; i < MARK_COUNTS.moss; i++) {
    marks.push({ kind: 'moss', ...randomPoint(random), size: 2 + Math.floor(random() * 3) })
  }
  for (let i = 0; i < MARK_COUNTS.bones; i++) {
    marks.push({ kind: 'bones', ...randomPoint(random), flip: random() < 0.5 })
  }
  for (let i = 0; i < MARK_COUNTS.grate; i++) {
    marks.push({ kind: 'grate', ...randomPoint(random) })
  }
  for (let i = 0; i < MARK_COUNTS.circuit; i++) {
    marks.push({ kind: 'circuit', points: wander(random, randomPoint(random), 3 + Math.floor(random() * 2), 70, true) })
  }
  return marks
}

const CRACK = 0x0f1c24
const MOSS = [0x3f5a46, 0x4b6a4f, 0x35503f] as const
const BONE = 0xb9b2a0
const BONE_SHADE = 0x7d7768
const GRATE = 0x0c161d
const GRATE_BAR = 0x4a5a61
const CIRCUIT = 0x5fb7a0

function drawPolyline(g: Phaser.GameObjects.Graphics, points: readonly { x: number; y: number }[]): void {
  for (let i = 1; i < points.length; i++) {
    g.lineBetween(points[i - 1].x, points[i - 1].y, points[i].x, points[i].y)
  }
}

/** Draws floor marks: cracks, moss, a few bones, a drain grate and faint teal circuit traces in the stone. */
export function drawFloorMarks(g: Phaser.GameObjects.Graphics, marks: readonly FloorMark[]): void {
  for (const mark of marks) {
    switch (mark.kind) {
      case 'crack':
        g.lineStyle(2, CRACK, 0.75)
        drawPolyline(g, mark.points)
        break
      case 'moss':
        for (let i = 0; i < mark.size * 3; i++) {
          const dx = ((i * 37) % (mark.size * 8)) - mark.size * 4
          const dy = ((i * 23) % (mark.size * 5)) - mark.size * 2
          g.fillStyle(MOSS[i % MOSS.length], 0.7).fillRect(snap(mark.x + dx), snap(mark.y + dy), 4, 4)
        }
        break
      case 'bones': {
        const dir = mark.flip ? -1 : 1
        g.fillStyle(BONE_SHADE, 0.9).fillRect(mark.x - 14, mark.y + 2, 28, 4)
        g.fillStyle(BONE, 0.9).fillRect(mark.x - 14, mark.y, 28, 4)
        g.fillRect(mark.x - 18, mark.y - 4, 6, 6).fillRect(mark.x - 18, mark.y + 2, 6, 6)
        g.fillRect(mark.x + 12, mark.y - 4, 6, 6).fillRect(mark.x + 12, mark.y + 2, 6, 6)
        g.fillRect(mark.x + dir * 26 - 4, mark.y + 8, 8, 4)
        break
      }
      case 'grate':
        g.fillStyle(GRATE, 0.9).fillRect(mark.x - 24, mark.y - 16, 48, 32)
        g.fillStyle(GRATE_BAR, 0.9)
        for (let bar = 0; bar < 5; bar++) {
          g.fillRect(mark.x - 22 + bar * 10, mark.y - 16, 4, 32)
        }
        g.fillRect(mark.x - 24, mark.y - 16, 48, 4).fillRect(mark.x - 24, mark.y + 12, 48, 4)
        break
      case 'circuit':
        g.lineStyle(2, CIRCUIT, 0.18)
        drawPolyline(g, mark.points)
        g.fillStyle(CIRCUIT, 0.35)
        for (const point of [mark.points[0], mark.points[mark.points.length - 1]]) {
          g.fillRect(point.x - 4, point.y - 4, 8, 8)
        }
        break
    }
  }
}
