import type { WorldObject } from '../domain/WorldObject.ts'
import type { WorldState } from '../domain/WorldState.ts'
import { RESET_GLITCH_DURATION_MS } from './glitchShaderConstants.ts'
import type { SoundId } from './soundConstants.ts'

/**
 * How long the game runs after the room scroll into a Boss's Room before the Boss Intro starts (ms, real time),
 * with the Boss still dormant. Not part of the intro's own timeline below. Tunable.
 */
export const BOSS_INTRO_DELAY_MS = 1000

/** The warning typed into the top bar of the Boss Intro letterbox. */
// 33 char
export const BOSS_INTRO_WARNING = '> WARNING: hostile process detected'
/** The title typed slowly into the bottom bar, one camera shake per character. */
export const BOSS_INTRO_TITLE = 'WARDEN'
/** When the warning starts typing, and how long each of its characters takes (ms). Tunable. */
export const BOSS_INTRO_WARNING_START_MS = 500
export const BOSS_INTRO_WARNING_CHAR_MS = 34
/** When the title starts typing, and how long each of its characters takes (ms). Tunable. */
export const BOSS_INTRO_TITLE_START_MS = 2200
export const BOSS_INTRO_TITLE_CHAR_MS = 230
/** The three glitches of the outro, small, small and big: when each starts (ms) and its share of a full reset glitch. Tunable. */
export const BOSS_INTRO_GLITCHES: readonly { readonly atMs: number; readonly strength: number }[] = [
  { atMs: 3850, strength: 0.4 },
  { atMs: 4000, strength: 0.4 },
  { atMs: 4650, strength: 2 },
]

/** How the Boss is drawn: hidden through the first glitch, red from the middle of the second, as usual from the middle of the third. */
export type BossReveal = 'hidden' | 'red' | 'normal'

export interface BossIntroFrame {
  readonly warningChars: number
  readonly titleChars: number
  readonly bossReveal: BossReveal
  /** The letterbox is on screen until the middle of the last (big) glitch. */
  readonly letterbox: boolean
  readonly done: boolean
}

/** Something that happens once, at one moment of the intro. */
export interface BossIntroEvent {
  readonly atMs: number
  readonly sound?: SoundId
  readonly shake?: true
  /** Starts a glitch of this strength (0 to 1). */
  readonly glitch?: number
}

/** The whole intro lasts until the big glitch has died down. */
export function bossIntroDurationMs(): number {
  const last = BOSS_INTRO_GLITCHES[BOSS_INTRO_GLITCHES.length - 1]
  return last.atMs + RESET_GLITCH_DURATION_MS
}

/** The middle of a glitch, where what it changes on screen changes: at its strongest tearing, it hides the cut. */
export function glitchMidpointMs(glitch: { readonly atMs: number }): number {
  return glitch.atMs + RESET_GLITCH_DURATION_MS / 2
}

/** How many characters of a `length`-long text typed from `startMs`, `charMs` apart, show at `elapsedMs`. */
function typedChars(elapsedMs: number, startMs: number, charMs: number, length: number): number {
  if (elapsedMs < startMs) return 0
  return Math.min(length, Math.floor((elapsedMs - startMs) / charMs) + 1)
}

export function bossIntroFrame(elapsedMs: number): BossIntroFrame {
  const [, second, third] = BOSS_INTRO_GLITCHES.map(glitchMidpointMs)
  const bossReveal: BossReveal = elapsedMs >= third ? 'normal' : elapsedMs >= second ? 'red' : 'hidden'
  return {
    warningChars: typedChars(elapsedMs, BOSS_INTRO_WARNING_START_MS, BOSS_INTRO_WARNING_CHAR_MS, BOSS_INTRO_WARNING.length),
    titleChars: typedChars(elapsedMs, BOSS_INTRO_TITLE_START_MS, BOSS_INTRO_TITLE_CHAR_MS, BOSS_INTRO_TITLE.length),
    bossReveal,
    letterbox: elapsedMs < third,
    done: elapsedMs >= bossIntroDurationMs(),
  }
}

/** Every event of the intro, in time order. */
export function bossIntroSchedule(): BossIntroEvent[] {
  const events: BossIntroEvent[] = [{ atMs: 0, sound: 'bossAlarm' }]
  for (let index = 0; index < BOSS_INTRO_WARNING.length; index += 1) {
    if (BOSS_INTRO_WARNING[index] === ' ') continue
    events.push({ atMs: BOSS_INTRO_WARNING_START_MS + index * BOSS_INTRO_WARNING_CHAR_MS, sound: 'keyType' })
  }
  for (let index = 0; index < BOSS_INTRO_TITLE.length; index += 1) {
    events.push({ atMs: BOSS_INTRO_TITLE_START_MS + index * BOSS_INTRO_TITLE_CHAR_MS, sound: 'bossType', shake: true })
  }
  const strongest = Math.max(...BOSS_INTRO_GLITCHES.map((glitch) => glitch.strength))
  for (const { atMs, strength } of BOSS_INTRO_GLITCHES) {
    events.push({ atMs, glitch: strength, sound: strength >= strongest ? 'bossGlitchBig' : 'bossGlitchSmall' })
  }
  return events.sort((a, b) => a.atMs - b.atMs)
}

/** The events between two moments of the intro, `prevMs` excluded and `nextMs` included, so each fires once. */
export function bossIntroEvents(prevMs: number, nextMs: number): BossIntroEvent[] {
  return bossIntroSchedule().filter((event) => event.atMs > prevMs && event.atMs <= nextMs)
}

/**
 * The Boss to introduce when the player has just walked into the current room through one of `fromRoomId`'s Exits:
 * a living Boss in that room. Undefined for any other change of room (a load or Room Reset has no `fromRoomId`).
 */
export function findIntroBoss(state: WorldState, fromRoomId: string | undefined): WorldObject | undefined {
  if (!fromRoomId || state.outcome !== 'playing') return undefined
  const from = state.rooms.find((room) => room.id === fromRoomId)
  const walkedIn = from?.exits.some((exit) => exit.targetRoomId === state.currentRoomId && !exit.endsGame)
  if (!walkedIn) return undefined
  return state.worldObjects.find(
    (object) =>
      object.roomId === state.currentRoomId &&
      object.metadata.kind === 'boss' &&
      (object.state as { alive?: unknown } | undefined)?.alive !== false,
  )
}
