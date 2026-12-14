import idle from '../../assets/game/characters/rat/idle.png'
import stepA from '../../assets/game/characters/rat/step-a.png'
import stepB from '../../assets/game/characters/rat/step-b.png'
import attack from '../../assets/game/characters/rat/attack.png'
import dazed from '../../assets/game/characters/rat/dazed.png'

export const RAT_TEXTURE_KEY = 'rat'
export const RAT_ATTACK_TEXTURE_KEY = 'rat-attack'
export const RAT_DAZED_TEXTURE_KEY = 'rat-dazed'
export const RAT_TEXTURE_URLS = {
  [RAT_TEXTURE_KEY]: idle,
  'rat-step-a': stepA,
  'rat-step-b': stepB,
  [RAT_ATTACK_TEXTURE_KEY]: attack,
  [RAT_DAZED_TEXTURE_KEY]: dazed,
} as const

/** How long the lunge shows after a bite (ms of the combat feedback's attack age). */
export const RAT_ATTACK_POSE_MS = 180

export interface RatLook {
  /** It moved since the last frame drawn. */
  readonly moving: boolean
  readonly tick: number
  /** Age of its last bite in the combat feedback, if it is still being shown. */
  readonly attackAge: number | undefined
  /** Thrown or dazed after landing (its `dazedRemainingMs` is above 0). */
  readonly dazed: boolean
  readonly dying: boolean
}

/**
 * Slumped with stars overhead while dazed; the lunge right after a bite; otherwise the guard's walking cadence over the
 * two running frames.
 */
export function ratTexture({ moving, tick, attackAge, dazed, dying }: RatLook): string {
  if (dying) return RAT_TEXTURE_KEY
  if (dazed) return RAT_DAZED_TEXTURE_KEY
  if (attackAge !== undefined && attackAge < RAT_ATTACK_POSE_MS) return RAT_ATTACK_TEXTURE_KEY
  if (!moving) return RAT_TEXTURE_KEY
  const step = [0, 1, 0, 2][Math.floor(tick / 7) % 4]
  return step === 0 ? RAT_TEXTURE_KEY : `rat-step-${step === 1 ? 'a' : 'b'}`
}
