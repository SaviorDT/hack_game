import { describe, expect, it } from 'vitest'
import { clearDeathHelp, DeathHelpTracker, DEATHS_BEFORE_HELP } from './DeathHelpTracker.ts'
import type { WorldState } from '../domain/WorldState.ts'

const world = (outcome: WorldState['outcome'], currentRoomId = 'gap') =>
  ({ outcome, currentRoomId }) as WorldState

function die(tracker: DeathHelpTracker, times: number, roomId = 'gap'): void {
  for (let i = 0; i < times; i++) {
    tracker.observe(world('game-over', roomId))
    tracker.observe(world('game-over', roomId))
    tracker.observe(world('playing', roomId))
  }
}

function memoryStorage(): Storage {
  const items = new Map<string, string>()
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
  } as Storage
}

describe('DeathHelpTracker', () => {
  it('offers help only from the last required death in a Room', () => {
    const tracker = new DeathHelpTracker()
    die(tracker, DEATHS_BEFORE_HELP - 1)
    expect(tracker.isHelpVisible(world('playing'))).toBe(false)
    die(tracker, 1)
    expect(tracker.isHelpVisible(world('playing'))).toBe(true)
    expect(tracker.isHelpVisible(world('game-over'))).toBe(false)
    expect(tracker.isHelpVisible(world('playing', 'volley'))).toBe(false)
  })

  it('counts each Room separately', () => {
    const tracker = new DeathHelpTracker()
    die(tracker, DEATHS_BEFORE_HELP - 1, 'gap')
    die(tracker, 1, 'volley')
    expect(tracker.isHelpVisible(world('playing', 'volley'))).toBe(false)
  })

  it('does not offer again after being dismissed', () => {
    const tracker = new DeathHelpTracker()
    die(tracker, DEATHS_BEFORE_HELP)
    tracker.dismiss('gap')
    die(tracker, DEATHS_BEFORE_HELP)
    expect(tracker.isHelpVisible(world('playing'))).toBe(false)
  })

  it('keeps its counts in storage until cleared', () => {
    const storage = memoryStorage()
    die(new DeathHelpTracker(storage), DEATHS_BEFORE_HELP - 1)
    const reloaded = new DeathHelpTracker(storage)
    die(reloaded, 1)
    expect(new DeathHelpTracker(storage).isHelpVisible(world('playing'))).toBe(true)

    clearDeathHelp(storage)
    expect(new DeathHelpTracker(storage).isHelpVisible(world('playing'))).toBe(false)
  })
})
