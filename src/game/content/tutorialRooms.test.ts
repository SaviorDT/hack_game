import { ROOM_LAYOUT } from './roomConstants.ts'
import { describe, expect, it } from 'vitest'
import { createRoomSession } from './createRoomSession.ts'
import {
  createGameWorldState,
  getTutorialFeatureUnlocks,
  TUTORIAL_ROOM_IDS,
} from './tutorialRooms.ts'
import { HOME_AREA_IDS } from './homeArea.ts'
import { GAP_DAGGER, GAP_LAYOUT, GAP_ROOM_IDS } from './gapRooms.ts'
import { ROOM_OBJECTS } from './room.ts'
import { ROOM_IDS } from './roomConstants.ts'
import { SIMULATION_TICK_MS } from '../simulation/TickSimulationEngine.ts'
import type { GameSession } from '../application/GameSession.ts'

const bindings = { up: ['arrowup'], down: ['arrowdown'], left: ['arrowleft'], right: ['arrowright'] }
const memoryStorage = { getItem: () => null, setItem: () => undefined } as unknown as Storage

describe('tutorial rooms', () => {
  it('unlocks command input in tutorial2 and keeps recorded commands hidden by default unless enabled', () => {
    expect(getTutorialFeatureUnlocks(null)).toEqual({ commandInput: false, recordedCommands: false })
    expect(getTutorialFeatureUnlocks(TUTORIAL_ROOM_IDS.move))
      .toEqual({ commandInput: false, recordedCommands: false })
    expect(getTutorialFeatureUnlocks(TUTORIAL_ROOM_IDS.throw))
      .toEqual({ commandInput: true, recordedCommands: false })
    expect(getTutorialFeatureUnlocks(TUTORIAL_ROOM_IDS.slowTime))
      .toEqual({ commandInput: true, recordedCommands: false })
    expect(getTutorialFeatureUnlocks(HOME_AREA_IDS.storage))
      .toEqual({ commandInput: true, recordedCommands: false })

    expect(getTutorialFeatureUnlocks(TUTORIAL_ROOM_IDS.throw, null, { allowRecordedCommands: true }))
      .toEqual({ commandInput: true, recordedCommands: false })
    expect(getTutorialFeatureUnlocks(TUTORIAL_ROOM_IDS.slowTime, null, { allowRecordedCommands: true }))
      .toEqual({ commandInput: true, recordedCommands: true })
    expect(getTutorialFeatureUnlocks(TUTORIAL_ROOM_IDS.move, TUTORIAL_ROOM_IDS.slowTime, { allowRecordedCommands: true }))
      .toEqual({ commandInput: true, recordedCommands: true })
    expect(getTutorialFeatureUnlocks(HOME_AREA_IDS.storage, null, { allowRecordedCommands: true }))
      .toEqual({ commandInput: true, recordedCommands: true })
  })

  it('starts the game in tutorial1 with the player there and nowhere else', () => {
    const state = createGameWorldState()
    expect(state.currentRoomId).toBe(TUTORIAL_ROOM_IDS.move)
    expect(state.rooms.find((room) => room.id === TUTORIAL_ROOM_IDS.slowTime)).toBeUndefined()
    expect(createGameWorldState(ROOM_OBJECTS, TUTORIAL_ROOM_IDS.slowTime)
      .rooms.find((room) => room.id === TUTORIAL_ROOM_IDS.slowTime)?.hint)
      .toBe('<Hold 8,9,0> record command')
    const holders = state.rooms.filter((candidate) => candidate.objectIds.includes('player')).map((candidate) => candidate.id)
    expect(holders).toEqual([TUTORIAL_ROOM_IDS.move])
    expect(new Set(state.worldObjects.map((worldObject) => worldObject.id)).size).toBe(state.worldObjects.length)
  })

  it('starts the game in specified startingRoomId with the player placed there and nowhere else', () => {
    for (const targetId of [HOME_AREA_IDS.storage, HOME_AREA_IDS.lane, HOME_AREA_IDS.gate, 'pierce', TUTORIAL_ROOM_IDS.throw]) {
      const state = createGameWorldState(ROOM_OBJECTS, targetId)
      expect(state.currentRoomId).toBe(targetId)
      const holders = state.rooms.filter((candidate) => candidate.objectIds.includes('player')).map((candidate) => candidate.id)
      expect(holders).toEqual([targetId])
      const playerObj = state.worldObjects.find((wo) => wo.id === 'player')
      expect(playerObj?.roomId).toBe(targetId)
    }
  })

  it('teaches J to attack, and throws at tutorial2\'s guard with nothing else in the way', () => {
    const state = createGameWorldState()
    expect(state.rooms.find((room) => room.id === TUTORIAL_ROOM_IDS.move)?.hint).toContain('press J')
    const tutorial2 = state.rooms.find((room) => room.id === TUTORIAL_ROOM_IDS.throw)!
    expect(tutorial2.objectIds.filter((id) => id !== 'player').sort()).toEqual(['sentry', 'tutorial2dagger'])
  })

  describe('tutorial2: the guard', () => {
    type Body = { x: number; y: number; health: number; maxHealth: number; alive: boolean }
    const session = () => createRoomSession({
      movementBindings: bindings,
      storage: memoryStorage,
      worldState: createGameWorldState(undefined, TUTORIAL_ROOM_IDS.throw),
    })
    const body = (s: GameSession, id: string) =>
      s.getWorldState().worldObjects.find((o) => o.id === id)!.state as unknown as Body
    const run = (s: GameSession, ms: number) => {
      for (let i = 0; i < Math.round(ms / SIMULATION_TICK_MS); i++) s.update(SIMULATION_TICK_MS)
    }

    it('survives one held dagger stab', () => {
      const s = session()
      const guard = body(s, 'sentry')
      const player = body(s, 'player')
      const dagger = body(s, 'tutorial2dagger')
      Object.assign(player, { x: dagger.x, y: dagger.y })
      run(s, 200)
      Object.assign(player, { x: guard.x - 85, y: guard.y })
      s.attack()
      run(s, 100)
      expect(guard.health).toBeLessThan(guard.maxHealth)
      expect(guard.alive).toBe(true)
    })

    it('dies to one acc-thrown dagger', () => {
      const s = session()
      expect(s.submitCommand('acc dagger guard').status).toBe('success')
      run(s, 2000)
      expect(body(s, 'sentry').alive).toBe(false)
    })

    it('stays put until the player reaches its chase range', () => {
      const s = session()
      const guard = body(s, 'sentry')
      const startX = guard.x
      Object.assign(body(s, 'player'), { x: ROOM_LAYOUT.guardChaseStartX - 100 })
      run(s, 1000)
      expect(guard.x).toBe(startX)
    })

    it('chases the player in range and kills the hacker in exactly two strikes', () => {
      const s = session()
      const guard = body(s, 'sentry')
      const player = body(s, 'player')
      Object.assign(player, { x: ROOM_LAYOUT.guardChaseStartX + 340, y: guard.y })
      let hits = 0
      let last = player.health
      for (let i = 0; i < 1000 && player.alive; i++) {
        run(s, SIMULATION_TICK_MS)
        if (player.health < last) hits++
        last = player.health
      }
      expect(hits).toBe(2)
      expect(player.alive).toBe(false)
    })
  })

  describe('gap and volley: one gap, crossed by throwing yourself', () => {
    const session = (roomId: string) => createRoomSession({
      movementBindings: { up: ['w'], down: ['s'], left: ['a'], right: ['d'] },
      storage: memoryStorage,
      worldState: createGameWorldState(ROOM_OBJECTS, roomId),
    })
    const player = (game: GameSession) => game.getWorldState().worldObjects.find((object) => object.id === 'player')!.state as {
      x: number; y: number; health: number; maxHealth: number; alive: boolean
    }
    const runFor = (game: GameSession, ms: number) => { for (let t = 0; t < ms; t += SIMULATION_TICK_MS) game.update(SIMULATION_TICK_MS) }
    const walkRight = (game: GameSession, roomId: string) => {
      game.keyDown('d')
      for (let t = 0; t < 5000 && player(game).alive && game.getWorldState().currentRoomId === roomId; t += SIMULATION_TICK_MS) {
        game.update(SIMULATION_TICK_MS)
      }
      game.keyUp('d')
    }
    const throwAcross = (roomId: string) => {
      const game = session(roomId)
      runFor(game, 1500)
      player(game).y = 365 // level with the doorways
      expect(game.submitCommand('acc hacker r').status).toBe('success')
      runFor(game, 2500)
      return game
    }
    const enemiesIn = (game: GameSession, roomId: string, kind: string) => game.getWorldState().worldObjects
      .filter((object) => object.roomId === roomId && (object.metadata.kind === kind || object.metadata.role === kind))

    describe('gap: guards in the gap, a dagger by the entry', () => {
      it('has six guards where volley has its archers, and a dagger near the entry', () => {
        const game = session(GAP_ROOM_IDS.guards)
        const guards = enemiesIn(game, GAP_ROOM_IDS.guards, 'enemy')
        const archers = enemiesIn(session(GAP_ROOM_IDS.archers), GAP_ROOM_IDS.archers, 'archer')
        const placeOf = (object: { state: unknown }) => { const s = object.state as { x: number; y: number }; return `${s.x},${s.y}` }
        expect(guards).toHaveLength(6)
        expect(guards.map(placeOf).sort()).toEqual(archers.map(placeOf).sort())
        const dagger = game.getWorldState().worldObjects.find((object) => object.id === GAP_DAGGER.id)!.state as { x: number }
        expect(dagger.x).toBeLessThan(GAP_LAYOUT.left)
      })

      it('keeps the guards still while the player stays on the near side', () => {
        const game = session(GAP_ROOM_IDS.guards)
        runFor(game, 3000)
        expect(player(game).health).toBe(player(game).maxHealth)
      })

      it('punishes walking across: the guards close in', () => {
        const game = session(GAP_ROOM_IDS.guards)
        player(game).y = 365
        walkRight(game, GAP_ROOM_IDS.guards)
        expect(player(game).health).toBeLessThan(player(game).maxHealth)
      })
    })

    describe('volley: a line of archers over the gap', () => {
      it('keeps the near side out of the archers\' aim, and the archers never hit each other', () => {
        const game = session(GAP_ROOM_IDS.archers)
        runFor(game, 5000)
        expect(player(game).health).toBe(player(game).maxHealth)
        const archers = enemiesIn(game, GAP_ROOM_IDS.archers, 'archer')
        expect(archers).toHaveLength(6)
        expect(archers.every((archer) => { const s = archer.state as { health: number; maxHealth: number }; return s.health === s.maxHealth })).toBe(true)
      })

      it('punishes walking across: the archers aim ahead of a walker', () => {
        const game = session(GAP_ROOM_IDS.archers)
        walkRight(game, GAP_ROOM_IDS.archers)
        expect(player(game).health).toBeLessThan(player(game).maxHealth)
      })

      it('lets the player throw themself across unhurt, onto the Exit', () => {
        const game = throwAcross(GAP_ROOM_IDS.archers)
        expect(game.getWorldState().currentRoomId).not.toBe(GAP_ROOM_IDS.archers)
        expect(player(game).health).toBe(player(game).maxHealth)
      })
    })
  })

  it('falls back to tutorial1 when an invalid startingRoomId is specified', () => {
    const state = createGameWorldState(ROOM_OBJECTS, 'non-existent-room-xyz')
    expect(state.currentRoomId).toBe(TUTORIAL_ROOM_IDS.move)
    const holders = state.rooms.filter((candidate) => candidate.objectIds.includes('player')).map((candidate) => candidate.id)
    expect(holders).toEqual([TUTORIAL_ROOM_IDS.move])
  })

  it('keeps room on its own as before for the editors and older tests', () => {
    const session = createRoomSession({ movementBindings: bindings, storage: memoryStorage })
    expect(session.getWorldState().currentRoomId).toBe(ROOM_IDS.main)
    expect(session.getWorldState().rooms.map((candidate) => candidate.id)).toEqual([ROOM_IDS.main, ROOM_IDS.end])
  })
})
