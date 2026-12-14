import type { AccFeedbackStage } from '../commands/accPreview.ts'

/**
 * Glitch effect shader tuning constants for Command Mode time dilation.
 * Tuned conservatively so the command prompt and battlefield remain legible.
 * Human-adjustable parameters for visual tuning.
 */

export interface GlitchRange {
  readonly min: number
  readonly max: number
}

/** Profile representing a distinct glitch range configuration active during a time section. */
export interface GlitchTimeSection {
  readonly name: string
  readonly power: GlitchRange
  readonly blockSize: GlitchRange
}

/**
 * Horizontal pixel displacement strength range per row.
 * Each horizontal slice receives a pseudo-random power within this range.
 */
export const DEFAULT_GLITCH_SHAKE_POWER: GlitchRange = {
  min: 0.0005,
  max: 0.003,
}
export const DEFAULT_GLITCH_SHAKE_POWER_MIN = DEFAULT_GLITCH_SHAKE_POWER.min
export const DEFAULT_GLITCH_SHAKE_POWER_MAX = DEFAULT_GLITCH_SHAKE_POWER.max

/** Probability of jitter activation per block slice cycle (0.0 to 1.0). */
export const DEFAULT_GLITCH_SHAKE_RATE = 1.0

/** Temporal oscillation speed of the glitch jitter. */
export const DEFAULT_GLITCH_SHAKE_SPEED = 0.001

/**
 * Vertical block size (granularity) range per row.
 * Smaller numbers = taller chunky blocks, larger numbers = thinner horizontal scanlines.
 */
export const DEFAULT_GLITCH_SHAKE_BLOCK_SIZE: GlitchRange = {
  min: 16.0,
  max: 64.0,
}
export const DEFAULT_GLITCH_SHAKE_BLOCK_SIZE_MIN = DEFAULT_GLITCH_SHAKE_BLOCK_SIZE.min
export const DEFAULT_GLITCH_SHAKE_BLOCK_SIZE_MAX = DEFAULT_GLITCH_SHAKE_BLOCK_SIZE.max

/** Duration in seconds of each time section (how often the active range switches). */
export const DEFAULT_GLITCH_TIME_SECTION_DURATION_SEC = 0.35

/**
 * Pre-defined range sections. The shader dynamically switches between these ranges
 * in each time section, giving distinct rhythmic glitch phases.
 */
export const DEFAULT_GLITCH_TIME_SECTIONS: readonly GlitchTimeSection[] = [
  {
    name: 'subtle-static',
    power: { min: 0.0003, max: 0.0015 },
    blockSize: { min: 32.0, max: 64.0 },
  },
  {
    name: 'chunky-tear',
    power: { min: 0.002, max: 0.006 },
    blockSize: { min: 10.0, max: 24.0 },
  },
  {
    name: 'medium-jitter',
    power: { min: 0.0008, max: 0.0035 },
    blockSize: { min: 20.0, max: 48.0 },
  },
  {
    name: 'micro-scanline',
    power: { min: 0.0002, max: 0.001 },
    blockSize: { min: 48.0, max: 80.0 },
  },
]

/**
 * Selection strategy across time sections:
 * - 'cycle': Sequentially loops through sections.
 * - 'random': Deterministically picks a pseudo-random section based on the current time section index.
 */
export const DEFAULT_GLITCH_TIME_SECTION_MODE: 'cycle' | 'random' = 'random'

/**
 * Resolves the active GlitchTimeSection for a given elapsed time in seconds.
 */
export function resolveGlitchTimeSection(
  timeSeconds: number,
  sections: readonly GlitchTimeSection[] = DEFAULT_GLITCH_TIME_SECTIONS,
  sectionDurationSec: number = DEFAULT_GLITCH_TIME_SECTION_DURATION_SEC,
  mode: 'cycle' | 'random' = DEFAULT_GLITCH_TIME_SECTION_MODE,
): GlitchTimeSection {
  if (!sections || sections.length === 0) {
    return {
      name: 'default',
      power: DEFAULT_GLITCH_SHAKE_POWER,
      blockSize: DEFAULT_GLITCH_SHAKE_BLOCK_SIZE,
    }
  }

  const duration = Math.max(0.001, sectionDurationSec)
  const sectionIndex = Math.floor(Math.max(0, timeSeconds) / duration)

  if (mode === 'random') {
    // Deterministic pseudo-random integer selection based on sectionIndex
    const hash = Math.abs(Math.sin(sectionIndex * 12.9898 + 78.233) * 43758.5453)
    const index = Math.floor((hash - Math.floor(hash)) * sections.length)
    return sections[index]
  }

  const index = sectionIndex % sections.length
  return sections[index]
}

/** Chromatic aberration offset distance for red and blue channel separation. */
export const DEFAULT_GLITCH_SHAKE_COLOR_RATE = 0.003

const BASELINE_MAX_HORIZONTAL_SHIFT = 0.006

/**
 * Maximum steady-state horizontal shift distance across time sections (in UV power units).
 * Scales each section's `power.max` proportionally relative to the 0.006 baseline,
 * and is multiplied by `DEFAULT_GLITCH_IMPULSE_MULTIPLIER` during start/end impulses.
 */
export const DEFAULT_GLITCH_MAX_HORIZONTAL_SHIFT = BASELINE_MAX_HORIZONTAL_SHIFT

/** Resolves the multiplier scaling time-section `power.max` from `DEFAULT_GLITCH_MAX_HORIZONTAL_SHIFT`. */
export function resolveHorizontalShiftScale(
  maxHorizontalShift: number = DEFAULT_GLITCH_MAX_HORIZONTAL_SHIFT,
): number {
  return Math.max(0, maxHorizontalShift) / BASELINE_MAX_HORIZONTAL_SHIFT
}

/**
 * Multiplier on the Command Mode horizontal shift (slice displacement and chromatic aberration) per `acc` draft stage,
 * timed like the music degrade: command mode opened, A named, B named. Tunable.
 */
export const ACC_STAGE_GLITCH_SHIFT_MULTIPLIER = {
  command: 1.0,
  source: 1.8,
  target: 2.6,
} as const

/** The horizontal shift multiplier for a draft stage; 1 outside command mode. */
export function resolveAccStageShiftMultiplier(stage: AccFeedbackStage): number {
  return stage === 'off' ? 1.0 : ACC_STAGE_GLITCH_SHIFT_MULTIPLIER[stage]
}

/** Base multiplier applied to chromatic aberration color rate and horizontal shift distance during start/end impulse. */
export const DEFAULT_GLITCH_IMPULSE_MULTIPLIER = 40

/**
 * Peak multiplier of the smaller impulse played when a drafted `acc` finishes A (names its source) and again when it
 * finishes B (names its target). Applied to both color rate and horizontal shift. Tunable.
 */
export const ACC_STAGE_GLITCH_IMPULSE_MULTIPLIER = 5

/** Duration in milliseconds of the `acc` stage impulse. Tunable. */
export const ACC_STAGE_GLITCH_IMPULSE_DURATION_MS = 100

/** Multiplier for chromatic aberration color rate during start/end impulse. */
export const DEFAULT_GLITCH_IMPULSE_COLOR_RATE_MULTIPLIER = DEFAULT_GLITCH_IMPULSE_MULTIPLIER

/** Multiplier for maximum horizontal shift distance during start/end impulse. */
export const DEFAULT_GLITCH_IMPULSE_HORIZONTAL_SHIFT_MULTIPLIER = DEFAULT_GLITCH_IMPULSE_MULTIPLIER

/** Duration in milliseconds of the glitch impulse when entering Command Mode. */
export const DEFAULT_GLITCH_IMPULSE_START_DURATION_MS = 100

/** Duration in milliseconds of the glitch impulse when exiting Command Mode. */
export const DEFAULT_GLITCH_IMPULSE_END_DURATION_MS = 100

/** Fallback duration alias for general impulse tweens. */
export const DEFAULT_GLITCH_IMPULSE_DURATION_MS = DEFAULT_GLITCH_IMPULSE_START_DURATION_MS

/** Duration in milliseconds for the shader shake_power to fade in when entering Command Mode. */
export const GLITCH_FADE_IN_MS = 100

/** Duration in milliseconds for the shader shake_power to fade out when leaving Command Mode. */
export const GLITCH_FADE_OUT_MS = 50


/** Duration in milliseconds of the whole-screen glitch burst triggered on reset. */
export const RESET_GLITCH_DURATION_MS = 450

/** Minimum horizontal slice displacement during a reset glitch burst. */
export const RESET_GLITCH_SHAKE_POWER_MIN = 1.04

/** Maximum horizontal slice displacement during a reset glitch burst. */
export const RESET_GLITCH_SHAKE_POWER_MAX = 1.35

/** Minimum vertical block slice granularity during a reset glitch burst (chunky whole-screen tears). */
export const RESET_GLITCH_BLOCK_SIZE_MIN = 10.0

/** Maximum vertical block slice granularity during a reset glitch burst. */
export const RESET_GLITCH_BLOCK_SIZE_MAX = 20.0

/** Chromatic aberration RGB split distance during a reset glitch burst. */
export const RESET_GLITCH_COLOR_RATE = 0.58

/** Temporal oscillation speed during a reset glitch burst. */
export const RESET_GLITCH_SHAKE_SPEED = 0.004
