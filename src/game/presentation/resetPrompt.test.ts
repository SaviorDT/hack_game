import { describe, expect, it } from 'vitest'
import type { GameSession } from '../application/GameSession.ts'
import { createRoomSession } from '../content/createRoomSession.ts'
import { ROOM_OBJECTS } from '../content/room.ts'
import { createGameWorldState } from '../content/tutorialRooms.ts'
import { SIMULATION_TICK_MS } from '../simulation/TickSimulationEngine.ts'
import { needsResetPrompt } from './resetPrompt.ts'

const storage = { getItem: () => null, setItem: () => undefined } as unknown as Storage

function play(roomId: string, command: string): GameSession {
  const session = createRoomSession({
    movementBindings: { up: ['w'], down: ['s'], left: ['a'], right: ['d'] },
    storage,
    worldState: createGameWorldState(ROOM_OBJECTS, roomId),
  })
  expect(needsResetPrompt(session.getWorldState())).toBe(false)
  expect(session.submitCommand(command).status).toBe('success')
  for (let t = 0; t < 3000; t += SIMULATION_TICK_MS) session.update(SIMULATION_TICK_MS)
  return session
}

describe('needsResetPrompt', () => {
  it.each(['lame_pierce', 'pierce'])('asks for a reset in %s once the dagger breaks with the Exit locked', (roomId) => {
    const state = play(roomId, 'acc dagger dummy3').getWorldState()
    expect(needsResetPrompt(state)).toBe(true)
    expect(needsResetPrompt({ ...state, outcome: 'game-over' })).toBe(false)
  })

  it('stays quiet while the player has the dagger', () => {
    expect(needsResetPrompt(play('pierce', 'acc dagger hacker').getWorldState())).toBe(false)
  })

  it.each(['lame_pierce', 'pierce'])('stays quiet in %s when the throw that broke the dagger also opened the Exit', (roomId) => {
    expect(needsResetPrompt(play(roomId, 'acc dagger dummy1').getWorldState())).toBe(false)
  })

  it('stays quiet in other rooms', () => {
    expect(needsResetPrompt(play('tutorial2', 'acc dagger guard').getWorldState())).toBe(false)
  })
})
