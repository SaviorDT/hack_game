export type SoundId =
  | 'uiMove'
  | 'uiConfirm'
  | 'uiCancel'
  | 'commandEnter'
  | 'commandExit'
  | 'commandSubmit'
  | 'commandError'
  | 'keyType'
  | 'keyComplete'
  | 'keyBackspace'
  | 'attack'
  | 'hitEnemy'
  | 'hitPlayer'
  | 'enemyDefeat'
  | 'playerDefeat'
  | 'pickup'
  | 'throwLaunch'
  | 'roomEnter'
  | 'roomReset'
  | 'exitUnlock'
  | 'platePress'
  | 'plateRelease'
  | 'arrowShoot'
  | 'arrowHit'
  | 'enemyPreAttack'
  | 'weaponBreak'
  | 'victory'

export interface ToneStep {
  readonly wave: OscillatorType
  readonly startHz: number
  readonly endHz?: number
  readonly offsetSec: number
  readonly durationSec: number
  readonly gain: number
}

export interface NoiseStep {
  readonly offsetSec: number
  readonly durationSec: number
  readonly gain: number
}

export interface SoundRecipe {
  readonly tones?: readonly ToneStep[]
  readonly noises?: readonly NoiseStep[]
}

export const SOUND_MASTER_VOLUME = 0.22
export const SOUND_ENV_FLOOR = 0.0001
export const DEFAULT_SOUND_MUTED = false
/** Minimum gap (seconds) between duplicate triggers of the same combat/event sound to prevent harsh stacking. */
export const SOUND_COOLDOWN_SEC = 0.04
/** Fractional pitch jitter (+/-) applied to high-frequency combat/impact cues for a less mechanical feel. */
export const SOUND_PITCH_JITTER_RANGE = 0.04

export const SOUND_COOLDOWN_EXEMPT_IDS: ReadonlySet<SoundId> = new Set([
  'keyType',
  'keyComplete',
  'keyBackspace',
])

export const SOUND_PITCH_JITTER_IDS: ReadonlySet<SoundId> = new Set([
  'attack',
  'hitEnemy',
  'hitPlayer',
  'arrowShoot',
  'arrowHit',
  'weaponBreak',
  'keyType',
])

/**
 * PC-speaker / BIOS buzzer style procedural sound recipes.
 * Square waves with crisp envelopes emulate motherboard piezo beeps.
 */
export const SOUND_RECIPES: Readonly<Record<SoundId, SoundRecipe>> = {
  uiMove: {
    tones: [{ wave: 'square', startHz: 1040, offsetSec: 0, durationSec: 0.028, gain: 0.32 }],
  },
  uiConfirm: {
    tones: [
      { wave: 'square', startHz: 880, offsetSec: 0, durationSec: 0.045, gain: 0.36 },
      { wave: 'square', startHz: 1320, offsetSec: 0.05, durationSec: 0.065, gain: 0.36 },
    ],
  },
  uiCancel: {
    tones: [
      { wave: 'square', startHz: 520, offsetSec: 0, durationSec: 0.045, gain: 0.32 },
      { wave: 'square', startHz: 340, offsetSec: 0.05, durationSec: 0.06, gain: 0.3 },
    ],
  },
  commandEnter: {
    tones: [{ wave: 'square', startHz: 780, endHz: 320, offsetSec: 0, durationSec: 0.11, gain: 0.34 }],
  },
  commandExit: {
    tones: [{ wave: 'square', startHz: 360, endHz: 820, offsetSec: 0, durationSec: 0.09, gain: 0.32 }],
  },
  commandSubmit: {
    tones: [
      { wave: 'square', startHz: 960, offsetSec: 0, durationSec: 0.04, gain: 0.34 },
      { wave: 'square', startHz: 1440, offsetSec: 0.045, durationSec: 0.055, gain: 0.34 },
    ],
  },
  commandError: {
    tones: [
      { wave: 'square', startHz: 220, offsetSec: 0, durationSec: 0.08, gain: 0.44 },
      { wave: 'square', startHz: 165, offsetSec: 0.1, durationSec: 0.12, gain: 0.44 },
    ],
  },
  // Mechanical keyboard rather than a beep: a noise snap over a low "thock".
  keyType: {
    tones: [{ wave: 'triangle', startHz: 120, endHz: 90, offsetSec: 0, durationSec: 0.028, gain: 0.62 }],
    noises: [{ offsetSec: 0, durationSec: 0.012, gain: 0.3 }],
  },
  keyComplete: {
    tones: [
      { wave: 'square', startHz: 1175, offsetSec: 0, durationSec: 0.025, gain: 0.26 },
      { wave: 'square', startHz: 1568, offsetSec: 0.028, durationSec: 0.025, gain: 0.26 },
      { wave: 'square', startHz: 2093, offsetSec: 0.056, durationSec: 0.04, gain: 0.26 },
    ],
  },
  keyBackspace: {
    tones: [{ wave: 'square', startHz: 440, endHz: 250, offsetSec: 0, durationSec: 0.035, gain: 0.26 }],
  },
  attack: {
    tones: [{ wave: 'square', startHz: 620, endHz: 210, offsetSec: 0, durationSec: 0.065, gain: 0.32 }],
    noises: [{ offsetSec: 0, durationSec: 0.045, gain: 0.16 }],
  },
  hitEnemy: {
    tones: [
      { wave: 'square', startHz: 460, endHz: 180, offsetSec: 0, durationSec: 0.07, gain: 0.42 },
    ],
    noises: [{ offsetSec: 0, durationSec: 0.055, gain: 0.28 }],
  },
  hitPlayer: {
    tones: [
      { wave: 'sawtooth', startHz: 190, endHz: 95, offsetSec: 0, durationSec: 0.14, gain: 0.5 },
      { wave: 'square', startHz: 140, offsetSec: 0.04, durationSec: 0.1, gain: 0.38 },
    ],
    noises: [{ offsetSec: 0, durationSec: 0.08, gain: 0.25 }],
  },
  enemyDefeat: {
    tones: [
      { wave: 'square', startHz: 520, offsetSec: 0, durationSec: 0.06, gain: 0.4 },
      { wave: 'square', startHz: 390, offsetSec: 0.065, durationSec: 0.06, gain: 0.38 },
      { wave: 'square', startHz: 220, endHz: 110, offsetSec: 0.13, durationSec: 0.13, gain: 0.4 },
    ],
    noises: [{ offsetSec: 0.12, durationSec: 0.1, gain: 0.2 }],
  },
  playerDefeat: {
    tones: [
      { wave: 'square', startHz: 300, offsetSec: 0, durationSec: 0.11, gain: 0.46 },
      { wave: 'square', startHz: 220, offsetSec: 0.12, durationSec: 0.12, gain: 0.46 },
      { wave: 'square', startHz: 150, endHz: 75, offsetSec: 0.25, durationSec: 0.28, gain: 0.48 },
    ],
  },
  pickup: {
    tones: [
      { wave: 'square', startHz: 740, offsetSec: 0, durationSec: 0.05, gain: 0.34 },
      { wave: 'square', startHz: 1110, offsetSec: 0.055, durationSec: 0.08, gain: 0.36 },
    ],
  },
  throwLaunch: {
    tones: [{ wave: 'square', startHz: 380, endHz: 1360, offsetSec: 0, durationSec: 0.11, gain: 0.38 }],
  },
  roomEnter: {
    tones: [{ wave: 'square', startHz: 1000, offsetSec: 0, durationSec: 0.085, gain: 0.34 }],
  },
  roomReset: {
    tones: [
      { wave: 'square', startHz: 280, endHz: 140, offsetSec: 0, durationSec: 0.08, gain: 0.42 },
      { wave: 'square', startHz: 920, offsetSec: 0.11, durationSec: 0.075, gain: 0.36 },
    ],
    noises: [{ offsetSec: 0, durationSec: 0.11, gain: 0.26 }],
  },
  exitUnlock: {
    tones: [
      { wave: 'square', startHz: 660, offsetSec: 0, durationSec: 0.055, gain: 0.34 },
      { wave: 'square', startHz: 990, offsetSec: 0.06, durationSec: 0.055, gain: 0.34 },
      { wave: 'square', startHz: 1320, offsetSec: 0.12, durationSec: 0.095, gain: 0.38 },
    ],
  },
  platePress: {
    tones: [{ wave: 'square', startHz: 1240, endHz: 860, offsetSec: 0, durationSec: 0.04, gain: 0.32 }],
  },
  plateRelease: {
    tones: [{ wave: 'square', startHz: 720, endHz: 460, offsetSec: 0, durationSec: 0.04, gain: 0.26 }],
  },
  arrowShoot: {
    tones: [{ wave: 'square', startHz: 1480, endHz: 620, offsetSec: 0, durationSec: 0.06, gain: 0.28 }],
    noises: [{ offsetSec: 0, durationSec: 0.035, gain: 0.14 }],
  },
  arrowHit: {
    tones: [{ wave: 'square', startHz: 250, endHz: 110, offsetSec: 0, durationSec: 0.055, gain: 0.32 }],
    noises: [{ offsetSec: 0, durationSec: 0.045, gain: 0.2 }],
  },
  enemyPreAttack: {
    tones: [
      { wave: 'square', startHz: 440, offsetSec: 0, durationSec: 0.04, gain: 0.3 },
      { wave: 'square', startHz: 660, offsetSec: 0.045, durationSec: 0.045, gain: 0.32 },
    ],
  },
  weaponBreak: {
    tones: [
      { wave: 'square', startHz: 1680, endHz: 940, offsetSec: 0, durationSec: 0.045, gain: 0.34 },
      { wave: 'square', startHz: 1180, endHz: 520, offsetSec: 0.045, durationSec: 0.065, gain: 0.3 },
    ],
    noises: [{ offsetSec: 0, durationSec: 0.065, gain: 0.22 }],
  },
  victory: {
    tones: [
      { wave: 'square', startHz: 523.25, offsetSec: 0, durationSec: 0.08, gain: 0.38 },
      { wave: 'square', startHz: 659.25, offsetSec: 0.09, durationSec: 0.08, gain: 0.38 },
      { wave: 'square', startHz: 783.99, offsetSec: 0.18, durationSec: 0.08, gain: 0.38 },
      { wave: 'square', startHz: 1046.5, offsetSec: 0.27, durationSec: 0.18, gain: 0.42 },
    ],
  },
}
