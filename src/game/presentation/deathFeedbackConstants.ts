import { DAMAGE_KNOCKBACK_DISTANCE, DAMAGE_KNOCKBACK_DURATION_MS } from '../domain/Damage.ts'
import type { WorldObject } from '../domain/WorldObject.ts'
import { looksLikeDummy } from './enemyLook.ts'

/** Adjustable particle settings for defeated enemy shatter bursts. */
export const ENEMY_DEATH_PARTICLE_CONFIG = {
  particleSize: 8,
  bossSizeMultiplier: 1.5,
  particleSizeVariance: 2,
  gridSnapPx: 3,
  standardCount: 28,
  bossCount: 56,
  standardDurationMs: 240,
  bossDurationMs: 900,
  standardSpeedMin: 180,
  standardSpeedMax: 480,
  bossSpeedMin: 240,
  bossSpeedMax: 720,
  gravityPxPerSec2: 0,
  airDragPerSec: 2.5,
}

/** Game-time durations and distances for enemy death knockback and Boss overload shudder. */
export const ENEMY_DEATH_TIMING_CONFIG = {
  standardKnockbackMs: DAMAGE_KNOCKBACK_DURATION_MS,
  standardKnockbackDistance: DAMAGE_KNOCKBACK_DISTANCE,
  bossKnockbackMs: 180,
  bossKnockbackDistance: 45,
  bossShudderMs: 320,
  bossShudderJitterPx: 5,
  bossOverloadBurstIntervalsMs: [140, 260, 380] as readonly number[],
}

/** World-camera shake presets triggered when the Player Character is hit (UI camera stays unshaken). */
export const HIT_CAMERA_SHAKE_CONFIG = {
  playerHit: { durationMs: 110, intensity: 0.004 },
} as const

/** World-camera shake when the Boss's dash crashes into a wall (UI camera stays unshaken). Tunable. */
export const BOSS_DASH_CRASH_SHAKE: CameraShakePreset = { durationMs: 160, intensity: 0.005 }

/** World-camera shake presets triggered on enemy defeat (UI camera stays unshaken). */
export const DEATH_CAMERA_SHAKE_CONFIG = {
  standardKill: { durationMs: 90, intensity: 0.003 },
  bossKillHit: { durationMs: 120, intensity: 0.004 },
  bossShatter: { durationMs: 320, intensity: 0.011 },
} as const

export interface CameraShakePreset {
  readonly durationMs: number
  readonly intensity: number
}

export interface EnemyDeathProfile {
  readonly knockbackMs: number
  readonly knockbackDistance: number
  readonly shudderMs: number
  readonly shudderJitterPx: number
  readonly overloadBurstIntervalsMs: readonly number[]
  readonly particleCount: number
  readonly particleDurationMs: number
  readonly particleSpeedMin: number
  readonly particleSpeedMax: number
  readonly sizeMultiplier: number
  readonly palette: readonly number[]
  readonly initialShake: CameraShakePreset
  readonly shatterShake?: CameraShakePreset
}

const DEATH_PARTICLE_PALETTES = {
  guard: [0xe3595b, 0xa82f40, 0x7f8c8d, 0x4a5568, 0xd6d6d6],
  archer: [0xe3595b, 0xa82f40, 0x4e7a51, 0x7ca66c, 0x364f3b],
  dummy: [0xe3595b, 0xa82f40, 0x8b7d6b, 0xd6d6d6],
  rat: [0xe3595b, 0xa82f40, 0x7d6b5b, 0x57483c, 0xd9899a],
  boss: [0x595963, 0x92919b, 0x682439, 0xc3a66b, 0xffbd32],
} as const

/** Returns whether a WorldObject uses the enemy death sequence (hostiles + Target Dummies). */
export function isEnemyDeathTarget(worldObject: WorldObject): boolean {
  const role = worldObject.metadata.role
  return role === 'enemy' || role === 'guard' || worldObject.metadata.kind === 'dummy'
}

/** Resolves the death sequence profile for a non-player target, or `undefined` if not applicable. */
export function resolveEnemyDeathProfile(worldObject: WorldObject): EnemyDeathProfile | undefined {
  if (!isEnemyDeathTarget(worldObject)) return undefined
  const kind = worldObject.metadata.kind
  if (kind === 'boss') {
    return {
      knockbackMs: ENEMY_DEATH_TIMING_CONFIG.bossKnockbackMs,
      knockbackDistance: ENEMY_DEATH_TIMING_CONFIG.bossKnockbackDistance,
      shudderMs: ENEMY_DEATH_TIMING_CONFIG.bossShudderMs,
      shudderJitterPx: ENEMY_DEATH_TIMING_CONFIG.bossShudderJitterPx,
      overloadBurstIntervalsMs: ENEMY_DEATH_TIMING_CONFIG.bossOverloadBurstIntervalsMs,
      particleCount: ENEMY_DEATH_PARTICLE_CONFIG.bossCount,
      particleDurationMs: ENEMY_DEATH_PARTICLE_CONFIG.bossDurationMs,
      particleSpeedMin: ENEMY_DEATH_PARTICLE_CONFIG.bossSpeedMin,
      particleSpeedMax: ENEMY_DEATH_PARTICLE_CONFIG.bossSpeedMax,
      sizeMultiplier: ENEMY_DEATH_PARTICLE_CONFIG.bossSizeMultiplier,
      palette: DEATH_PARTICLE_PALETTES.boss,
      initialShake: DEATH_CAMERA_SHAKE_CONFIG.bossKillHit,
      shatterShake: DEATH_CAMERA_SHAKE_CONFIG.bossShatter,
    }
  }
  const paletteKey = kind === 'archer' || kind === 'rat' ? kind : looksLikeDummy(worldObject) ? 'dummy' : 'guard'
  return {
    knockbackMs: ENEMY_DEATH_TIMING_CONFIG.standardKnockbackMs,
    knockbackDistance: ENEMY_DEATH_TIMING_CONFIG.standardKnockbackDistance,
    shudderMs: 0,
    shudderJitterPx: 0,
    overloadBurstIntervalsMs: [],
    particleCount: ENEMY_DEATH_PARTICLE_CONFIG.standardCount,
    particleDurationMs: ENEMY_DEATH_PARTICLE_CONFIG.standardDurationMs,
    particleSpeedMin: ENEMY_DEATH_PARTICLE_CONFIG.standardSpeedMin,
    particleSpeedMax: ENEMY_DEATH_PARTICLE_CONFIG.standardSpeedMax,
    sizeMultiplier: 1,
    palette: DEATH_PARTICLE_PALETTES[paletteKey],
    initialShake: DEATH_CAMERA_SHAKE_CONFIG.standardKill,
  }
}
