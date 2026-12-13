import type Phaser from 'phaser'
import { ROOM_LAYOUT } from '../content/roomConstants.ts'
import type { WorldState } from '../domain/WorldState.ts'
import { torchFlames } from './drawRoomBackdrop.ts'
import { drawFloorMarks, floorMarksFor } from './floorMarks.ts'

/** How many embers each torch gives off per second, how long they live and how far they rise. Tunable. */
export const EMBER_CONFIG = { perSecond: 3, lifeMs: 1100, risePx: 34 } as const
/** How many dust specks float in a room. Tunable. */
export const DUST_COUNT = 36

/** Depths relative to the room view: floor marks just above the floor, shadows under sprites, air above them. */
const DEPTH = { floorMarks: 0.5, shadows: 2.5, air: 6, vignette: 7 } as const

const EMBER_COLORS = [0xffd27a, 0xf1a14b, 0xe07a3c] as const
/** Embers burn out at the top of the wall instead of drifting off into the dark around the room. */
const EMBER_CEILING_Y = ROOM_LAYOUT.top - 8
const DUST_COLOR = 0xd6cbb4
const GLOW_COLOR = 0xe7ad61
/** How many soft layers make up a torch's pool of light. */
const GLOW_RINGS = 6
const VIGNETTE_TEXTURE = 'room-vignette'

export interface Ember {
  x: number
  y: number
  ageMs: number
  readonly driftX: number
  readonly color: number
}

export interface DustSpeck {
  x: number
  y: number
  readonly speed: number
  readonly phase: number
}

/** Ages embers, moves them up and sideways, and drops those that have burnt out. */
export function stepEmbers(embers: readonly Ember[], deltaMs: number): Ember[] {
  const rise = (EMBER_CONFIG.risePx / EMBER_CONFIG.lifeMs) * deltaMs
  return embers
    .map((ember) => ({ ...ember, ageMs: ember.ageMs + deltaMs, y: ember.y - rise, x: ember.x + ember.driftX * deltaMs }))
    .filter((ember) => ember.ageMs < EMBER_CONFIG.lifeMs && ember.y > EMBER_CEILING_Y)
}

/** A torch's brightness (around 1) at `timeMs`: a few out-of-step waves, so it flickers without repeating visibly. */
export function torchFlicker(timeMs: number, torchIndex: number): number {
  const t = timeMs / 1000 + torchIndex * 1.7
  return 1 + 0.08 * Math.sin(t * 9.1) + 0.05 * Math.sin(t * 13.7 + 1.3) + 0.04 * Math.sin(t * 23.3 + 0.4)
}

/** Kinds that lie flat or fly, so they cast no shadow. */
const SHADOWLESS_KINDS: readonly unknown[] = ['plate', 'arrow', 'blade']

/** Characters and the heavy things they push (boulders, crates) cast a shadow; floor items and projectiles do not. */
function castsShadow(metadata: Readonly<Record<string, unknown>>): boolean {
  if (SHADOWLESS_KINDS.includes(metadata.kind)) return false
  return metadata.role === 'player' || metadata.role === 'enemy' || metadata.role === 'object'
}

export interface ShadowSource {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
  readonly visible: boolean
}

/**
 * Ambience for the room on screen: marks on the floor, shadows under characters and the things they push, flickering
 * torch light with rising embers, slow dust in the air and a soft vignette. Drawing only; it reads the world and the
 * room view's sprites and changes neither.
 */
export class RoomAmbienceView {
  private floorMarks: Phaser.GameObjects.Graphics | undefined
  private shadows: Phaser.GameObjects.Graphics | undefined
  private air: Phaser.GameObjects.Graphics | undefined
  private vignette: Phaser.GameObjects.Image | undefined
  private markedRoomId: string | undefined
  private embers: Ember[] = []
  private emberDebt = 0
  private dust: DustSpeck[] = []
  private timeMs = 0

  mount(scene: Phaser.Scene): void {
    this.destroy()
    this.floorMarks = scene.add.graphics().setDepth(DEPTH.floorMarks)
    this.shadows = scene.add.graphics().setDepth(DEPTH.shadows)
    this.air = scene.add.graphics().setDepth(DEPTH.air)
    this.vignette = this.createVignette(scene)
    this.dust = Array.from({ length: DUST_COUNT }, () => ({
      x: ROOM_LAYOUT.left + Math.random() * (ROOM_LAYOUT.right - ROOM_LAYOUT.left),
      y: ROOM_LAYOUT.top + 60 + Math.random() * (ROOM_LAYOUT.bottom - ROOM_LAYOUT.top - 60),
      speed: 4 + Math.random() * 8,
      phase: Math.random() * Math.PI * 2,
    }))
  }

  /** `shadowOf` gives the drawn sprite of a World Object, if it has one. `deltaMs` is game time (slowed with it). */
  update(state: WorldState, deltaMs: number, shadowOf: (id: string) => ShadowSource | undefined): void {
    if (!this.air || !this.shadows || !this.floorMarks) return
    const roomId = state.currentRoomId ?? ''
    if (roomId !== this.markedRoomId) {
      this.markedRoomId = roomId
      this.floorMarks.clear()
      drawFloorMarks(this.floorMarks, floorMarksFor(roomId))
    }
    this.timeMs += deltaMs
    this.drawShadows(state, shadowOf)
    this.air.clear()
    this.drawTorchGlow()
    this.updateEmbers(deltaMs)
    this.updateDust(deltaMs)
  }

  destroy(): void {
    for (const object of [this.floorMarks, this.shadows, this.air, this.vignette]) {
      object?.destroy()
    }
    this.floorMarks = undefined
    this.shadows = undefined
    this.air = undefined
    this.vignette = undefined
    this.markedRoomId = undefined
    this.embers = []
    this.dust = []
  }

  private drawShadows(state: WorldState, shadowOf: (id: string) => ShadowSource | undefined): void {
    const g = this.shadows!.clear()
    for (const worldObject of state.worldObjects) {
      if (worldObject.roomId !== state.currentRoomId || !castsShadow(worldObject.metadata)) continue
      const sprite = shadowOf(worldObject.id)
      if (!sprite || !sprite.visible) continue
      const width = Math.max(24, sprite.width * 0.55)
      const height = Math.max(8, Math.min(22, width * 0.28))
      const footY = sprite.y + sprite.height * 0.42
      g.fillStyle(0x050a0f, 0.32).fillEllipse(sprite.x, footY, width, height)
      g.fillStyle(0x050a0f, 0.18).fillEllipse(sprite.x, footY, width * 1.3, height * 1.3)
    }
  }

  private drawTorchGlow(): void {
    const g = this.air!
    torchFlames().forEach((flame, index) => {
      const glow = torchFlicker(this.timeMs, index)
      // Stacked ellipses below the sconce make a soft pool of light that stays on the wall and floor.
      for (let ring = 0; ring < GLOW_RINGS; ring++) {
        const scale = (1 - ring / GLOW_RINGS) * glow
        g.fillStyle(GLOW_COLOR, 0.012 * glow).fillEllipse(flame.x, flame.y + 70, 230 * scale, 150 * scale)
      }
      g.fillStyle(0xffe1a1, Math.max(0, 0.3 * (glow - 0.9))).fillRect(flame.x - 3, flame.y - 6, 6, 8)
    })
  }

  private updateEmbers(deltaMs: number): void {
    const flames = torchFlames()
    this.emberDebt += (EMBER_CONFIG.perSecond * flames.length * deltaMs) / 1000
    while (this.emberDebt >= 1) {
      this.emberDebt -= 1
      const flame = flames[Math.floor(Math.random() * flames.length)]
      this.embers.push({
        x: flame.x + (Math.random() - 0.5) * 10,
        y: flame.y,
        ageMs: 0,
        driftX: (Math.random() - 0.5) * 0.03,
        color: EMBER_COLORS[Math.floor(Math.random() * EMBER_COLORS.length)],
      })
    }
    this.embers = stepEmbers(this.embers, deltaMs)
    for (const ember of this.embers) {
      const life = ember.ageMs / EMBER_CONFIG.lifeMs
      const wobble = Math.sin(ember.ageMs / 120 + ember.x) * 3
      this.air!.fillStyle(ember.color, 0.9 * (1 - life)).fillRect(Math.round(ember.x + wobble), Math.round(ember.y), 3, 3)
    }
  }

  private updateDust(deltaMs: number): void {
    const { left, top, right, bottom } = ROOM_LAYOUT
    for (const speck of this.dust) {
      speck.x += (speck.speed * deltaMs) / 1000
      speck.y += Math.sin(this.timeMs / 1800 + speck.phase) * 0.012 * deltaMs
      if (speck.x > right) speck.x = left
      if (speck.y < top + 60) speck.y = bottom - 10
      if (speck.y > bottom) speck.y = top + 60
      const twinkle = 0.12 + 0.12 * (1 + Math.sin(this.timeMs / 700 + speck.phase * 3)) / 2
      this.air!.fillStyle(DUST_COLOR, twinkle).fillRect(Math.round(speck.x), Math.round(speck.y), 2, 2)
    }
  }

  /** A full-screen image, fixed to the camera, darkening towards the corners. */
  private createVignette(scene: Phaser.Scene): Phaser.GameObjects.Image | undefined {
    const width = scene.scale?.width ?? ROOM_LAYOUT.width
    const height = scene.scale?.height ?? 1080
    if (!scene.textures.exists(VIGNETTE_TEXTURE)) {
      const canvas = scene.textures.createCanvas(VIGNETTE_TEXTURE, width, height)
      const context = canvas?.getContext()
      if (!canvas || !context) return undefined
      const gradient = context.createRadialGradient(width / 2, height / 2, height * 0.35, width / 2, height / 2, width * 0.62)
      gradient.addColorStop(0, 'rgba(0,0,0,0)')
      gradient.addColorStop(1, 'rgba(0,0,0,0.5)')
      context.fillStyle = gradient
      context.fillRect(0, 0, width, height)
      canvas.refresh()
    }
    return scene.add.image(0, 0, VIGNETTE_TEXTURE).setOrigin(0, 0).setScrollFactor(0).setDepth(DEPTH.vignette)
  }
}
