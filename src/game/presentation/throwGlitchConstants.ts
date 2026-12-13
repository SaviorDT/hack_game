/**
 * Tuning for the Throw Glitch: the effect on the sprite that `acc` names or has thrown.
 * Human-adjustable; every thrown sprite uses these values. Pixel sizes are screen pixels.
 */

/** Distance to the neighbours the high-pass filter compares against; larger keeps thicker edges. */
export const THROW_GLITCH_HIGH_PASS_RADIUS_PX = 4

/** Contrast of the detail the high-pass filter keeps. */
export const THROW_GLITCH_HIGH_PASS_GAIN = 4

/** Grey level of flat areas in the high-pass image (0 black, 1 white). */
export const THROW_GLITCH_HIGH_PASS_BIAS = 0.5

/** Share of time sections that show the high-pass image instead of the normal one (0 to 1). */
export const THROW_GLITCH_HIGH_PASS_CHANCE = 0.5

/** How often the sprite picks again between high-pass and normal. */
export const THROW_GLITCH_SWITCH_INTERVAL_MS = 90

/** Strength of the grain added to the sprite (0 to 1). */
export const THROW_GLITCH_NOISE_AMOUNT = 0.35

/** Size of one noise grain; larger looks more retro. */
export const THROW_GLITCH_NOISE_PIXEL_SIZE = 4

/** Furthest a slice is shifted along the displacement line, either way. */
export const THROW_GLITCH_DISPLACEMENT_MAX_PX = 14

/** Thickness of the slices cut across the displacement line. */
export const THROW_GLITCH_SLICE_SIZE_PX = 8

/** How often the slices get new shifts. */
export const THROW_GLITCH_DISPLACEMENT_INTERVAL_MS = 60

/** How long the effect takes to fade once the sprite is no longer named or thrown. */
export const THROW_GLITCH_FADE_OUT_MS = 120

/** Multiplier on slice shift and noise at the start of the impulse when A is typed. */
export const THROW_GLITCH_SOURCE_IMPULSE_MULTIPLIER = 8

/** How long the impulse when A is typed takes to decay. */
export const THROW_GLITCH_SOURCE_IMPULSE_DURATION_MS = 180

/** Multiplier on slice shift and noise at the start of the impulse when B is typed. */
export const THROW_GLITCH_TARGET_IMPULSE_MULTIPLIER = 4

/** How long the impulse when B is typed takes to decay. */
export const THROW_GLITCH_TARGET_IMPULSE_DURATION_MS = 120
