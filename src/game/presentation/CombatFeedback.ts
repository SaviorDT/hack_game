import type { WorldState } from '../domain/WorldState.ts'
import type { WorldObject } from '../domain/WorldObject.ts'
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
import {
  BOSS_DASH_CRASH_SHAKE,
  DEATH_CAMERA_SHAKE_CONFIG,
  HIT_CAMERA_SHAKE_CONFIG,
  ENEMY_DEATH_PARTICLE_CONFIG,
  ENEMY_DEATH_TIMING_CONFIG,
  resolveEnemyDeathProfile,
  type EnemyDeathProfile,
} from './deathFeedbackConstants.ts'

export {
  DEATH_CAMERA_SHAKE_CONFIG,
  HIT_CAMERA_SHAKE_CONFIG,
  ENEMY_DEATH_PARTICLE_CONFIG,
  ENEMY_DEATH_TIMING_CONFIG,
}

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

const GOLDEN_ANGLE = 2.39996323
const DEATH_COLLISION = new ShapeCollisionWorld()
const WEAPON_SHATTER_PALETTE = [0xe8f1f5, 0xa7bcc6, 0x6f8590, 0xd4a84f] as const
const WEAPON_SHATTER_COUNT = 10
const WEAPON_SHATTER_DURATION_MS = 420
const WEAPON_SHATTER_SPEED_MIN = 90
const WEAPON_SHATTER_SPEED_MAX = 230

export interface BloodBurst {
  x: number
  y: number
  direction: number
  roomId: string
  ageMs: number
}

export interface DeathParticle {
  x: number
  y: number
  vx: number
  vy: number
  size: number
  color: number
  roomId: string
  ageMs: number
  durationMs: number
}

export interface CameraShakeRequest {
  readonly durationMs: number
  readonly intensity: number
  readonly roomId: string
}

export interface PlayerDeathView {
  readonly x: number
  readonly y: number
  readonly textureKey: string | undefined
}

export interface EnemyDeathView {
  readonly x: number
  readonly y: number
  readonly jitterX: number
  readonly jitterY: number
  readonly isOverloading: boolean
}

interface KnockbackBody {
  ageMs: number
  readonly startX: number
  readonly startY: number
  x: number
  y: number
  readonly nx: number
  readonly ny: number
}

interface EnemyDeathState extends KnockbackBody {
  readonly roomId: string
  readonly halfW: number
  readonly halfH: number
  readonly profile: EnemyDeathProfile
  overloadBurstsEmitted: number
}

function knockbackDisplacement(elapsedMs: number, durationMs: number, distancePx: number): number {
  const durationSec = durationMs / 1000
  if (durationSec <= 0 || distancePx <= 0) return 0
  const t = Math.max(0, Math.min(elapsedMs, durationMs)) / 1000
  const k = DEFAULT_DRAG + DEFAULT_FRICTION
  return k <= 0
    ? distancePx * (t / durationSec)
    : distancePx * ((1 - Math.exp(-k * t)) / (1 - Math.exp(-k * durationSec)))
}

function stepDeathKnockback(
  state: WorldState,
  entity: WorldObject,
  body: KnockbackBody,
  data: CharacterCombatState,
  durationMs: number,
  distancePx: number,
): void {
  const distance = knockbackDisplacement(body.ageMs, durationMs, distancePx)
  const targetX = body.startX + body.nx * distance
  const targetY = body.startY + body.ny * distance
  const currentBox = boxFromState({ ...data, x: body.x, y: body.y })
  const room = state.rooms.find((candidate) => candidate.id === entity.roomId)
  const obstacles = state.worldObjects
    .filter((other) => {
      if (other === entity || other.roomId !== entity.roomId) return false
      const otherState = other.state as unknown as CharacterCombatState
      return otherState.alive !== false && !otherState.equippedBy && collidesPhysically(entity, other)
    })
    .map((other) => boxFromState(other.state as unknown as CharacterCombatState))
  const walls = isSolidTagged(colliderTagsOf(entity)) ? (room?.walls ?? []) : []
  const resolved = DEATH_COLLISION.resolveMovement(
    currentBox,
    { ...currentBox, x: targetX, y: targetY },
    [...obstacles, ...walls],
    room?.bounds,
  )
  body.x = resolved.x
  body.y = resolved.y
}

function createKnockbackBody(data: CharacterCombatState): KnockbackBody {
  const { nx, ny } = knockbackDirection(data, {
    fromX: data.lastDamageFromX ?? data.x,
    fromY: data.lastDamageFromY ?? data.y,
    dirX: data.lastDamageDirX,
    dirY: data.lastDamageDirY,
  })
  return { ageMs: 0, startX: data.x, startY: data.y, x: data.x, y: data.y, nx, ny }
}

function tickDurationMap(map: Map<string, number>, deltaMs: number, maxDurationMs: number): void {
  for (const [id, age] of map) {
    if (age + deltaMs >= maxDurationMs) map.delete(id)
    else map.set(id, age + deltaMs)
  }
}

/** Retains combat & death feedback across frames; observing a save never replays old hits or deaths. */
export class CombatFeedback {
  readonly attacks = new Map<string, number>()
  readonly damage = new Map<string, number>()
  readonly bursts: BloodBurst[] = []
  readonly shatterParticles: DeathParticle[] = []
  private readonly cameraShakes: CameraShakeRequest[] = []
  private readonly enemyDeaths = new Map<string, EnemyDeathState>()
  private readonly seen = new Map<string, { attack: number; damage: number; alive: boolean; dashCrash?: number }>()
  private previousTick: number | undefined
  private playerDeath: KnockbackBody | undefined

  update(state: WorldState, endedDeltaMs = 0): void {
    if (this.previousTick !== undefined && state.simulationTick < this.previousTick) this.clear()
    const delta = this.previousTick === undefined ? 0 : state.outcome === 'playing'
      ? Math.max(0, state.simulationTick - this.previousTick) * SIMULATION_TICK_MS
      : Math.max(0, endedDeltaMs)
    this.previousTick = state.simulationTick

    tickDurationMap(this.attacks, delta, ATTACK_ANIMATION_DURATION_MS)
    tickDurationMap(this.damage, delta, DAMAGE_FLASH_DURATION_MS)
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      this.bursts[i].ageMs += delta
      if (this.bursts[i].ageMs >= BLOOD_BURST_DURATION_MS) this.bursts.splice(i, 1)
    }
    this.advanceShatterParticles(delta)
    this.advanceEnemyDeaths(state, delta)
    this.observeWorldObjects(state)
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

  getEnemyDeathView(objectId: string): EnemyDeathView | undefined {
    const death = this.enemyDeaths.get(objectId)
    if (!death) return undefined
    const isOverloading = death.profile.shudderMs > 0 && death.ageMs >= death.profile.knockbackMs
    const step = Math.floor(death.ageMs / 35)
    const jitter = isOverloading ? death.profile.shudderJitterPx : 0
    return {
      x: death.x,
      y: death.y,
      jitterX: jitter === 0 ? 0 : (step % 2 === 0 ? jitter : -jitter),
      jitterY: jitter === 0 ? 0 : ((step % 3) - 1) * Math.ceil(jitter * 0.5),
      isOverloading,
    }
  }

  consumeCameraShakes(): CameraShakeRequest[] {
    if (this.cameraShakes.length === 0) return []
    return this.cameraShakes.splice(0, this.cameraShakes.length)
  }

  isGameOverReady(state: WorldState): boolean {
    if (state.outcome !== 'game-over' || !this.playerDeath) return true
    return this.playerDeath.ageMs >= PLAYER_DEATH_DURATION_MS
  }

  clear(): void {
    this.attacks.clear()
    this.damage.clear()
    this.bursts.length = 0
    this.shatterParticles.length = 0
    this.cameraShakes.length = 0
    this.enemyDeaths.clear()
    this.seen.clear()
    this.previousTick = undefined
    this.playerDeath = undefined
  }

  private observeWorldObjects(state: WorldState): void {
    for (const object of state.worldObjects) {
      if (object.metadata.role === 'weapon') {
        const data = object.state as unknown as CharacterCombatState
        const alive = data.alive !== false
        const last = this.seen.get(object.id)
        if (last && last.alive && !alive && object.roomId === state.currentRoomId) {
          this.spawnWeaponShatterParticles(object.roomId, data)
        }
        this.seen.set(object.id, { attack: 0, damage: 0, alive })
        continue
      }

      if (
        object.metadata.role !== 'player' &&
        object.metadata.role !== 'guard' &&
        object.metadata.role !== 'enemy' &&
        object.metadata.kind !== 'dummy'
      ) continue

      const data = object.state as unknown as CharacterCombatState
      const attack = data.attackSequence ?? 0
      const damage = data.damageSequence ?? 0
      const dashCrash = (object.state as { dashCrashSequence?: number }).dashCrashSequence ?? 0
      const alive = data.alive !== false
      const last = this.seen.get(object.id)

      if (alive) this.enemyDeaths.delete(object.id)
      if (last && attack > last.attack) this.attacks.set(object.id, 0)
      if (last && damage > last.damage) {
        this.damage.set(object.id, 0)
        this.bursts.push({
          x: data.x, y: data.y + 10, roomId: object.roomId,
          direction: data.x < (data.lastDamageFromX ?? data.x) ? -1 : 1, ageMs: 0,
        })
        if (object.metadata.role === 'player' && object.roomId === state.currentRoomId) {
          this.cameraShakes.push({ ...HIT_CAMERA_SHAKE_CONFIG.playerHit, roomId: object.roomId })
        }
      }
      if (last && dashCrash > (last.dashCrash ?? 0) && object.roomId === state.currentRoomId) {
        this.cameraShakes.push({ ...BOSS_DASH_CRASH_SHAKE, roomId: object.roomId })
      }
      if (last && last.alive && !alive && object.roomId === state.currentRoomId) {
        this.startEnemyDeath(object, data)
      }
      this.seen.set(object.id, { attack, damage, alive, dashCrash })
    }
  }

  private startEnemyDeath(object: WorldObject, data: CharacterCombatState): void {
    const profile = resolveEnemyDeathProfile(object)
    if (!profile) return
    const raw = data as unknown as { displayWidth?: unknown; displayHeight?: unknown }
    const displayW = typeof raw.displayWidth === 'number' ? raw.displayWidth : 176
    const displayH = typeof raw.displayHeight === 'number' ? raw.displayHeight : 176
    this.enemyDeaths.set(object.id, {
      ...createKnockbackBody(data),
      roomId: object.roomId,
      halfW: displayW / 2,
      halfH: displayH / 2,
      profile,
      overloadBurstsEmitted: 0,
    })
    this.cameraShakes.push({ ...profile.initialShake, roomId: object.roomId })
  }

  private advanceEnemyDeaths(state: WorldState, deltaMs: number): void {
    for (const [id, death] of this.enemyDeaths) {
      const entity = state.worldObjects.find((candidate) => candidate.id === id)
      if (!entity || death.roomId !== state.currentRoomId) {
        this.enemyDeaths.delete(id)
        continue
      }
      const data = entity.state as unknown as CharacterCombatState
      const previousAge = death.ageMs
      death.ageMs += deltaMs
      if (previousAge < death.profile.knockbackMs) {
        stepDeathKnockback(state, entity, death, data, death.profile.knockbackMs, death.profile.knockbackDistance)
      }
      this.emitOverloadBursts(death)
      if (death.ageMs >= death.profile.knockbackMs + death.profile.shudderMs) {
        this.spawnShatterParticles(death)
        if (death.profile.shatterShake) {
          this.cameraShakes.push({ ...death.profile.shatterShake, roomId: death.roomId })
        }
        this.enemyDeaths.delete(id)
      }
    }
  }

  private emitOverloadBursts(death: EnemyDeathState): void {
    const intervals = death.profile.overloadBurstIntervalsMs
    while (
      death.overloadBurstsEmitted < intervals.length &&
      death.ageMs >= intervals[death.overloadBurstsEmitted]
    ) {
      const idx = death.overloadBurstsEmitted
      death.overloadBurstsEmitted += 1
      this.bursts.push({
        x: death.x + (idx % 2 === 0 ? -18 : 18),
        y: death.y - 12 + idx * 14,
        direction: idx % 2 === 0 ? -1 : 1,
        roomId: death.roomId,
        ageMs: 0,
      })
    }
  }

  private spawnWeaponShatterParticles(roomId: string, data: CharacterCombatState): void {
    const x = typeof data.x === 'number' ? data.x : 0
    const y = typeof data.y === 'number' ? data.y : 0
    const speedSpan = WEAPON_SHATTER_SPEED_MAX - WEAPON_SHATTER_SPEED_MIN
    for (let i = 0; i < WEAPON_SHATTER_COUNT; i++) {
      const angle = i * GOLDEN_ANGLE
      const speed = WEAPON_SHATTER_SPEED_MIN + (((i * 43) % 100) / 100) * speedSpan
      this.shatterParticles.push({
        x: x + Math.cos(angle) * 10,
        y: y + Math.sin(angle) * 10,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 45,
        size: i % 3 === 0 ? 6 : 4,
        color: WEAPON_SHATTER_PALETTE[i % WEAPON_SHATTER_PALETTE.length],
        roomId,
        ageMs: 0,
        durationMs: WEAPON_SHATTER_DURATION_MS,
      })
    }
  }

  private spawnShatterParticles(death: EnemyDeathState): void {
    const { profile } = death
    const baseSize = ENEMY_DEATH_PARTICLE_CONFIG.particleSize * profile.sizeMultiplier
    const speedSpan = profile.particleSpeedMax - profile.particleSpeedMin
    for (let i = 0; i < profile.particleCount; i++) {
      const angle = i * GOLDEN_ANGLE
      const radius = Math.sqrt((i + 0.5) / profile.particleCount)
      const speed = profile.particleSpeedMin + (((i * 37) % 100) / 100) * speedSpan
      const variance = ((i % 3) - 1) * ENEMY_DEATH_PARTICLE_CONFIG.particleSizeVariance
      this.shatterParticles.push({
        x: death.x + Math.cos(angle) * death.halfW * 0.7 * radius,
        y: death.y + Math.sin(angle) * death.halfH * 0.75 * radius,
        vx: Math.cos(angle) * speed + death.nx * speed * 0.45,
        vy: Math.sin(angle) * speed + death.ny * speed * 0.45 - 35,
        size: Math.max(2, Math.round(baseSize + variance)),
        color: profile.palette[i % profile.palette.length],
        roomId: death.roomId,
        ageMs: 0,
        durationMs: profile.particleDurationMs,
      })
    }
  }

  private advanceShatterParticles(deltaMs: number): void {
    const dtSec = deltaMs / 1000
    const dragFactor = Math.max(0, 1 - ENEMY_DEATH_PARTICLE_CONFIG.airDragPerSec * dtSec)
    for (let i = this.shatterParticles.length - 1; i >= 0; i--) {
      const particle = this.shatterParticles[i]
      particle.ageMs += deltaMs
      if (particle.ageMs >= particle.durationMs) {
        this.shatterParticles.splice(i, 1)
        continue
      }
      particle.x += particle.vx * dtSec
      particle.y += particle.vy * dtSec
      particle.vy += ENEMY_DEATH_PARTICLE_CONFIG.gravityPxPerSec2 * dtSec
      particle.vx *= dragFactor
    }
  }

  private updatePlayerDeath(state: WorldState, endedDeltaMs: number): void {
    const player = state.worldObjects.find((object) => object.metadata.role === 'player')
    const data = player?.state as unknown as CharacterCombatState | undefined
    if (state.outcome !== 'game-over' || !player || !data || data.alive !== false) {
      this.playerDeath = undefined
      return
    }
    if (!this.playerDeath) {
      this.playerDeath = createKnockbackBody(data)
      return
    }
    const previousAge = this.playerDeath.ageMs
    this.playerDeath.ageMs += Math.max(0, endedDeltaMs)
    if (previousAge >= DAMAGE_KNOCKBACK_DURATION_MS) return
    stepDeathKnockback(state, player, this.playerDeath, data, DAMAGE_KNOCKBACK_DURATION_MS, DAMAGE_KNOCKBACK_DISTANCE)
  }
}
