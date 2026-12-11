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
export const DEFAULT_DAGGER_ATTACK_DISTANCE = 15

/** Visual timing and shape tuning; weapon startup, hold, and recovery values are in milliseconds. */
export const WEAPON_ATTACK_VISUAL_CONFIG = {
  daggerWindupDeg: -50,
  daggerFollowThroughDeg: 55,
  daggerStartupMs: 10,
  daggerHoldMs: 75,
  daggerRecoverMs: 100,
  spearStartupMs: 100,
  spearHoldMs: 50,
  spearRecoverMs: 150,
  playerLungePeakFraction: 0.25,
  playerLungePx: 8,
  thrownSpinDegPerSec: 1080,
}

export const DEFAULT_DAGGER_ATTACK_DURATION_MS =
  WEAPON_ATTACK_VISUAL_CONFIG.daggerStartupMs +
  WEAPON_ATTACK_VISUAL_CONFIG.daggerHoldMs +
  WEAPON_ATTACK_VISUAL_CONFIG.daggerRecoverMs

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

export function getDaggerAttackDurationMs(): number {
  const { daggerStartupMs, daggerHoldMs, daggerRecoverMs } = WEAPON_ATTACK_VISUAL_CONFIG
  return daggerStartupMs + daggerHoldMs + daggerRecoverMs
}

export function getWeaponAttackDurationMs(kind?: string): number {
  if (kind === 'spear') {
    const { spearStartupMs, spearHoldMs, spearRecoverMs } = WEAPON_ATTACK_VISUAL_CONFIG
    return spearStartupMs + spearHoldMs + spearRecoverMs
  }
  return getDaggerAttackDurationMs()
}

export function resetGameWeaponConfig(): void {
  GAME_WEAPON_CONFIG.attackDistance = DEFAULT_DAGGER_ATTACK_DISTANCE
  GAME_WEAPON_CONFIG.attackDurationMs = getDaggerAttackDurationMs()
  GAME_WEAPON_CONFIG.holdOffsetX = DEFAULT_WEAPON_HOLD_OFFSET.x
  GAME_WEAPON_CONFIG.holdOffsetY = DEFAULT_WEAPON_HOLD_OFFSET.y
}

/**
 * Computes smooth translation distance (px) for dagger attack animation using sine easing.
 */
export function computeDaggerAttackTranslation(
  elapsedMs: number,
  durationMs: number = getDaggerAttackDurationMs(),
  distance: number = GAME_WEAPON_CONFIG.attackDistance,
): number {
  if (elapsedMs <= 0 || durationMs <= 0) {
    return 0
  }
  const { daggerStartupMs, daggerRecoverMs } = WEAPON_ATTACK_VISUAL_CONFIG
  const totalDurationMs = Math.max(durationMs, getDaggerAttackDurationMs())
  if (elapsedMs >= totalDurationMs) {
    return 0
  }
  if (elapsedMs < daggerStartupMs) {
    return Math.round(Math.sin((elapsedMs / daggerStartupMs) * (Math.PI / 2)) * distance)
  }
  const recoveryStartMs = totalDurationMs - daggerRecoverMs
  if (elapsedMs < recoveryStartMs) {
    return distance
  }
  const recoveryProgress = (elapsedMs - recoveryStartMs) / daggerRecoverMs
  return Math.round(Math.cos(recoveryProgress * (Math.PI / 2)) * distance)
}

/**
 * Computes dagger slash rotation angle (degrees) across wind-up, swing, and recovery.
 */
export function computeDaggerSlashAngle(
  elapsedMs: number,
  durationMs: number = getDaggerAttackDurationMs(),
  facingLeft = false,
): number {
  if (elapsedMs <= 0 || elapsedMs >= durationMs || durationMs <= 0) {
    return 0
  }
  const {
    daggerWindupDeg,
    daggerFollowThroughDeg,
    daggerStartupMs,
    daggerRecoverMs,
  } = WEAPON_ATTACK_VISUAL_CONFIG
  const startupMs = Math.min(Math.max(0, daggerStartupMs), durationMs)
  const recoverMs = Math.min(Math.max(0, daggerRecoverMs), durationMs - startupMs)
  const recoverStartMs = durationMs - recoverMs

  let angle: number
  if (elapsedMs < startupMs) {
    const t = elapsedMs / startupMs
    angle = daggerWindupDeg * Math.sin(t * (Math.PI / 2))
  } else if (elapsedMs < recoverStartMs) {
    const t = (elapsedMs - startupMs) / (recoverStartMs - startupMs)
    angle = daggerWindupDeg + (daggerFollowThroughDeg - daggerWindupDeg) * t
  } else {
    const t = (elapsedMs - recoverStartMs) / recoverMs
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
  durationMs: number = getWeaponAttackDurationMs('spear'),
  distance: number = GAME_WEAPON_CONFIG.attackDistance,
): number {
  return computeThrustTranslation(
    elapsedMs,
    durationMs,
    distance,
    WEAPON_ATTACK_VISUAL_CONFIG.spearStartupMs,
    WEAPON_ATTACK_VISUAL_CONFIG.spearRecoverMs,
  )
}

function computeThrustTranslation(
  elapsedMs: number,
  durationMs: number,
  distance: number,
  startupMs: number,
  recoverMs: number,
): number {
  if (elapsedMs <= 0 || elapsedMs >= durationMs || durationMs <= 0) {
    return 0
  }
  const activeStartupMs = Math.min(Math.max(0, startupMs), durationMs)
  const activeRecoverMs = Math.min(Math.max(0, recoverMs), durationMs - activeStartupMs)
  const recoverStartMs = durationMs - activeRecoverMs
  if (elapsedMs < activeStartupMs) {
    return Math.round(Math.sin((elapsedMs / activeStartupMs) * (Math.PI / 2)) * distance)
  }
  if (elapsedMs < recoverStartMs) {
    return distance
  }
  const recoveryProgress = (elapsedMs - recoverStartMs) / activeRecoverMs
  return Math.round(Math.cos(recoveryProgress * (Math.PI / 2)) * distance)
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
  const peak = WEAPON_ATTACK_VISUAL_CONFIG.playerLungePeakFraction
  const offset = computeThrustTranslation(
    elapsedMs,
    durationMs,
    lungePx,
    durationMs * peak,
    durationMs * (1 - peak),
  )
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
  durationMs: number = getDaggerAttackDurationMs(),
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

