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

  it('plays bossDashCrash once per dash crash, and not for crashes from before a reset', () => {
    const played: SoundId[] = []
    const view = new GameAudioView({ play: (id) => played.push(id) })
    const state = createWorldState()
    const bossState = state.worldObjects[1].state as Record<string, unknown>

    bossState.dashCrashSequence = 1
    view.reset(state, 'movement')
    view.update(state, 'movement')
    expect(played).toEqual([])

    bossState.dashCrashSequence = 2
    view.update(state, 'movement')
    view.update(state, 'movement')
    expect(played).toEqual(['bossDashCrash'])
  })

  it('exposes explicit commandResult and reset helpers', () => {
    const played: SoundId[] = []
    const view = new GameAudioView({ play: (id) => played.push(id) })

    view.playCommandResult(true)
    view.playCommandResult(false)
    view.playReset()

    expect(played).toEqual(['commandSubmit', 'commandError', 'roomReset'])
  })

  it('plays arrowShoot, arrowHit, enemyPreAttack, platePress/Release, and exitUnlock', () => {
    const played: SoundId[] = []
    const view = new GameAudioView({ play: (id) => played.push(id) })
    const arrow: WorldObject = {
      id: 'arch_arrow1',
      roomId: 'room1',
      metadata: { name: 'arrow', role: 'object', kind: 'arrow', discovered: false },
      state: { x: 300, y: 100, alive: false },
      behaviorRules: [],
      rename: () => {},
    }
    const plate: WorldObject = {
      id: 'plate1',
      roomId: 'room1',
      metadata: { name: 'plate1', role: 'object', kind: 'plate', discovered: true },
      state: { x: 500, y: 500, width: 80, height: 80, alive: true },
      behaviorRules: [],
      rename: () => {},
    }
    const base = createWorldState({
      rooms: [
        {
          id: 'room1',
          objectIds: ['player', 'guard_a', 'dagger', 'arch_arrow1', 'plate1'],
          state: {},
          bounds: { left: 0, top: 0, right: 1000, bottom: 800 },
          exits: [
            {
              label: 'next',
              targetRoomId: 'room2',
              x: 960,
              y: 400,
              requires: { kind: 'defeat', objectIds: ['guard_a'] },
            },
          ],
        },
      ],
    })
    base.worldObjects.push(arrow, plate)
    ;(base.worldObjects[0].metadata as Record<string, unknown>).colliderTags = [{ class: 'character' }]
    ;(base.worldObjects[0].state as Record<string, unknown>).width = 80
    ;(base.worldObjects[0].state as Record<string, unknown>).height = 80

    view.reset(base, 'movement')

    const playerState = base.worldObjects[0].state as Record<string, unknown>
    const guardState = base.worldObjects[1].state as Record<string, unknown>
    const arrowState = arrow.state as Record<string, unknown>

    // Enemy pre-attack warning & arrow fired
    guardState.preAttacking = true
    arrowState.alive = true
    view.update(base, 'movement')

    // Arrow stops (hits wall/target) -> arrowHit, not enemyDefeat
    arrowState.alive = false
    view.update(base, 'movement')

    // Player steps on plate, then leaves plate
    playerState.x = 500
    playerState.y = 500
    view.update(base, 'movement')
    playerState.x = 100
    playerState.y = 100
    view.update(base, 'movement')

    // Defeating the last guard unlocks the exit
    guardState.alive = false
    view.update(base, 'movement')

    // Destroying a weapon plays weaponBreak (not enemyDefeat)
    const daggerState = base.worldObjects[2].state as Record<string, unknown>
    daggerState.alive = false
    view.update(base, 'movement')

    expect(played).toEqual([
      'enemyPreAttack',
      'arrowShoot',
      'arrowHit',
      'platePress',
      'plateRelease',
      'exitUnlock',
      'enemyDefeat',
      'weaponBreak',
    ])
  })
})
