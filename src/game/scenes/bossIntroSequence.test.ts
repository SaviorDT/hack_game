import type Phaser from 'phaser'
import { describe, expect, it, vi } from 'vitest'
import { ARENA_IDS } from '../content/arena.ts'
import { ROOM_OBJECTS } from '../content/room.ts'
import { createGameWorldState } from '../content/tutorialRooms.ts'
import type { WorldState } from '../domain/WorldState.ts'
import { BOSS_INTRO_DELAY_MS, bossIntroDurationMs } from '../presentation/bossIntroTimeline.ts'
import { BossIntroSequence } from './bossIntroSequence.ts'

function chainable(): Record<string, unknown> {
  const object: Record<string, unknown> = { width: 100 }
  for (const method of ['fillStyle', 'fillRect', 'setOrigin', 'setX', 'setText', 'setLetterSpacing', 'setScrollFactor', 'setDepth', 'destroy']) {
    object[method] = vi.fn(() => object)
  }
  return object
}

function setup() {
  const scene = { add: { graphics: vi.fn(chainable), text: vi.fn(chainable) }, scale: { width: 1920 } } as unknown as Phaser.Scene
  const sprite = { setVisible: vi.fn(), setTint: vi.fn(), setTintMode: vi.fn(), clearTint: vi.fn() }
  const setDormant = vi.fn()
  const onIntroStart = vi.fn()
  const sequence = new BossIntroSequence({
    scene,
    setDormant,
    bossDisplay: () => ({ sprite: sprite as unknown as Phaser.GameObjects.Image }),
    mainCamera: () => ({ shake: vi.fn() }) as unknown as Phaser.Cameras.Scene2D.Camera,
    glitch: vi.fn(),
    onIntroStart,
  })
  const state: WorldState = createGameWorldState(ROOM_OBJECTS, ARENA_IDS.room)
  const from = state.rooms.find((room) => room.exits.some((exit) => exit.targetRoomId === ARENA_IDS.room))!.id
  return { sequence, setDormant, onIntroStart, sprite, state, from }
}

describe('BossIntroSequence', () => {
  it('makes the Boss dormant and hides it as the scroll into its room starts', () => {
    const { sequence, setDormant, sprite, state, from } = setup()
    sequence.onRoomScrollStarted(state, from)
    expect(setDormant).toHaveBeenCalledWith(ARENA_IDS.boss, true)
    expect(sprite.setVisible).toHaveBeenCalledWith(false)
  })

  it('lets the game run for the delay after the scroll, then plays the intro with the game still', () => {
    expect(BOSS_INTRO_DELAY_MS).toBeGreaterThan(0)
    const { sequence, onIntroStart, state, from } = setup()
    sequence.onRoomScrollStarted(state, from)
    expect(sequence.update(16)).toBe(false)
    sequence.onRoomScrollEnded()
    expect(sequence.update(BOSS_INTRO_DELAY_MS - 1)).toBe(false)
    expect(sequence.isPlaying()).toBe(false)
    // The starting frame still runs, so the scene can follow the Command Input being closed.
    expect(sequence.update(1)).toBe(false)
    expect(sequence.isPlaying()).toBe(true)
    expect(onIntroStart).toHaveBeenCalledTimes(1)
    expect(sequence.update(16)).toBe(true)
  })

  it('wakes the Boss when the intro ends', () => {
    const { sequence, setDormant, state, from } = setup()
    sequence.onRoomScrollStarted(state, from)
    sequence.onRoomScrollEnded()
    sequence.update(BOSS_INTRO_DELAY_MS)
    expect(sequence.update(bossIntroDurationMs() - 1)).toBe(true)
    expect(sequence.update(1)).toBe(false)
    expect(setDormant).toHaveBeenLastCalledWith(ARENA_IDS.boss, false)
    expect(sequence.update(10_000)).toBe(false)
  })

  it('does nothing for a room entered without walking in (a load or Room Reset)', () => {
    const { sequence, setDormant, state } = setup()
    sequence.onRoomScrollStarted(state, 'nowhere')
    sequence.onRoomScrollEnded()
    expect(sequence.update(BOSS_INTRO_DELAY_MS * 2)).toBe(false)
    expect(setDormant).not.toHaveBeenCalled()
  })

  it('cancel() during the delay wakes the Boss and drops the intro', () => {
    const { sequence, setDormant, state, from } = setup()
    sequence.onRoomScrollStarted(state, from)
    sequence.onRoomScrollEnded()
    sequence.cancel()
    expect(setDormant).toHaveBeenLastCalledWith(ARENA_IDS.boss, false)
    expect(sequence.update(BOSS_INTRO_DELAY_MS * 2)).toBe(false)
    expect(sequence.isPlaying()).toBe(false)
  })
})
