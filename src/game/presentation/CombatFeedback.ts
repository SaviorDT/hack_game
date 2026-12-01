import type { WorldState } from '../domain/WorldState.ts'
import type { CharacterCombatState } from '../domain/CharacterState.ts'
import { collidesPhysically, isSolidTagged, colliderTagsOf } from '../domain/ColliderTag.ts'
import { ShapeCollisionWorld, boxFromState } from '../domain/CollisionWorld.ts'
import {
  DAMAGE_KNOCKBACK_DISTANCE,
  DAMAGE_KNOCKBACK_DURATION_MS,
  knockbackDirection,
} from '../domain/Damage.ts'
import { DEFAULT_DRAG, DEFAULT_FRICTION } from '../simulation/physicsConstants.ts'
import { SIMULATION_TICK_MS } from '../simulation/TickSimulationEngine.ts'

export const ATTACK_ANIMATION_DURATION_MS = 240
export const DAMAGE_FLASH_DURATION_MS = 360
export const DAMAGE_RED_DURATION_MS = 360
export const DAMAGE_FLICKER_INTERVAL_MS = 60
export const DAMAGE_FLICKER_ALPHA = 0
export const DAMAGE_TINT = 0xff4040
export const BLOOD_BURST_DURATION_MS = 360
export const PLAYER_DEAD_TEXTURE_KEY = 'player-dead'
export const PLAYER_DEATH_HOLD_MS = 1200
export const PLAYER_DEATH_DURATION_MS = DAMAGE_KNOCKBACK_DURATION_MS + PLAYER_DEATH_HOLD_MS

export interface BloodBurst {
  x: number
  y: number
  direction: number
  roomId: string
  ageMs: number
}

export interface PlayerDeathView {
  readonly x: number
  readonly y: number
  readonly textureKey: string | undefined
}

interface PlayerDeathState {
  ageMs: number
  readonly startX: number
  readonly startY: number
  x: number
  y: number
  readonly nx: number
  readonly ny: number
}

const DEATH_COLLISION = new ShapeCollisionWorld()

function knockbackDisplacement(elapsedMs: number): number {
  const durationSec = DAMAGE_KNOCKBACK_DURATION_MS / 1000
  if (durationSec <= 0 || DAMAGE_KNOCKBACK_DISTANCE <= 0) return 0
  const t = Math.max(0, Math.min(elapsedMs, DAMAGE_KNOCKBACK_DURATION_MS)) / 1000
  const k = DEFAULT_DRAG + DEFAULT_FRICTION
  return k <= 0
    ? DAMAGE_KNOCKBACK_DISTANCE * (t / durationSec)
    : DAMAGE_KNOCKBACK_DISTANCE * ((1 - Math.exp(-k * t)) / (1 - Math.exp(-k * durationSec)))
}

/** Retains hit feedback across frames; observing a save never replays old hits. */
export class CombatFeedback {
  readonly attacks = new Map<string, number>()
  readonly damage = new Map<string, number>()
  readonly bursts: BloodBurst[] = []
  private readonly seen = new Map<string, { attack: number; damage: number }>()
  private previousTick: number | undefined
  private playerDeath: PlayerDeathState | undefined

  update(state: WorldState, endedDeltaMs = 0): void {
    if (this.previousTick !== undefined && state.simulationTick < this.previousTick) this.clear()
    const delta = this.previousTick === undefined ? 0 : state.outcome === 'playing'
      ? Math.max(0, state.simulationTick - this.previousTick) * SIMULATION_TICK_MS
      : Math.max(0, endedDeltaMs)
    this.previousTick = state.simulationTick
    for (const [id, age] of this.attacks) {
      if (age + delta >= ATTACK_ANIMATION_DURATION_MS) this.attacks.delete(id)
      else this.attacks.set(id, age + delta)
    }
    for (const [id, age] of this.damage) {
      if (age + delta >= DAMAGE_FLASH_DURATION_MS) this.damage.delete(id)
      else this.damage.set(id, age + delta)
    }
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      this.bursts[i].ageMs += delta
      if (this.bursts[i].ageMs >= BLOOD_BURST_DURATION_MS) this.bursts.splice(i, 1)
    }
    for (const object of state.worldObjects) {
      if (
        object.metadata.role !== 'player' &&
        object.metadata.role !== 'guard' &&
        object.metadata.role !== 'enemy' &&
        object.metadata.kind !== 'dummy'
      ) continue
      const data = object.state as unknown as CharacterCombatState
      const attack = data.attackSequence ?? 0
      const damage = data.damageSequence ?? 0
      const last = this.seen.get(object.id)
      if (last && attack > last.attack) this.attacks.set(object.id, 0)
      if (last && damage > last.damage) {
        this.damage.set(object.id, 0)
        this.bursts.push({
          x: data.x, y: data.y + 10, roomId: object.roomId,
          direction: data.x < (data.lastDamageFromX ?? data.x) ? -1 : 1, ageMs: 0
        })
      }
      this.seen.set(object.id, { attack, damage })
    }
    this.updatePlayerDeath(state, endedDeltaMs)
  }

  getPlayerDeathView(): PlayerDeathView | undefined {
    if (!this.playerDeath) return undefined
    return {
      x: this.playerDeath.x,
      y: this.playerDeath.y,
      textureKey: this.playerDeath.ageMs >= DAMAGE_KNOCKBACK_DURATION_MS ? PLAYER_DEAD_TEXTURE_KEY : undefined,
    }
  }

  isGameOverReady(state: WorldState): boolean {
    if (state.outcome !== 'game-over' || !this.playerDeath) return true
    return this.playerDeath.ageMs >= PLAYER_DEATH_DURATION_MS
  }

  clear(): void {
    this.attacks.clear()
    this.damage.clear()
    this.bursts.length = 0
    this.seen.clear()
    this.previousTick = undefined
    this.playerDeath = undefined
  }

  private updatePlayerDeath(state: WorldState, endedDeltaMs: number): void {
    const player = state.worldObjects.find((object) => object.metadata.role === 'player')
    const data = player?.state as unknown as CharacterCombatState | undefined
    if (state.outcome !== 'game-over' || !player || !data || data.alive !== false) {
      this.playerDeath = undefined
      return
    }
    if (!this.playerDeath) {
      const { nx, ny } = knockbackDirection(data, {
        fromX: data.lastDamageFromX ?? data.x,
        fromY: data.lastDamageFromY ?? data.y,
      })
      this.playerDeath = { ageMs: 0, startX: data.x, startY: data.y, x: data.x, y: data.y, nx, ny }
      return
    }
    const previousAge = this.playerDeath.ageMs
    this.playerDeath.ageMs += Math.max(0, endedDeltaMs)
    if (previousAge >= DAMAGE_KNOCKBACK_DURATION_MS) return

    const distance = knockbackDisplacement(this.playerDeath.ageMs)
    const targetX = this.playerDeath.startX + this.playerDeath.nx * distance
    const targetY = this.playerDeath.startY + this.playerDeath.ny * distance
    const currentBox = boxFromState({ ...data, x: this.playerDeath.x, y: this.playerDeath.y })
    const room = state.rooms.find((candidate) => candidate.id === state.currentRoomId)
    const obstacles = state.worldObjects
      .filter((other) => {
        if (other === player || other.roomId !== state.currentRoomId) return false
        const otherState = other.state as unknown as CharacterCombatState
        return otherState.alive !== false && !otherState.equippedBy && collidesPhysically(player, other)
      })
      .map((other) => boxFromState(other.state as unknown as CharacterCombatState))
    const walls = isSolidTagged(colliderTagsOf(player)) ? (room?.walls ?? []) : []
    const resolved = DEATH_COLLISION.resolveMovement(
      currentBox,
      { ...currentBox, x: targetX, y: targetY },
      [...obstacles, ...walls],
      room?.bounds,
    )
    this.playerDeath.x = resolved.x
    this.playerDeath.y = resolved.y
  }
}
