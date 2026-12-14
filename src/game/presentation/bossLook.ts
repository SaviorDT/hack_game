import { BOSS_CONFIG } from '../content/bossConstants.ts'
import idle from '../../assets/game/characters/boss/idle.png'
import idleNoEye from '../../assets/game/characters/boss/idle-no-eye.png'
import stepA from '../../assets/game/characters/boss/step-a.png'
import stepB from '../../assets/game/characters/boss/step-b.png'
import anticipation from '../../assets/game/characters/boss/pre-attack.png'
import attack from '../../assets/game/characters/boss/attack.png'
import recover from '../../assets/game/characters/boss/recover.png'

export const BOSS_TEXTURE_KEY = 'boss-idle'
/** The idle frame with the eye dark, shown while the Boss wakes up. */
export const BOSS_ASLEEP_TEXTURE_KEY = 'boss-idle-no-eye'
export const BOSS_TEXTURE_URLS = {
  [BOSS_TEXTURE_KEY]: idle,
  [BOSS_ASLEEP_TEXTURE_KEY]: idleNoEye,
  'boss-step-a': stepA,
  'boss-step-b': stepB,
  'boss-pre-attack': anticipation,
  'boss-attack': attack,
  'boss-recover': recover,
} as const

/**
 * True while the Boss is still waking: the first `wakeMs` of its spawn hold, counted from a full `spawnHoldMs` (which
 * it also holds while dormant, so the Boss Intro reveals it with its eye dark).
 */
export function isBossAsleep(spawnHoldMs: unknown): boolean {
  return typeof spawnHoldMs === 'number' && spawnHoldMs > BOSS_CONFIG.spawnHoldMs - BOSS_CONFIG.wakeMs
}

/** Reuse the character animation cadence while keeping every Boss state in its own artwork. */
export function bossTexture(ordinaryTexture: string, mode: unknown, dying: boolean, asleep = false): string {
  if (dying) return BOSS_TEXTURE_KEY
  if (asleep) return BOSS_ASLEEP_TEXTURE_KEY
  if (mode === 'retreat') return 'boss-pre-attack'
  if (mode === 'dash' || mode === 'volley') return 'boss-attack'
  if (mode === 'recover') return 'boss-recover'
  const candidate = ordinaryTexture.replace(/^guard-/, 'boss-')
  return candidate in BOSS_TEXTURE_URLS ? candidate : BOSS_TEXTURE_KEY
}
