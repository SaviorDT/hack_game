import { describe, expect, it } from 'vitest'
import { RAT_CONFIG } from '../../content/ratConstants.ts'
import { createInitialWorldState } from '../../content/roomWorldState.ts'
import { rat } from '../../content/roomPieces.ts'
import { collidesPhysically } from '../../domain/ColliderTag.ts'
import { getMutableWorldObjectState } from '../../domain/WorldObjectState.ts'
import { SIMULATION_TICK_MS } from '../tickConstants.ts'
import { RatProcess, type RatState } from './RatProcess.ts'

const PLAYER = { id: 'player', role: 'player' as const, displayWidth: 94, displayHeight: 94, maxHealth: 100, colliderWidth: 50, colliderHeight: 71 }

/** A rat at (900, 400) and the player at `playerAt`; `random` steers its headings. */
function setup(playerAt: { x: number; y: number }, random: () => number = () => 0) {
  const state = createInitialWorldState([{ ...PLAYER, ...playerAt }, rat('rat1', 900, 400), rat('rat2', 900, 400)])
  const worldObject = state.worldObjects.find((o) => o.id === 'rat1')!
  const ratState = getMutableWorldObjectState<RatState & { forceX?: number; forceY?: number }>(worldObject)
  const player = getMutableWorldObjectState<{ x: number; y: number; health: number }>(state.worldObjects.find((o) => o.id === 'player')!)
  const process = new RatProcess(random)
  const tick = () => {
    ratState.forceX = 0
    ratState.forceY = 0
    process.tick({
      state,
      worldObject,
      tickDurationMs: SIMULATION_TICK_MS,
      processInstance: { id: 'rat1-wander', ownerObjectId: worldObject.id, definitionId: process.definitionId, runtimeState: {} },
    })
  }
  return { state, rat: ratState, player, tick }
}

const FAR = { x: 300, y: 400 }

describe('rat', () => {
  it('scurries along a random heading, and picks another when it runs out', () => {
    const rolls = [0.25, 0, 0.5, 0]
    const { rat, tick } = setup(FAR, () => rolls.shift() ?? 0)
    tick()
    // A quarter turn: straight down the screen.
    expect(rat.wanderDirX).toBeCloseTo(0)
    expect(rat.wanderDirY).toBeCloseTo(1)
    expect(rat.forceY).toBeGreaterThan(0)
    expect(rat.chasing).toBe(false)
    rat.vy = rat.speed // up to speed, so it does not count as blocked
    for (let t = 0; t < RAT_CONFIG.wanderMinMs; t += SIMULATION_TICK_MS) tick()
    // Half a turn: to the left, and it faces that way.
    expect(rat.wanderDirX).toBeCloseTo(-1)
    expect(rat.facing).toBe('left')
  })

  it('picks a new heading when something keeps it from getting up to speed', () => {
    const rolls = [0.25, 0.99, 0.5, 0.99]
    const { rat, tick } = setup(FAR, () => rolls.shift() ?? 0)
    tick()
    expect(rat.wanderDirY).toBeCloseTo(1)
    for (let t = 0; t <= RAT_CONFIG.stuckGraceMs; t += SIMULATION_TICK_MS) tick()
    expect(rat.wanderDirX).toBeCloseTo(-1)
  })

  it('turns back before it runs into the edge of the room', () => {
    const { state, rat, tick } = setup(FAR, () => 0)
    const bounds = state.rooms[0].bounds!
    rat.x = bounds.right - rat.width / 2 - RAT_CONFIG.edgeMarginPx / 2
    tick()
    // Heading 0 points right, at the wall: it is mirrored.
    expect(rat.wanderDirX).toBeCloseTo(-1)
    expect(rat.forceX).toBeLessThan(0)
  })

  it('leaves a player outside its circle alone, and faces and chases one inside it', () => {
    const { rat, player, tick } = setup({ x: 900 - RAT_CONFIG.attackRadius - 20, y: 400 })
    rat.facing = 'right'
    tick()
    expect(rat.chasing).toBe(false)
    player.x = 900 - RAT_CONFIG.attackRadius + 20
    tick()
    expect(rat.chasing).toBe(true)
    expect(rat.facing).toBe('left')
    expect(rat.forceX).toBeLessThan(0)
  })

  it('bites a player in reach at once, for its Strike Damage', () => {
    const { rat, player, tick } = setup({ x: 900 - touchingGap(), y: 400 })
    tick()
    expect(player.health).toBe(100 - RAT_CONFIG.strikeDamage)
    expect(rat.attackCooldownMs).toBeGreaterThan(0)
  })

  it('does not walk while thrown, then stands dazed after it lands before it scurries again', () => {
    const { rat, tick } = setup(FAR)
    rat.thrown = { targetX: 500, targetY: 400, targetObjectId: null }
    tick()
    expect(rat.forceX).toBe(0)
    expect(rat.forceY).toBe(0)
    rat.thrown = null
    rat.vx = 600
    tick()
    // Skids to a stop, whatever its speed.
    expect(rat.forceX).toBeLessThan(0)
    expect(rat.dazedRemainingMs).toBeGreaterThan(0)
    rat.vx = 0
    for (let t = 0; t < RAT_CONFIG.dazedMs; t += SIMULATION_TICK_MS) tick()
    tick()
    expect(rat.dazedRemainingMs).toBe(0)
    expect(rat.chasing).toBe(false)
    expect(rat.wanderDirX).toBeDefined()
  })

  it('bumps into other rats and the player like any Character', () => {
    const { state } = setup(FAR)
    const [player, rat1, rat2] = ['player', 'rat1', 'rat2'].map((id) => state.worldObjects.find((o) => o.id === id)!)
    expect(collidesPhysically(rat1, rat2)).toBe(true)
    expect(collidesPhysically(rat1, player)).toBe(true)
  })
})

/** Puts the player's box just touching the rat's: half the rat's collider plus half the player's. */
function touchingGap(): number {
  const ratPiece = rat('probe', 0, 0)
  return (ratPiece.colliderWidth ?? 0) / 2 + PLAYER.colliderWidth / 2
}
