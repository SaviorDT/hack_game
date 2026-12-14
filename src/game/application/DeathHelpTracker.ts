import type { WorldState } from '../domain/WorldState.ts'

export const DEATHS_BEFORE_HELP = 3
export const DEATH_HELP_STORAGE_KEY = 'hack-game.death-help'

interface StoredDeathHelp {
  readonly deaths: [string, number][]
  readonly pendingRooms: string[]
}

function browserStorage(): Storage | undefined {
  return typeof window !== 'undefined' ? window.localStorage : undefined
}

/** Forgets the stored counts: a New Game. */
export function clearDeathHelp(storage?: Storage): void {
  try {
    ;(storage ?? browserStorage())?.removeItem(DEATH_HELP_STORAGE_KEY)
  } catch { }
}

/**
 * Counts Player Character deaths per Room over one playthrough (kept in storage beside the Save Slot) and says when to
 * offer help. The offer starts at a
 * Room's third death, stays until dismissed, and is made only once per Room.
 */
export class DeathHelpTracker {
  private readonly deaths = new Map<string, number>()
  private readonly pendingRooms = new Set<string>()
  private wasGameOver = false
  private readonly storage: Storage | undefined

  constructor(storage: Storage | undefined = browserStorage()) {
    this.storage = storage
    this.load()
  }

  /** Call every frame; a death is counted once, as the outcome turns to `game-over`. */
  observe(state: WorldState): void {
    const gameOver = state.outcome === 'game-over'
    const roomId = state.currentRoomId
    if (gameOver && !this.wasGameOver && roomId) {
      const count = (this.deaths.get(roomId) ?? 0) + 1
      this.deaths.set(roomId, count)
      if (count === DEATHS_BEFORE_HELP) this.pendingRooms.add(roomId)
      this.save()
    }
    this.wasGameOver = gameOver
  }

  isHelpVisible(state: WorldState): boolean {
    return state.outcome === 'playing' && this.pendingRooms.has(state.currentRoomId ?? '')
  }

  dismiss(roomId: string | null): void {
    if (this.pendingRooms.delete(roomId ?? '')) this.save()
  }

  private load(): void {
    try {
      const raw = this.storage?.getItem(DEATH_HELP_STORAGE_KEY)
      if (!raw) return
      const stored = JSON.parse(raw) as StoredDeathHelp
      for (const [roomId, count] of stored.deaths) this.deaths.set(roomId, count)
      for (const roomId of stored.pendingRooms) this.pendingRooms.add(roomId)
    } catch { }
  }

  private save(): void {
    const stored: StoredDeathHelp = { deaths: [...this.deaths], pendingRooms: [...this.pendingRooms] }
    try {
      this.storage?.setItem(DEATH_HELP_STORAGE_KEY, JSON.stringify(stored))
    } catch { }
  }
}
