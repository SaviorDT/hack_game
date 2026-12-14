import idle from '../../assets/game/characters/boss/idle.png'
import stepA from '../../assets/game/characters/boss/step-a.png'
import stepB from '../../assets/game/characters/boss/step-b.png'
import anticipation from '../../assets/game/characters/boss/pre-attack.png'
import attack from '../../assets/game/characters/boss/attack.png'
import recover from '../../assets/game/characters/boss/recover.png'

export const BOSS_TEXTURE_KEY = 'boss-idle'
export const BOSS_TEXTURE_URLS = {
  [BOSS_TEXTURE_KEY]: idle,
  'boss-step-a': stepA,
  'boss-step-b': stepB,
  'boss-pre-attack': anticipation,
  'boss-attack': attack,
  'boss-recover': recover,
} as const

/** Reuse the character animation cadence while keeping every Boss state in its own artwork. */
export function bossTexture(ordinaryTexture: string, mode: unknown, dying: boolean): string {
  if (dying) return BOSS_TEXTURE_KEY
  if (mode === 'retreat') return 'boss-pre-attack'
  if (mode === 'dash' || mode === 'volley') return 'boss-attack'
  if (mode === 'recover') return 'boss-recover'
  const candidate = ordinaryTexture.replace(/^guard-/, 'boss-')
  return candidate in BOSS_TEXTURE_URLS ? candidate : BOSS_TEXTURE_KEY
}
