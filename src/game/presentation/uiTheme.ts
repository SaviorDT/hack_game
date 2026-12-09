export const TERMINAL_FONT = '"Press Start 2P", monospace'
/** Reserved for active selections and hero titles, never standard content or list items. */

// https://lospec.com/palette-list/optimized-grayscale-4 modified to be more readable on dark backgrounds
export const COLOR_WHITE = '#ffffff'
export const COLOR_DIM = '#505050'
export const COLOR_MUTED = '#202020'
export const COLOR_PROMPT = '#a0a0a0'
export const TEXT_COLOR = COLOR_PROMPT
export const VALUE_COLOR = '#64ffda'

/** Soft white and crimson red from the existing room palette for health-reactive name tags. */
export const NAME_TAG_FULL_HEALTH_COLOR = '#d6d6d6'
export const NAME_TAG_LOW_HEALTH_COLOR = '#e3595b'
/** Rejected command results: the crimson red the room already uses for low health. */
export const COLOR_ERROR = NAME_TAG_LOW_HEALTH_COLOR

function parseHexChannel(hex: string, offset: number): number {
  return Number.parseInt(hex.slice(offset, offset + 2), 16)
}

/** Linearly interpolates between two `#rrggbb` hex colors by `ratio` clamped to `[0, 1]`. */
export function interpolateHexColor(fromHex: string, toHex: string, ratio: number): string {
  const t = Math.max(0, Math.min(1, ratio))
  const r = Math.round(parseHexChannel(fromHex, 1) + (parseHexChannel(toHex, 1) - parseHexChannel(fromHex, 1)) * t)
  const g = Math.round(parseHexChannel(fromHex, 3) + (parseHexChannel(toHex, 3) - parseHexChannel(fromHex, 3)) * t)
  const b = Math.round(parseHexChannel(fromHex, 5) + (parseHexChannel(toHex, 5) - parseHexChannel(fromHex, 5)) * t)
  const hex = (value: number) => value.toString(16).padStart(2, '0')
  return `#${hex(r)}${hex(g)}${hex(b)}`
}

/** Returns a name tag hex color from soft white to crimson red based on remaining health, or `TEXT_COLOR` if unhealthed. */
export function nameTagColorForHealth(health: unknown, maxHealth: unknown): string {
  if (typeof health !== 'number' || typeof maxHealth !== 'number' || maxHealth <= 0) {
    return TEXT_COLOR
  }
  return interpolateHexColor(NAME_TAG_LOW_HEALTH_COLOR, NAME_TAG_FULL_HEALTH_COLOR, health / maxHealth)
}

export const TYPING_SPEED_MS = 15
export const POPUP_FADE_DURATION_MS = 100
export const POPUP_DISPLAY_DURATION_MS = 1200

export const PANEL_BG = 0x000000
export const PANEL_BG_ALPHA = 0.90
export const PANEL_BORDER = 0x333333
export const PANEL_BORDER_WIDTH = 2
