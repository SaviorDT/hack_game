import type { MutableWorldObjectState } from '../domain/WorldObjectState.ts'

/**
 * Base dagger dimensions for display and collision.
 */
export const DEFAULT_DAGGER_SIZE = { width: 72, height: 72 } as const
export const DAGGER_SIZE = DEFAULT_DAGGER_SIZE

/**
 * Default weapon hold offset in local coordinates relative to the holder.
 * Mirrored horizontally when the holder is facing left.
 */
export const DEFAULT_WEAPON_HOLD_OFFSET = { x: 20, y: 26 } as const
export const WEAPON_HOLD_OFFSET = DEFAULT_WEAPON_HOLD_OFFSET

/**
 * Default translation distance (px) and duration (ms) for dagger attack animation.
 */
export const DEFAULT_DAGGER_ATTACK_DISTANCE = 30
export const DEFAULT_DAGGER_ATTACK_DURATION_MS = 200

export const DAGGER_ATTACK_DISTANCE = DEFAULT_DAGGER_ATTACK_DISTANCE
export const DAGGER_ATTACK_DURATION_MS = DEFAULT_DAGGER_ATTACK_DURATION_MS

/**
 * Shared runtime configuration for weapons, editable in LevelEditor.
 */
export interface WeaponConfig {
  attackDistance: number
  attackDurationMs: number
  holdOffsetX: number
  holdOffsetY: number
}

export const GAME_WEAPON_CONFIG: WeaponConfig = {
  attackDistance: DEFAULT_DAGGER_ATTACK_DISTANCE,
  attackDurationMs: DEFAULT_DAGGER_ATTACK_DURATION_MS,
  holdOffsetX: DEFAULT_WEAPON_HOLD_OFFSET.x,
  holdOffsetY: DEFAULT_WEAPON_HOLD_OFFSET.y,
}

/**
 * Visual tuning parameters for weapon swing, spear snap-thrust, and player lunge.
 */
export const WEAPON_ATTACK_VISUAL_CONFIG = {
  daggerWindupDeg: -50,
  daggerFollowThroughDeg: 55,
  daggerWindupFraction: 0.22,
  daggerSwingEndFraction: 0.65,
  spearThrustPeakFraction: 0.25,
  playerLungePx: 8,
  thrownSpinDegPerSec: 1080,
} as const

export function resetGameWeaponConfig(): void {
  GAME_WEAPON_CONFIG.attackDistance = DEFAULT_DAGGER_ATTACK_DISTANCE
  GAME_WEAPON_CONFIG.attackDurationMs = DEFAULT_DAGGER_ATTACK_DURATION_MS
  GAME_WEAPON_CONFIG.holdOffsetX = DEFAULT_WEAPON_HOLD_OFFSET.x
  GAME_WEAPON_CONFIG.holdOffsetY = DEFAULT_WEAPON_HOLD_OFFSET.y
}

/**
 * Computes smooth translation distance (px) for dagger attack animation using sine easing.
 */
export function computeDaggerAttackTranslation(
  elapsedMs: number,
  durationMs: number = GAME_WEAPON_CONFIG.attackDurationMs,
  distance: number = GAME_WEAPON_CONFIG.attackDistance,
): number {
  if (elapsedMs <= 0 || elapsedMs >= durationMs || durationMs <= 0) {
    return 0
  }
  const progress = elapsedMs / durationMs
  return Math.round(Math.sin(progress * Math.PI) * distance)
}

/**
 * Computes dagger slash rotation angle (degrees) across wind-up, swing, and recovery.
 */
export function computeDaggerSlashAngle(
  elapsedMs: number,
  durationMs: number = GAME_WEAPON_CONFIG.attackDurationMs,
  facingLeft = false,
): number {
  if (elapsedMs <= 0 || elapsedMs >= durationMs || durationMs <= 0) {
    return 0
  }
  const p = elapsedMs / durationMs
  const {
    daggerWindupDeg,
    daggerFollowThroughDeg,
    daggerWindupFraction,
    daggerSwingEndFraction,
  } = WEAPON_ATTACK_VISUAL_CONFIG

  let angle: number
  if (p < daggerWindupFraction) {
    const t = p / daggerWindupFraction
    angle = daggerWindupDeg * Math.sin(t * (Math.PI / 2))
  } else if (p < daggerSwingEndFraction) {
    const t = (p - daggerWindupFraction) / (daggerSwingEndFraction - daggerWindupFraction)
    angle = daggerWindupDeg + (daggerFollowThroughDeg - daggerWindupDeg) * t
  } else {
    const t = (p - daggerSwingEndFraction) / (1 - daggerSwingEndFraction)
    angle = daggerFollowThroughDeg * (1 - t)
  }
  const rounded = Math.round(angle)
  return facingLeft ? -rounded : rounded
}

/**
 * Computes spear thrust translation (px): fast snap-out to peak, smooth retract.
 */
export function computeSpearThrustTranslation(
  elapsedMs: number,
  durationMs: number = GAME_WEAPON_CONFIG.attackDurationMs,
  distance: number = GAME_WEAPON_CONFIG.attackDistance,
): number {
  if (elapsedMs <= 0 || elapsedMs >= durationMs || durationMs <= 0) {
    return 0
  }
  const p = elapsedMs / durationMs
  const peak = WEAPON_ATTACK_VISUAL_CONFIG.spearThrustPeakFraction
  if (p <= peak) {
    return Math.round(Math.sin((p / peak) * (Math.PI / 2)) * distance)
  }
  const retract = (p - peak) / (1 - peak)
  return Math.round(Math.cos(retract * (Math.PI / 2)) * distance)
}

/**
 * Computes forward lunge offset (px) for an attacking character.
 */
export function computeAttackLungeOffset(
  elapsedMs: number,
  durationMs: number,
  facingLeft: boolean,
  lungePx: number = WEAPON_ATTACK_VISUAL_CONFIG.playerLungePx,
): number {
  const offset = computeSpearThrustTranslation(elapsedMs, durationMs, lungePx)
  return facingLeft ? -offset : offset
}

/**
 * Computes flight rotation angle (degrees) for a thrown weapon:
 * spears align with their velocity/target vector; daggers spin smoothly.
 */
export function computeThrownWeaponAngle(
  kind: string | undefined,
  vx: number,
  vy: number,
  x: number,
  y: number,
  thrown: { targetX?: number; targetY?: number } | null | undefined,
  simulationTick: number,
  tickMs: number,
): number {
  if (kind === 'spear') {
    if (Math.hypot(vx, vy) > 1) {
      return Math.round((Math.atan2(vy, vx) * 180) / Math.PI)
    }
    if (thrown && typeof thrown.targetX === 'number' && typeof thrown.targetY === 'number') {
      const dx = thrown.targetX - x
      const dy = thrown.targetY - y
      if (Math.hypot(dx, dy) > 1) {
        return Math.round((Math.atan2(dy, dx) * 180) / Math.PI)
      }
    }
    return 0
  }
  const dir = vx < 0 ? -1 : 1
  const deg = Math.round(((simulationTick * tickMs) / 1000) * WEAPON_ATTACK_VISUAL_CONFIG.thrownSpinDegPerSec * dir)
  return ((deg % 360) + 360) % 360
}

/**
 * Initiates dagger attack animation state on mutable weapon object state.
 */
export function startDaggerAttackAnimation(
  daggerState: MutableWorldObjectState,
  durationMs: number = GAME_WEAPON_CONFIG.attackDurationMs,
): boolean {
  if (typeof daggerState.attackDurationMs === 'number' && daggerState.attackDurationMs > 0) {
    const elapsed = typeof daggerState.attackElapsedMs === 'number' ? daggerState.attackElapsedMs : 0
    if (elapsed < daggerState.attackDurationMs) {
      return false
    }
  }
  daggerState.attackDurationMs = durationMs
  daggerState.attackElapsedMs = 0
  daggerState.attackOffsetX = 0
  return true
}

