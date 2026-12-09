import type { InputMode } from '../application/InputModeController.ts'
import type { CharacterCombatState } from '../domain/CharacterState.ts'
import type { WorldObject } from '../domain/WorldObject.ts'
import type { WorldState } from '../domain/WorldState.ts'
import { gameSoundEngine, type SoundPlayer } from './SoundEngine.ts'

interface ObjectAudioSnapshot {
  readonly attack: number
  readonly damage: number
  readonly alive: boolean
  readonly thrown: boolean
  readonly weaponId: string | null
}

function readObjectSnapshot(object: WorldObject): ObjectAudioSnapshot {
  const state = (object.state ?? {}) as Partial<CharacterCombatState> & {
    thrown?: unknown
    weaponId?: string | null
  }
  return {
    attack: typeof state.attackSequence === 'number' ? state.attackSequence : 0,
    damage: typeof state.damageSequence === 'number' ? state.damageSequence : 0,
    alive: state.alive !== false,
    thrown: Boolean(state.thrown),
    weaponId: typeof state.weaponId === 'string' && state.weaponId.length > 0 ? state.weaponId : null,
  }
}

export class GameAudioView {
  private readonly sound: SoundPlayer
  private readonly seen = new Map<string, ObjectAudioSnapshot>()
  private initialized = false
  private lastInputMode: InputMode | null = null
  private lastRoomId: string | null = null
  private lastOutcome: WorldState['outcome'] | null = null

  constructor(sound: SoundPlayer = gameSoundEngine) {
    this.sound = sound
  }

  reset(state: WorldState, inputMode: InputMode): void {
    this.seen.clear()
    for (const object of state.worldObjects) {
      this.seen.set(object.id, readObjectSnapshot(object))
    }
    this.lastInputMode = inputMode
    this.lastRoomId = state.currentRoomId
    this.lastOutcome = state.outcome
    this.initialized = true
  }

  update(state: WorldState, inputMode: InputMode): void {
    if (!this.initialized) {
      this.reset(state, inputMode)
      return
    }

    if (this.lastInputMode !== null && inputMode !== this.lastInputMode) {
      this.sound.play(inputMode === 'command' ? 'commandEnter' : 'commandExit')
    }
    this.lastInputMode = inputMode

    if (this.lastRoomId !== null && state.currentRoomId !== this.lastRoomId) {
      this.sound.play('roomEnter')
    }
    this.lastRoomId = state.currentRoomId

    if (this.lastOutcome !== 'congratulations' && state.outcome === 'congratulations') {
      this.sound.play('victory')
    }
    this.lastOutcome = state.outcome

    this.observeObjects(state)
  }

  playCommandResult(ok: boolean): void {
    this.sound.play(ok ? 'commandSubmit' : 'commandError')
  }

  playReset(): void {
    this.sound.play('roomReset')
  }

  clear(): void {
    this.seen.clear()
    this.initialized = false
    this.lastInputMode = null
    this.lastRoomId = null
    this.lastOutcome = null
  }

  private observeObjects(state: WorldState): void {
    const activeIds = new Set<string>()
    let playedAttack = false
    let playedThrow = false

    for (const object of state.worldObjects) {
      activeIds.add(object.id)
      const current = readObjectSnapshot(object)
      const previous = this.seen.get(object.id)
      this.seen.set(object.id, current)

      if (!previous || object.roomId !== state.currentRoomId) continue

      const isPlayer = object.id === 'player' || object.metadata.role === 'player'

      if (current.attack > previous.attack && !playedAttack) {
        this.sound.play('attack')
        playedAttack = true
      }

      if (previous.alive && !current.alive) {
        this.sound.play(isPlayer ? 'playerDefeat' : 'enemyDefeat')
      } else if (current.damage > previous.damage) {
        this.sound.play(isPlayer ? 'hitPlayer' : 'hitEnemy')
      }

      if (isPlayer && current.weaponId && current.weaponId !== previous.weaponId) {
        this.sound.play('pickup')
      }

      if (!previous.thrown && current.thrown && !playedThrow) {
        this.sound.play('throwLaunch')
        playedThrow = true
      }
    }

    for (const id of this.seen.keys()) {
      if (!activeIds.has(id)) {
        this.seen.delete(id)
      }
    }
  }
}
