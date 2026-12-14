import { describe, expect, it } from 'vitest'
import { ARENA_IDS } from '../content/arena.ts'
import { ROOM_OBJECTS } from '../content/room.ts'
import { createGameWorldState } from '../content/tutorialRooms.ts'
import type { WorldState } from '../domain/WorldState.ts'
import { getMutableWorldObjectState } from '../domain/WorldObjectState.ts'
import {
  BOSS_INTRO_GLITCHES,
  BOSS_INTRO_TITLE,
  BOSS_INTRO_WARNING,
  bossIntroDurationMs,
  bossIntroEvents,
  bossIntroFrame,
  bossIntroSchedule,
  findIntroBoss,
  glitchMidpointMs,
  type BossIntroEvent,
} from './bossIntroTimeline.ts'

function playThrough(stepMs: number): BossIntroEvent[] {
  const events = bossIntroEvents(-Infinity, 0)
  for (let at = 0; at < bossIntroDurationMs() + stepMs; at += stepMs) {
    events.push(...bossIntroEvents(at, at + stepMs))
  }
  return events
}

describe('boss intro timeline', () => {
  it('types the warning and the title out in full, never going backwards', () => {
    let previous = bossIntroFrame(0)
    for (let at = 0; at <= bossIntroDurationMs(); at += 16) {
      const frame = bossIntroFrame(at)
      expect(frame.warningChars).toBeGreaterThanOrEqual(previous.warningChars)
      expect(frame.titleChars).toBeGreaterThanOrEqual(previous.titleChars)
      previous = frame
    }
    expect(previous.warningChars).toBe(BOSS_INTRO_WARNING.length)
    expect(previous.titleChars).toBe(BOSS_INTRO_TITLE.length)
  })

  it('starts with nothing typed and the Boss hidden', () => {
    expect(bossIntroFrame(0)).toMatchObject({ warningChars: 0, titleChars: 0, bossReveal: 'hidden', done: false })
  })

  it('keeps the Boss hidden through the first glitch, red from the middle of the second, as usual from the middle of the third', () => {
    const [first, second, third] = BOSS_INTRO_GLITCHES.map(glitchMidpointMs)
    expect(bossIntroFrame(first).bossReveal).toBe('hidden')
    expect(bossIntroFrame(second - 1).bossReveal).toBe('hidden')
    expect(bossIntroFrame(second).bossReveal).toBe('red')
    expect(bossIntroFrame(third - 1).bossReveal).toBe('red')
    expect(bossIntroFrame(third).bossReveal).toBe('normal')
  })

  it('takes the letterbox away in the middle of the big glitch, before the intro is done', () => {
    const middle = glitchMidpointMs(BOSS_INTRO_GLITCHES[2])
    expect(bossIntroFrame(BOSS_INTRO_GLITCHES[2].atMs).letterbox).toBe(true)
    expect(bossIntroFrame(middle - 1).letterbox).toBe(true)
    expect(bossIntroFrame(middle).letterbox).toBe(false)
    expect(middle).toBeLessThan(bossIntroDurationMs())
  })

  it('has two small glitches and then a bigger one, all after the title is typed', () => {
    const strengths = BOSS_INTRO_GLITCHES.map((glitch) => glitch.strength)
    expect(strengths).toHaveLength(3)
    expect(strengths[2]).toBeGreaterThan(strengths[0])
    expect(strengths[2]).toBeGreaterThan(strengths[1])
    const titleTyped = bossIntroSchedule().filter((event) => event.shake).at(-1)!.atMs
    expect(BOSS_INTRO_GLITCHES[0].atMs).toBeGreaterThan(titleTyped)
  })

  it('is done only once the last glitch has had time to die down', () => {
    expect(bossIntroDurationMs()).toBeGreaterThan(BOSS_INTRO_GLITCHES[2].atMs)
    expect(bossIntroFrame(bossIntroDurationMs() - 1).done).toBe(false)
    expect(bossIntroFrame(bossIntroDurationMs()).done).toBe(true)
  })

  it('fires every event exactly once whatever the frame steps', () => {
    const all = bossIntroSchedule()
    for (const step of [1, 16, 33, 250, 5000]) {
      expect(playThrough(step)).toEqual(all)
    }
  })

  it('shakes the camera once per title letter and opens with the alarm', () => {
    const all = bossIntroSchedule()
    expect(all.filter((event) => event.shake)).toHaveLength(BOSS_INTRO_TITLE.length)
    expect(all[0]).toMatchObject({ sound: 'bossAlarm' })
    expect(all.filter((event) => event.sound === 'bossGlitchSmall')).toHaveLength(2)
    expect(all.filter((event) => event.sound === 'bossGlitchBig')).toHaveLength(1)
  })
})

describe('findIntroBoss', () => {
  function arenaState(overrides: Partial<WorldState> = {}): WorldState {
    return { ...createGameWorldState(ROOM_OBJECTS, ARENA_IDS.room), ...overrides }
  }

  function roomBeforeArena(state: WorldState): string {
    const room = state.rooms.find((candidate) => candidate.exits.some((exit) => exit.targetRoomId === ARENA_IDS.room))
    return room!.id
  }

  it('finds the warden when the player walks into the arena through a doorway', () => {
    const state = arenaState()
    expect(findIntroBoss(state, roomBeforeArena(state))?.id).toBe(ARENA_IDS.boss)
  })

  it('finds nothing on a load or Room Reset, which has no room the player came from', () => {
    expect(findIntroBoss(arenaState(), undefined)).toBeUndefined()
  })

  it('finds nothing once the warden is defeated', () => {
    const state = arenaState()
    const boss = state.worldObjects.find((object) => object.id === ARENA_IDS.boss)!
    getMutableWorldObjectState(boss).alive = false
    expect(findIntroBoss(state, roomBeforeArena(state))).toBeUndefined()
  })

  it('finds nothing unless the game is being played', () => {
    const state = arenaState({ outcome: 'game-over' })
    expect(findIntroBoss(state, roomBeforeArena(state))).toBeUndefined()
  })

  it('finds nothing in a room without a Boss', () => {
    const state = createGameWorldState(ROOM_OBJECTS)
    const from = state.rooms.find((room) => room.exits.some((exit) => exit.targetRoomId === state.currentRoomId))
    expect(findIntroBoss(state, from?.id ?? 'nowhere')).toBeUndefined()
  })
})
