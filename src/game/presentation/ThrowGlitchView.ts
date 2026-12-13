import type Phaser from 'phaser'
import type { AccPreview } from '../commands/accPreview.ts'
import { WORLD_OBJECT_IDS } from '../content/roomConstants.ts'
import type { WorldState } from '../domain/WorldState.ts'
import { gameSoundEngine, type SoundPlayer } from './SoundEngine.ts'
import { registerThrowGlitchFilter, ThrowGlitchFilterController } from './ThrowGlitchFilterRenderNode.ts'
import {
  THROW_GLITCH_FADE_OUT_MS,
  THROW_GLITCH_SOURCE_IMPULSE_DURATION_MS,
  THROW_GLITCH_SOURCE_IMPULSE_MULTIPLIER,
  THROW_GLITCH_TARGET_IMPULSE_DURATION_MS,
  THROW_GLITCH_TARGET_IMPULSE_MULTIPLIER,
} from './throwGlitchConstants.ts'

export type SpriteLookup = (objectId: string) => Phaser.GameObjects.Image | undefined

interface Point {
  readonly x: number
  readonly y: number
}

interface GlitchEntry {
  readonly sprite: Phaser.GameObjects.Image
  readonly controller: ThrowGlitchFilterController
  hasTarget: boolean
  impulse?: Impulse
}

/** Which typed argument started an impulse: A (source) or B (target). */
type ImpulseKind = 'source' | 'target'

interface Impulse {
  readonly multiplier: number
  readonly durationMs: number
  ageMs: number
}

/** Multiplier of an impulse that decays from `multiplier` to 1 with a cubic ease-out, like Command Mode's. */
export function computeImpulseMultiplier(impulse: Impulse | undefined): number {
  if (!impulse || impulse.ageMs >= impulse.durationMs) return 1
  const remaining = 1 - impulse.ageMs / impulse.durationMs
  return 1 + (impulse.multiplier - 1) * remaining ** 3
}

interface ThrownState {
  readonly targetX: number
  readonly targetY: number
  readonly targetObjectId?: string | null
}

/** Unit vector from `from` to `to`: horizontal without a target, `previous` when the two points coincide. */
export function computeThrowGlitchDirection(from: Point, to: Point | undefined, previous: Point): Point {
  if (!to) return { x: 1, y: 0 }
  const length = Math.hypot(to.x - from.x, to.y - from.y)
  if (length < 1) return previous
  return { x: (to.x - from.x) / length, y: (to.y - from.y) / length }
}

/** The objects to glitch, each with the point it is aimed at. A draft overrides a Throw in flight. */
function collectAims(state: WorldState, preview: AccPreview, spriteOf: SpriteLookup): Map<string, Point | undefined> {
  const aims = new Map<string, Point | undefined>()
  if (state.outcome !== 'playing') return aims
  const livePoint = (objectId: string | null | undefined, fallback: Point): Point =>
    (objectId ? spriteOf(objectId) : undefined) ?? fallback

  for (const worldObject of state.worldObjects) {
    if (worldObject.roomId !== state.currentRoomId) continue
    const body = worldObject.state as { thrown?: ThrownState | null; immuneId?: unknown }
    // A Boss's Blades are thrown too, but not by `acc`: they spare the Boss instead of the player.
    if (!body.thrown || (body.immuneId && body.immuneId !== WORLD_OBJECT_IDS.player)) continue
    const fallback = { x: body.thrown.targetX, y: body.thrown.targetY }
    aims.set(worldObject.id, livePoint(body.thrown.targetObjectId, fallback))
  }

  const target = preview.target
  for (const sourceId of preview.sourceIds) {
    aims.set(sourceId, target ? livePoint(target.objectId, target) : undefined)
  }
  return aims
}

/** Glitches the sprites that `acc` names or has thrown, each with its own filter. */
export class ThrowGlitchView {
  private readonly entries = new Map<string, GlitchEntry>()
  private timeSeconds = 0
  private nextSeed = 0
  private readonly sound: SoundPlayer

  constructor(sound: SoundPlayer = gameSoundEngine) {
    this.sound = sound
  }

  mount(scene: Phaser.Scene): void {
    this.clear()
    registerThrowGlitchFilter((scene as unknown as { renderer?: unknown }).renderer)
  }

  update(state: WorldState, preview: AccPreview, spriteOf: SpriteLookup, deltaMs: number): void {
    this.timeSeconds += deltaMs / 1000
    const aims = collectAims(state, preview, spriteOf)
    let sourceStarted = false
    let targetStarted = false
    for (const [objectId, target] of aims) {
      const started = this.aim(objectId, spriteOf(objectId), target, deltaMs)
      // Only typing plays the sound, once a frame however many sources a wildcard names.
      if (!preview.sourceIds.includes(objectId)) continue
      sourceStarted ||= started === 'source'
      targetStarted ||= started === 'target'
    }
    if (sourceStarted) this.sound.play('accLock')
    else if (targetStarted) this.sound.play('accLockTarget')
    for (const [objectId, entry] of this.entries) {
      if (!aims.has(objectId)) this.fade(objectId, entry, deltaMs)
    }
  }

  getController(objectId: string): ThrowGlitchFilterController | undefined {
    return this.entries.get(objectId)?.controller
  }

  /** Removes every filter; call before the sprites are replaced. */
  clear(): void {
    for (const [objectId, entry] of this.entries) this.detach(objectId, entry)
  }

  private aim(objectId: string, sprite: Phaser.GameObjects.Image | undefined, target: Point | undefined, deltaMs: number): ImpulseKind | undefined {
    const isNew = !this.entries.has(objectId)
    const entry = sprite ? this.ensureEntry(objectId, sprite) : undefined
    if (!entry) return undefined
    const started = this.updateImpulse(entry, isNew, target !== undefined, deltaMs)
    const { controller } = entry
    const direction = computeThrowGlitchDirection(entry.sprite, target, { x: controller.dirX, y: controller.dirY })
    controller.dirX = direction.x
    controller.dirY = direction.y
    controller.strength = 1
    controller.time = this.timeSeconds
    return started
  }

  /** Bigger impulse when the object is first named (A typed), smaller when its target appears (B typed). */
  private updateImpulse(entry: GlitchEntry, isNew: boolean, hasTarget: boolean, deltaMs: number): ImpulseKind | undefined {
    if (entry.impulse) entry.impulse.ageMs += deltaMs
    const startsTarget = !isNew && hasTarget && !entry.hasTarget
    if (isNew) {
      entry.impulse = { multiplier: THROW_GLITCH_SOURCE_IMPULSE_MULTIPLIER, durationMs: THROW_GLITCH_SOURCE_IMPULSE_DURATION_MS, ageMs: 0 }
    } else if (startsTarget) {
      entry.impulse = { multiplier: THROW_GLITCH_TARGET_IMPULSE_MULTIPLIER, durationMs: THROW_GLITCH_TARGET_IMPULSE_DURATION_MS, ageMs: 0 }
    }
    entry.hasTarget = hasTarget
    entry.controller.impulse = computeImpulseMultiplier(entry.impulse)
    if (isNew) return 'source'
    return startsTarget ? 'target' : undefined
  }

  private fade(objectId: string, entry: GlitchEntry, deltaMs: number): void {
    entry.controller.strength -= deltaMs / THROW_GLITCH_FADE_OUT_MS
    entry.controller.time = this.timeSeconds
    if (entry.controller.strength <= 0) this.detach(objectId, entry)
  }

  private ensureEntry(objectId: string, sprite: Phaser.GameObjects.Image): GlitchEntry | undefined {
    const existing = this.entries.get(objectId)
    if (existing?.sprite === sprite) return existing
    if (existing) this.detach(objectId, existing)

    // Filters are WebGL only; on Canvas `filters` stays empty.
    sprite.enableFilters?.()
    const filterList = sprite.filters?.external
    if (!filterList || !sprite.filterCamera) return undefined

    const controller = new ThrowGlitchFilterController(sprite.filterCamera, this.nextSeed++)
    filterList.add(controller as unknown as Phaser.Filters.Controller)
    const entry: GlitchEntry = { sprite, controller, hasTarget: false }
    this.entries.set(objectId, entry)
    return entry
  }

  private detach(objectId: string, entry: GlitchEntry): void {
    entry.sprite.filters?.external.remove(entry.controller as unknown as Phaser.Filters.Controller)
    this.entries.delete(objectId)
  }
}
