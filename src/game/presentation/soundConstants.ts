export type SoundId =
  | 'uiMove'
  | 'uiConfirm'
  | 'uiCancel'
  | 'commandEnter'
  | 'commandExit'
  | 'commandSubmit'
  | 'commandError'
  | 'keyType'
  | 'keyBackspace'
  | 'attack'
  | 'hitEnemy'
  | 'hitPlayer'
  | 'enemyDefeat'
  | 'playerDefeat'
  | 'pickup'
  | 'throwLaunch'
  | 'accLock'
  | 'accLockTarget'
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
  | 'pauseOpen'
  | 'gameStart'
  | 'bossAlarm'
  | 'bossType'
  | 'bossGlitchSmall'
  | 'bossGlitchBig'
  | 'bossDashCrash'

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

/** A raw square wave held at a low sample rate (`holdHz`), for audible aliasing. */
export interface CrushStep {
  readonly startHz: number
  readonly endHz?: number
  readonly holdHz: number
  readonly offsetSec: number
  readonly durationSec: number
  readonly gain: number
}

export interface SoundRecipe {
  readonly tones?: readonly ToneStep[]
  readonly noises?: readonly NoiseStep[]
  readonly crushes?: readonly CrushStep[]
}

export const SOUND_MASTER_VOLUME = 2
export const SOUND_ENV_FLOOR = 0.0001
export const DEFAULT_SOUND_MUTED = false
/** Minimum gap (seconds) between duplicate triggers of the same combat/event sound to prevent harsh stacking. */
export const SOUND_COOLDOWN_SEC = 0.04
/** Fractional pitch jitter (+/-) applied to high-frequency combat/impact cues for a less mechanical feel. */
export const SOUND_PITCH_JITTER_RANGE = 0.04

export const SOUND_COOLDOWN_EXEMPT_IDS: ReadonlySet<SoundId> = new Set([
  'keyType',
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
  'keyBackspace',
])

/** The tones and noise shared by both `acc` lock sounds. */
const ACC_LOCK_BASE: SoundRecipe = {
  tones: [
    { wave: 'sawtooth', startHz: 82, endHz: 41, offsetSec: 0, durationSec: 0.2, gain: 0.7 },
    { wave: 'square', startHz: 55, endHz: 38, offsetSec: 0, durationSec: 0.2, gain: 0.5 },
  ],
  noises: [{ offsetSec: 0, durationSec: 0.16, gain: 0.85 }],
}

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
  // The `keyType` thock and snap, but sliding down in pitch with a second, softer
  // snap trailing it, so it reads as a character being pulled back out.
  keyBackspace: {
    tones: [{ wave: 'triangle', startHz: 220, endHz: 25, offsetSec: 0, durationSec: 0.05, gain: 0.62 }],
    noises: [
      { offsetSec: 0, durationSec: 0.012, gain: 0.26 },
      { offsetSec: 0.022, durationSec: 0.018, gain: 0.14 },
    ],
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
  // Played when a typed `acc` command first names A. A dirty glitch: high
  // sweeps crushed to a low sample rate so they alias, over a heavy low rumble.
  accLock: {
    ...ACC_LOCK_BASE,
    crushes: [
      // { startHz: 3900, endHz: 600, holdHz: 4200, offsetSec: 0, durationSec: 0.09, gain: 0.4 },
      { startHz: 1300, endHz: 5200, holdHz: 2700, offsetSec: 0.06, durationSec: 0.12, gain: 0.35 },
      // { startHz: 110, endHz: 110, holdHz: 900, offsetSec: 0, durationSec: 0.2, gain: 0.45 },
    ],
  },
  // Played when a typed `acc` command names B: `accLock` without its crushed sweeps.
  accLockTarget: ACC_LOCK_BASE,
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
  /** Pause menu opens: a falling three-step power-down blip, cut in with the menu melody. */
  pauseOpen: {
    tones: [
      { wave: 'square', startHz: 1318.5, offsetSec: 0, durationSec: 0.05, gain: 0.36 },
      { wave: 'square', startHz: 987.77, offsetSec: 0.055, durationSec: 0.05, gain: 0.36 },
      { wave: 'square', startHz: 659.25, endHz: 494, offsetSec: 0.11, durationSec: 0.11, gain: 0.38 },
    ],
  },
  /** New game or resumed game: a rising boot-up sweep landing on a high blip, cut in with the full track. */
  gameStart: {
    tones: [
      { wave: 'square', startHz: 330, endHz: 1320, offsetSec: 0, durationSec: 0.12, gain: 0.34 },
      { wave: 'square', startHz: 1760, offsetSec: 0.13, durationSec: 0.09, gain: 0.38 },
    ],
    noises: [{ offsetSec: 0, durationSec: 0.03, gain: 0.12 }],
  },
  /** Boss Intro opens: a two-tone alarm warble, crushed so it aliases like a broken siren. */
  bossAlarm: {
    tones: [
      { wave: 'square', startHz: 880, offsetSec: 0, durationSec: 0.12, gain: 0.34 },
      { wave: 'square', startHz: 587, offsetSec: 0.13, durationSec: 0.12, gain: 0.34 },
      { wave: 'square', startHz: 880, offsetSec: 0.26, durationSec: 0.12, gain: 0.34 },
      { wave: 'square', startHz: 587, endHz: 440, offsetSec: 0.39, durationSec: 0.2, gain: 0.36 },
    ],
    crushes: [{ startHz: 1760, endHz: 1174, holdHz: 3100, offsetSec: 0, durationSec: 0.58, gain: 0.16 }],
  },
  /** One heavy letter of the Boss's name: a deep thock under a noise snap and a short crushed hit. */
  bossType: {
    tones: [
      { wave: 'triangle', startHz: 90, endHz: 45, offsetSec: 0, durationSec: 0.16, gain: 0.8 },
      { wave: 'square', startHz: 110, endHz: 55, offsetSec: 0, durationSec: 0.08, gain: 0.3 },
    ],
    noises: [{ offsetSec: 0, durationSec: 0.05, gain: 0.4 }],
    crushes: [{ startHz: 420, endHz: 140, holdHz: 1500, offsetSec: 0, durationSec: 0.09, gain: 0.25 }],
  },
  /** A small Boss Intro glitch: a short aliasing sweep. */
  bossGlitchSmall: {
    crushes: [{ startHz: 2600, endHz: 700, holdHz: 2300, offsetSec: 0, durationSec: 0.12, gain: 0.32 }],
    noises: [{ offsetSec: 0, durationSec: 0.05, gain: 0.18 }],
  },
  /** The big Boss Intro glitch: a long crushed sweep and noise burst over a sub-bass drop. */
  bossGlitchBig: {
    tones: [{ wave: 'sawtooth', startHz: 110, endHz: 30, offsetSec: 0, durationSec: 0.45, gain: 0.7 }],
    noises: [{ offsetSec: 0, durationSec: 0.22, gain: 0.5 }],
    crushes: [
      { startHz: 4200, endHz: 300, holdHz: 2600, offsetSec: 0, durationSec: 0.32, gain: 0.38 },
      { startHz: 900, endHz: 3800, holdHz: 1900, offsetSec: 0.08, durationSec: 0.22, gain: 0.26 },
    ],
  },
  /** The Boss's dash crashes into a wall: a sub-bass slam under a noise burst and a crushed crunch, then falling rubble. */
  bossDashCrash: {
    tones: [
      { wave: 'triangle', startHz: 120, endHz: 32, offsetSec: 0, durationSec: 0.34, gain: 0.85 },
      { wave: 'sawtooth', startHz: 85, endHz: 35, offsetSec: 0, durationSec: 0.2, gain: 0.5 },
    ],
    noises: [
      { offsetSec: 0, durationSec: 0.16, gain: 0.6 },
      { offsetSec: 0.15, durationSec: 0.07, gain: 0.2 },
      { offsetSec: 0.25, durationSec: 0.06, gain: 0.12 },
    ],
    crushes: [{ startHz: 700, endHz: 90, holdHz: 1400, offsetSec: 0, durationSec: 0.16, gain: 0.3 }],
  },
}
