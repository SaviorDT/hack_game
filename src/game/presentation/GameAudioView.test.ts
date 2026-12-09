import { describe, expect, it } from 'vitest'
import type { WorldObject } from '../domain/WorldObject.ts'
import type { WorldState } from '../domain/WorldState.ts'
import { GameAudioView } from './GameAudioView.ts'
import type { SoundId } from './soundConstants.ts'

function createWorldState(overrides: Partial<WorldState> = {}): WorldState {
  const player: WorldObject = {
    id: 'player',
    roomId: 'room1',
    metadata: { name: 'hacker', role: 'player', discovered: true },
    state: { x: 100, y: 100, alive: true, attackSequence: 0, damageSequence: 0, weaponId: null },
    behaviorRules: [],
    rename: () => {},
  }
  const guard: WorldObject = {
    id: 'guard_a',
    roomId: 'room1',
    metadata: { name: 'guard_a', role: 'enemy', discovered: true },
    state: { x: 300, y: 100, alive: true, attackSequence: 0, damageSequence: 0 },
    behaviorRules: [],
    rename: () => {},
  }
  const dagger: WorldObject = {
    id: 'dagger',
    roomId: 'room1',
    metadata: { name: 'dagger', role: 'weapon', discovered: true },
    state: { x: 180, y: 100, alive: true, thrown: null },
    behaviorRules: [],
    rename: () => {},
  }
  return {
    currentRoomId: 'room1',
    rooms: [],
    worldObjects: [player, guard, dagger],
    processInstances: [],
    simulationTick: 0,
    outcome: 'playing',
    commandHistory: [],
    ...overrides,
  }
}

describe('GameAudioView', () => {
  it('seeds baseline state on reset without emitting sounds', () => {
    const played: SoundId[] = []
    const view = new GameAudioView({ play: (id) => played.push(id) })
    const state = createWorldState()

    view.reset(state, 'movement')
    view.update(state, 'movement')

    expect(played).toEqual([])
  })

  it('plays commandEnter and commandExit on input mode transitions', () => {
    const played: SoundId[] = []
    const view = new GameAudioView({ play: (id) => played.push(id) })
    const state = createWorldState()

    view.reset(state, 'movement')
    view.update(state, 'command')
    view.update(state, 'movement')

    expect(played).toEqual(['commandEnter', 'commandExit'])
  })

  it('plays attack, hitEnemy, hitPlayer, enemyDefeat, and playerDefeat on combat transitions', () => {
    const played: SoundId[] = []
    const view = new GameAudioView({ play: (id) => played.push(id) })
    const state = createWorldState()

    view.reset(state, 'movement')

    const playerState = state.worldObjects[0].state as Record<string, unknown>
    const guardState = state.worldObjects[1].state as Record<string, unknown>

    playerState.attackSequence = 1
    guardState.damageSequence = 1
    view.update(state, 'movement')

    playerState.damageSequence = 1
    guardState.alive = false
    view.update(state, 'movement')

    playerState.alive = false
    view.update(state, 'movement')

    expect(played).toEqual(['attack', 'hitEnemy', 'hitPlayer', 'enemyDefeat', 'playerDefeat'])
  })

  it('plays pickup, throwLaunch, roomEnter, and victory on world transitions', () => {
    const played: SoundId[] = []
    const view = new GameAudioView({ play: (id) => played.push(id) })
    const state = createWorldState()

    view.reset(state, 'movement')

    const playerState = state.worldObjects[0].state as Record<string, unknown>
    const daggerState = state.worldObjects[2].state as Record<string, unknown>

    playerState.weaponId = 'dagger'
    daggerState.thrown = { targetX: 300, targetY: 100 }
    view.update(state, 'movement')

    state.currentRoomId = 'room2'
    state.outcome = 'congratulations'
    view.update(state, 'movement')

    expect(played).toEqual(['pickup', 'throwLaunch', 'roomEnter', 'victory'])
  })

  it('exposes explicit commandResult and reset helpers', () => {
    const played: SoundId[] = []
    const view = new GameAudioView({ play: (id) => played.push(id) })

    view.playCommandResult(true)
    view.playCommandResult(false)
    view.playReset()

    expect(played).toEqual(['commandSubmit', 'commandError', 'roomReset'])
  })
})
