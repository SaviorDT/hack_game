import { describe, expect, it } from 'vitest'
import { createGameWorldState } from '../content/tutorialRooms.ts'
import { isOneHitGuard, isPassiveGuard, looksLikeDummy } from './enemyLook.ts'

function setup() {
  const state = createGameWorldState()
  const byId = (id: string) => state.worldObjects.find((o) => o.id === id)!
  return { state, byId }
}

describe('enemyLook', () => {
  it('draws the tutorial1 Target Dummy as a dummy', () => {
    const { byId } = setup()
    expect(isPassiveGuard(byId('dummy'))).toBe(false)
    expect(looksLikeDummy(byId('dummy'))).toBe(true)
    expect(looksLikeDummy(byId('sentry'))).toBe(false)
  })

  it('tints tutorial2\'s guard as a One-Hit Guard', () => {
    const { state, byId } = setup()
    expect(isOneHitGuard(byId('sentry'), state)).toBe(true)
  })

  it('leaves the dummy and ordinary guards untinted', () => {
    const { state, byId } = setup()
    expect(isOneHitGuard(byId('dummy'), state)).toBe(false)
    expect(isOneHitGuard(byId('gateguard'), state)).toBe(false)
  })
})
