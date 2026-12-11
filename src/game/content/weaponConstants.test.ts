import { beforeEach, describe, expect, it } from 'vitest'
import {
  DAGGER_SIZE,
  DEFAULT_DAGGER_ATTACK_DISTANCE,
  DEFAULT_DAGGER_ATTACK_DURATION_MS,
  GAME_WEAPON_CONFIG,
  WEAPON_ATTACK_VISUAL_CONFIG,
  WEAPON_HOLD_OFFSET,
  computeDaggerAttackTranslation,
  computeDaggerSlashAngle,
  computeSpearThrustTranslation,
  computeAttackLungeOffset,
  computeThrownWeaponAngle,
  getDaggerAttackDurationMs,
  getWeaponAttackDurationMs,
  resetGameWeaponConfig,
  startDaggerAttackAnimation,
} from './weaponConstants.ts'
import {
  DAGGER_ATTACK_DISTANCE,
  DAGGER_ATTACK_DURATION_MS,
  computeDaggerAttackTranslation as roomComputeTranslation,
} from './roomConstants.ts'
import type { MutableWorldObjectState } from '../domain/WorldObjectState.ts'

describe('weaponConstants', () => {
  beforeEach(() => {
    resetGameWeaponConfig()
  })

  describe('constants and config', () => {
    it('defines base dagger size and hold offset', () => {
      expect(DAGGER_SIZE).toEqual({ width: 72, height: 72 })
      expect(WEAPON_HOLD_OFFSET).toEqual({ x: 20, y: 26 })
    })

    it('defines default attack parameters', () => {
      expect(DEFAULT_DAGGER_ATTACK_DISTANCE).toBe(30)
      expect(DEFAULT_DAGGER_ATTACK_DURATION_MS).toBe(getDaggerAttackDurationMs())
    })

    it('provides mutable GAME_WEAPON_CONFIG that can be reset', () => {
      expect(GAME_WEAPON_CONFIG.attackDistance).toBe(30)
      expect(GAME_WEAPON_CONFIG.attackDurationMs).toBe(getDaggerAttackDurationMs())
      expect(GAME_WEAPON_CONFIG.holdOffsetX).toBe(20)
      expect(GAME_WEAPON_CONFIG.holdOffsetY).toBe(26)

      GAME_WEAPON_CONFIG.attackDistance = 50
      GAME_WEAPON_CONFIG.attackDurationMs = 300
      GAME_WEAPON_CONFIG.holdOffsetX = 20
      GAME_WEAPON_CONFIG.holdOffsetY = 10

      expect(GAME_WEAPON_CONFIG.attackDistance).toBe(50)
      resetGameWeaponConfig()
      expect(GAME_WEAPON_CONFIG.attackDistance).toBe(30)
      expect(GAME_WEAPON_CONFIG.attackDurationMs).toBe(getDaggerAttackDurationMs())
      expect(GAME_WEAPON_CONFIG.holdOffsetX).toBe(20)
      expect(GAME_WEAPON_CONFIG.holdOffsetY).toBe(26)
    })

    it('re-exports weapon constants and functions through roomConstants for backwards compatibility', () => {
      expect(DAGGER_ATTACK_DISTANCE).toBe(DEFAULT_DAGGER_ATTACK_DISTANCE)
      expect(DAGGER_ATTACK_DURATION_MS).toBe(DEFAULT_DAGGER_ATTACK_DURATION_MS)
      expect(roomComputeTranslation(100, 200, 30)).toBe(computeDaggerAttackTranslation(100, 200, 30))
    })
  })

  describe('computeDaggerAttackTranslation', () => {
    it('uses configured startup, hold, and recovery times for the dagger position', () => {
      const previousTimings = {
        daggerStartupMs: WEAPON_ATTACK_VISUAL_CONFIG.daggerStartupMs,
        daggerHoldMs: WEAPON_ATTACK_VISUAL_CONFIG.daggerHoldMs,
        daggerRecoverMs: WEAPON_ATTACK_VISUAL_CONFIG.daggerRecoverMs,
      }
      WEAPON_ATTACK_VISUAL_CONFIG.daggerStartupMs = 20
      WEAPON_ATTACK_VISUAL_CONFIG.daggerHoldMs = 30
      WEAPON_ATTACK_VISUAL_CONFIG.daggerRecoverMs = 40

      try {
        const distance = 30
        const totalMs = 20 + 30 + 40
        expect(computeDaggerAttackTranslation(20, totalMs, distance)).toBe(distance)
        expect(computeDaggerAttackTranslation(50, totalMs, distance)).toBe(distance)
        expect(computeDaggerAttackTranslation(70, totalMs, distance)).toBe(
          Math.round(Math.cos(Math.PI / 4) * distance),
        )
        expect(computeDaggerAttackTranslation(totalMs, totalMs, distance)).toBe(0)
      } finally {
        Object.assign(WEAPON_ATTACK_VISUAL_CONFIG, previousTimings)
      }
    })

    it('returns 0 when elapsedMs is 0 or negative', () => {
      expect(computeDaggerAttackTranslation(0, 200, 30)).toBe(0)
      expect(computeDaggerAttackTranslation(-10, 200, 30)).toBe(0)
    })

    it('returns to its resting position at the configured total duration', () => {
      const durationMs = getDaggerAttackDurationMs()
      expect(computeDaggerAttackTranslation(durationMs, durationMs, 30)).toBe(0)
      expect(computeDaggerAttackTranslation(durationMs + 50, durationMs, 30)).toBe(0)
    })

    it('returns 0 when durationMs is <= 0', () => {
      expect(computeDaggerAttackTranslation(100, 0)).toBe(0)
      expect(computeDaggerAttackTranslation(100, -50)).toBe(0)
    })
  })

  describe('startDaggerAttackAnimation', () => {
    it('initializes attack state on dagger state object', () => {
      const previousTimings = {
        daggerStartupMs: WEAPON_ATTACK_VISUAL_CONFIG.daggerStartupMs,
        daggerHoldMs: WEAPON_ATTACK_VISUAL_CONFIG.daggerHoldMs,
        daggerRecoverMs: WEAPON_ATTACK_VISUAL_CONFIG.daggerRecoverMs,
      }
      WEAPON_ATTACK_VISUAL_CONFIG.daggerStartupMs = 20
      WEAPON_ATTACK_VISUAL_CONFIG.daggerHoldMs = 30
      WEAPON_ATTACK_VISUAL_CONFIG.daggerRecoverMs = 40

      try {
        const daggerState: MutableWorldObjectState = {
          equippedBy: 'player',
          attackDurationMs: 0,
          attackElapsedMs: 100,
          attackOffsetX: 15,
          weaponAttackDistance: 20,
        }

        const started = startDaggerAttackAnimation(daggerState)
        expect(started).toBe(true)
        expect(daggerState.attackElapsedMs).toBe(0)
        expect(daggerState.attackDurationMs).toBe(20 + 30 + 40)
        expect(daggerState.attackDurationMs).toBe(getDaggerAttackDurationMs())
        expect(daggerState.attackOffsetX).toBe(0)
      } finally {
        Object.assign(WEAPON_ATTACK_VISUAL_CONFIG, previousTimings)
      }
    })

    it('rejects starting new animation if an ongoing attack is still in progress', () => {
      const daggerState: MutableWorldObjectState = {
        equippedBy: 'player',
        attackDurationMs: 200,
        attackElapsedMs: 50,
        attackOffsetX: 10,
      }

      const started = startDaggerAttackAnimation(daggerState)
      expect(started).toBe(false)
      expect(daggerState.attackElapsedMs).toBe(50)
    })
  })

  describe('computeDaggerSlashAngle & computeSpearThrustTranslation & computeAttackLungeOffset', () => {
    it('uses configurable startup and recovery times for dagger and spear animations', () => {
      const previousTimings = {
        daggerStartupMs: WEAPON_ATTACK_VISUAL_CONFIG.daggerStartupMs,
        daggerRecoverMs: WEAPON_ATTACK_VISUAL_CONFIG.daggerRecoverMs,
        spearStartupMs: WEAPON_ATTACK_VISUAL_CONFIG.spearStartupMs,
        spearRecoverMs: WEAPON_ATTACK_VISUAL_CONFIG.spearRecoverMs,
      }

      WEAPON_ATTACK_VISUAL_CONFIG.daggerStartupMs = 80
      WEAPON_ATTACK_VISUAL_CONFIG.daggerRecoverMs = 40
      WEAPON_ATTACK_VISUAL_CONFIG.spearStartupMs = 80
      WEAPON_ATTACK_VISUAL_CONFIG.spearRecoverMs = 40

      try {
        expect(computeDaggerSlashAngle(80, 200)).toBe(WEAPON_ATTACK_VISUAL_CONFIG.daggerWindupDeg)
        expect(computeDaggerSlashAngle(160, 200)).toBe(WEAPON_ATTACK_VISUAL_CONFIG.daggerFollowThroughDeg)
        expect(computeSpearThrustTranslation(80, 200, 40)).toBe(40)
        expect(computeSpearThrustTranslation(160, 200, 40)).toBe(40)
        expect(getWeaponAttackDurationMs('spear')).toBe(80 + 40)
      } finally {
        Object.assign(WEAPON_ATTACK_VISUAL_CONFIG, previousTimings)
      }
    })

    it('winds up negative, swings positive, and mirrors when facing left', () => {
      expect(computeDaggerSlashAngle(0, 200, false)).toBe(0)
      expect(computeDaggerSlashAngle(200, 200, false)).toBe(0)

      const windup = computeDaggerSlashAngle(30, 200, false)
      const followThrough = computeDaggerSlashAngle(120, 200, false)
      expect(windup).toBeLessThan(0)
      expect(followThrough).toBeGreaterThan(0)
      expect(computeDaggerSlashAngle(30, 200, true)).toBe(-windup)
      expect(computeDaggerSlashAngle(120, 200, true)).toBe(-followThrough)
    })

    it('snaps spear out early and retracts smoothly', () => {
      const previousHoldMs = WEAPON_ATTACK_VISUAL_CONFIG.spearHoldMs
      WEAPON_ATTACK_VISUAL_CONFIG.spearHoldMs = 40

      try {
        const { spearStartupMs, spearHoldMs, spearRecoverMs } = WEAPON_ATTACK_VISUAL_CONFIG
        const durationMs = getWeaponAttackDurationMs('spear')
        const recoveryStartMs = durationMs - spearRecoverMs
        expect(durationMs).toBe(spearStartupMs + spearHoldMs + spearRecoverMs)
        expect(computeSpearThrustTranslation(0, durationMs, 40)).toBe(0)
        expect(computeSpearThrustTranslation(spearStartupMs + spearHoldMs / 2, durationMs, 40)).toBe(40)
        const retracting = computeSpearThrustTranslation((recoveryStartMs + durationMs) / 2, durationMs, 40)
        expect(retracting).toBeGreaterThan(0)
        expect(retracting).toBeLessThan(40)
        expect(computeSpearThrustTranslation(durationMs, durationMs, 40)).toBe(0)
      } finally {
        WEAPON_ATTACK_VISUAL_CONFIG.spearHoldMs = previousHoldMs
      }
    })

    it('computes directional lunge offset for attacker', () => {
      const rightLunge = computeAttackLungeOffset(50, 200, false, 10)
      const leftLunge = computeAttackLungeOffset(50, 200, true, 10)
      expect(rightLunge).toBeGreaterThan(0)
      expect(leftLunge).toBe(-rightLunge)
    })

    it('aligns thrown spear with velocity/target and spins thrown dagger across ticks', () => {
      expect(computeThrownWeaponAngle('spear', 0, 300, 0, 0, null, 1, 16.67)).toBe(90)
      expect(computeThrownWeaponAngle('spear', 0, 0, 100, 100, { targetX: 100, targetY: 0 }, 1, 16.67)).toBe(-90)

      const a0 = computeThrownWeaponAngle('dagger', 200, 0, 0, 0, null, 0, 16.67)
      const a1 = computeThrownWeaponAngle('dagger', 200, 0, 0, 0, null, 5, 16.67)
      expect(a1).not.toBe(a0)
    })
  })
})
