import type { InputMode } from '../application/InputModeController.ts'
import type { CharacterCombatState } from '../domain/CharacterState.ts'
import { isPlatePressed } from '../domain/PressurePlate.ts'
import { isExitOpen } from '../domain/RoomTravel.ts'
import type { WorldObject } from '../domain/WorldObject.ts'
import type { WorldState } from '../domain/WorldState.ts'
import { gameSoundEngine, type SoundPlayer } from './SoundEngine.ts'

interface ObjectAudioSnapshot {
  readonly attack: number
  readonly damage: number
  readonly alive: boolean
  readonly thrown: boolean
  readonly weaponId: string | null
  readonly preAttacking: boolean
  readonly platePressed: boolean
  readonly dashCrash: number
}

function readObjectSnapshot(state: WorldState, object: WorldObject): ObjectAudioSnapshot {
  const objState = (object.state ?? {}) as Partial<CharacterCombatState> & {
    thrown?: unknown
    weaponId?: string | null
    preAttacking?: unknown
    dashCrashSequence?: unknown
  }
  return {
    attack: typeof objState.attackSequence === 'number' ? objState.attackSequence : 0,
    damage: typeof objState.damageSequence === 'number' ? objState.damageSequence : 0,
    alive: objState.alive !== false,
    thrown: Boolean(objState.thrown),
    weaponId: typeof objState.weaponId === 'string' && objState.weaponId.length > 0 ? objState.weaponId : null,
    preAttacking: objState.preAttacking === true,
    platePressed: object.metadata.kind === 'plate' ? isPlatePressed(state, object) : false,
    dashCrash: typeof objState.dashCrashSequence === 'number' ? objState.dashCrashSequence : 0,
  }
}

function isDefeatableEnemy(object: WorldObject): boolean {
  return (
    object.metadata.role === 'enemy' ||
    object.metadata.role === 'guard' ||
    object.metadata.kind === 'dummy'
  )
}

export class GameAudioView {
  private readonly sound: SoundPlayer
  private readonly seen = new Map<string, ObjectAudioSnapshot>()
  private readonly exitOpenByKey = new Map<string, boolean>()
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
      this.seen.set(object.id, readObjectSnapshot(state, object))
    }
    this.seedRoomExits(state)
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

    const roomChanged = this.lastRoomId !== null && state.currentRoomId !== this.lastRoomId
    if (roomChanged) {
      this.sound.play('roomEnter')
      this.seedRoomExits(state)
    } else {
      this.observeRoomExits(state)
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
    this.exitOpenByKey.clear()
    this.initialized = false
    this.lastInputMode = null
    this.lastRoomId = null
    this.lastOutcome = null
  }

  private seedRoomExits(state: WorldState): void {
    this.exitOpenByKey.clear()
    const room = state.rooms.find((r) => r.id === state.currentRoomId)
    if (!room) return
    for (const exit of room.exits) {
      this.exitOpenByKey.set(`${room.id}:${exit.label}`, isExitOpen(state, room, exit))
    }
  }

  private observeRoomExits(state: WorldState): void {
    const room = state.rooms.find((r) => r.id === state.currentRoomId)
    if (!room) return
    let unlocked = false
    for (const exit of room.exits) {
      const key = `${room.id}:${exit.label}`
      const open = isExitOpen(state, room, exit)
      const previous = this.exitOpenByKey.get(key)
      this.exitOpenByKey.set(key, open)
      if (previous === false && open && !unlocked) {
        this.sound.play('exitUnlock')
        unlocked = true
      }
    }
  }

  private observeObjects(state: WorldState): void {
    const activeIds = new Set<string>()
    let playedAttack = false
    let playedThrow = false
    let playedArrowShoot = false
    let playedArrowHit = false
    let playedPreAttack = false
    let playedWeaponBreak = false

    for (const object of state.worldObjects) {
      activeIds.add(object.id)
      const current = readObjectSnapshot(state, object)
      const previous = this.seen.get(object.id)
      this.seen.set(object.id, current)

      if (!previous || object.roomId !== state.currentRoomId) continue

      const kind = object.metadata.kind
      if (kind === 'arrow') {
        if (!previous.alive && current.alive && !playedArrowShoot) {
          this.sound.play('arrowShoot')
          playedArrowShoot = true
        } else if (previous.alive && !current.alive && !playedArrowHit) {
          this.sound.play('arrowHit')
          playedArrowHit = true
        }
        continue
      }

      if (kind === 'plate') {
        if (!previous.platePressed && current.platePressed) {
          this.sound.play('platePress')
        } else if (previous.platePressed && !current.platePressed) {
          this.sound.play('plateRelease')
        }
        continue
      }

      const isPlayer = object.id === 'player' || object.metadata.role === 'player'

      if (current.alive && !previous.preAttacking && current.preAttacking && !playedPreAttack) {
        this.sound.play('enemyPreAttack')
        playedPreAttack = true
      }

      if (current.attack > previous.attack && !playedAttack) {
        this.sound.play('attack')
        playedAttack = true
      }

      if (current.dashCrash > previous.dashCrash) {
        this.sound.play('bossDashCrash')
      }

      if (previous.alive && !current.alive) {
        if (isPlayer) {
          this.sound.play('playerDefeat')
        } else if (isDefeatableEnemy(object)) {
          this.sound.play('enemyDefeat')
        } else if (object.metadata.role === 'weapon' && !playedWeaponBreak) {
          this.sound.play('weaponBreak')
          playedWeaponBreak = true
        }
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
