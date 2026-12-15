import { describe, expect, it } from 'vitest'
import { BasicWorldObject } from './BasicWorldObject.ts'
import { CombatService } from './CombatService.ts'
import { DAGGER, HELD_WEAPON_STRIKE_DAMAGE, SPEAR, weaponFor, weaponIdForKind } from './WeaponDefinition.ts'
import { getMutableWorldObjectState } from './WorldObjectState.ts'
import { GAME_WEAPON_CONFIG } from '../content/weaponConstants.ts'
import type { CharacterState } from './CharacterState.ts'
import type { WorldObject } from './WorldObject.ts'
import type { WorldState } from './WorldState.ts'

const SIZE = 10

function character(
  id: string,
  role: string,
  x: number,
  overrides: Partial<CharacterState> = {},
): WorldObject {
  const state: CharacterState = {
    x,
    y: 0,
    width: SIZE,
    height: SIZE,
    health: 100,
    maxHealth: 100,
    alive: true,
    discovered: true,
    weaponId: null,
    attackCooldownMs: 0,
    facing: 'right',
    ...overrides,
  }
  return new BasicWorldObject(id, 'room', { role }, [], state as never)
}

function worldOf(...worldObjects: WorldObject[]): WorldState {
  return {
    rooms: [],
    worldObjects,
    processInstances: [],
    currentRoomId: 'room',
    commandHistory: [],
    simulationTick: 0,
    outcome: 'playing',
  }
}

function stateOf(worldObject: WorldObject): CharacterState {
  return getMutableWorldObjectState<never>(worldObject) as CharacterState
}

describe('attack', () => {
  const combat = new CombatService()

  it('lets the player, but not a hostile character, attack a Target Dummy', () => {
    const dummy = character('dummy', 'object', SIZE + 5)
    Object.assign(dummy.metadata, { kind: 'dummy' })
    const enemy = character('enemy', 'enemy', 0, { weaponId: 'guard-strike' })
    expect(combat.attack(worldOf(enemy, dummy), 'enemy')).toEqual({ status: 'no-target' })

    const player = character('player', 'player', 0, { weaponId: 'dagger' })
    combat.attack(worldOf(player, dummy), 'player')
    expect(stateOf(dummy).health).toBe(100 - HELD_WEAPON_STRIKE_DAMAGE)
  })

  it('swings at a melee-immune target without hurting it, and prefers one it can hurt', () => {
    const immune = character('immune', 'object', SIZE + 2, { meleeImmune: true })
    Object.assign(immune.metadata, { kind: 'dummy' })
    const player = character('player', 'player', 0, { weaponId: 'dagger' })
    expect(combat.attack(worldOf(player, immune), 'player')).toEqual({ status: 'immune', targetId: 'immune' })
    expect(stateOf(immune)).toMatchObject({ health: 100 })
    expect(stateOf(immune).damageSequence).toBeUndefined()
    expect(stateOf(player).attackCooldownMs).toBeGreaterThan(0)

    stateOf(player).attackCooldownMs = 0
    const guard = character('guard', 'enemy', SIZE + 5)
    expect(combat.attack(worldOf(player, immune, guard), 'player')).toMatchObject({ status: 'hit', targetId: 'guard' })
  })

  it('never lets a hostile character attack another hostile character', () => {
    const guard_a = character('guard_a', 'enemy', 0, { weaponId: 'guard-strike' })
    const guard_b = character('guard_b', 'guard', SIZE + 5)

    expect(combat.attack(worldOf(guard_a, guard_b), 'guard_a')).toEqual({ status: 'no-target' })
    expect(stateOf(guard_b).health).toBe(100)
  })

  it('lets a hostile character skip a nearer hostile and hit the player in reach', () => {
    const guard_a = character('guard_a', 'enemy', 0, { weaponId: 'guard-strike' })
    const guard_b = character('guard_b', 'enemy', SIZE + 1)
    const player = character('player', 'player', -(SIZE + 5))

    expect(combat.attack(worldOf(guard_a, guard_b, player), 'guard_a')).toMatchObject({
      status: 'hit',
      targetId: 'player',
    })
    expect(stateOf(guard_b).health).toBe(100)
  })

  it("uses the equipped Weapon's own Strike Damage instead of the default", () => {
    const player = character('player', 'player', 0, { weaponId: DAGGER.id })
    const sword = new BasicWorldObject('sword', 'room', { role: 'weapon' }, [], {
      equippedBy: 'player',
      weaponStrikeDamage: 100,
    } as never)
    const guard = character('guard', 'enemy', SIZE + 5, { health: 500, maxHealth: 500 })

    expect(combat.attack(worldOf(player, sword, guard), 'player')).toMatchObject({ status: 'hit', damage: 100 })
    expect(stateOf(guard).health).toBe(400)
  })

  it("uses an attacker's own Strike Damage instead of its weapon's damage", () => {
    const guard = character('guard', 'enemy', 0, { weaponId: 'guard-strike', strikeDamage: 40 })
    const player = character('player', 'player', SIZE + 1)

    expect(combat.attack(worldOf(guard, player), 'guard')).toMatchObject({ status: 'hit', damage: 40 })
    expect(stateOf(player).health).toBe(60)
  })

  it('still lets the player hit any hostile character', () => {
    const player = character('player', 'player', 0, { weaponId: 'dagger' })
    const guard = character('guard', 'enemy', SIZE + 5)

    expect(combat.attack(worldOf(player, guard), 'player')).toMatchObject({ status: 'hit', targetId: 'guard' })
  })

  it('does not attack without a weapon', () => {
    const player = character('player', 'player', 0)
    const guard = character('guard', 'guard', SIZE + 1)

    expect(combat.attack(worldOf(player, guard), 'player', { commitOnMiss: true })).toEqual({ status: 'unarmed' })
    expect(stateOf(guard).health).toBe(100)
    expect(stateOf(player)).toMatchObject({ attackCooldownMs: 0 })
  })

  it('misses a character beyond the weapon reach', () => {
    const player = character('player', 'player', 0, { weaponId: 'dagger' })
    const guard = character('guard', 'guard', SIZE + DAGGER.reach + 1)

    expect(combat.attack(worldOf(player, guard), 'player')).toEqual({ status: 'no-target' })
    expect(stateOf(guard).health).toBe(100)
  })

  it('uses the dagger damage and reach when it is equipped', () => {
    const player = character('player', 'player', 0, { weaponId: 'dagger' })
    const guard = character('guard', 'guard', SIZE + 10)

    expect(combat.attack(worldOf(player, guard), 'player')).toEqual({
      status: 'hit',
      targetId: 'guard',
      damage: DAGGER.damage,
    })
    expect(stateOf(guard).health).toBe(100 - DAGGER.damage)
  })

  it('extends dagger damage reach by the equipped weapon attack distance', () => {
    const player = character('player', 'player', 0, { weaponId: 'dagger' })
    const dagger = new BasicWorldObject(
      'dagger',
      'room',
      { role: 'weapon' },
      [],
      {
        x: 0,
        y: 0,
        width: SIZE,
        height: SIZE,
        equippedBy: 'player',
        weaponAttackDistance: GAME_WEAPON_CONFIG.attackDistance,
      } as never,
    )
    const gap = DAGGER.reach + GAME_WEAPON_CONFIG.attackDistance - 1
    const guard = character('guard', 'guard', SIZE + gap)

    expect(combat.attack(worldOf(player, dagger, guard), 'player')).toMatchObject({
      status: 'hit',
      targetId: 'guard',
    })
  })

  it('hits only the nearest character in reach', () => {
    const player = character('player', 'player', 0, { weaponId: 'dagger' })
    const near = character('near', 'guard', SIZE + 2)
    const far = character('far', 'guard', SIZE + 8)

    combat.attack(worldOf(player, far, near), 'player')

    expect(stateOf(near).health).toBe(100 - DAGGER.damage)
    expect(stateOf(far).health).toBe(100)
  })

  it('defeats a character whose health reaches zero and keeps health at zero', () => {
    const player = character('player', 'player', 0, { weaponId: 'dagger' })
    const guard = character('guard', 'guard', SIZE + 1, { health: DAGGER.damage / 2 })

    combat.attack(worldOf(player, guard), 'player')

    expect(stateOf(guard)).toMatchObject({ health: 0, alive: false })
  })

  it('ignores defeated characters and characters in other rooms', () => {
    const player = character('player', 'player', 0, { weaponId: 'dagger' })
    const dead = character('dead', 'guard', SIZE + 1, { alive: false, health: 0 })
    const elsewhere = new BasicWorldObject(
      'elsewhere',
      'wheel',
      { role: 'guard' },
      [],
      { ...stateOf(character('x', 'guard', SIZE + 1)) } as never,
    )

    expect(combat.attack(worldOf(player, dead, elsewhere), 'player')).toEqual({
      status: 'no-target',
    })
  })

  it('marks the character it hits as discovered', () => {
    const player = character('player', 'player', 0, { weaponId: 'dagger' })
    const guard = character('guard', 'guard', SIZE + 1, { discovered: false })

    combat.attack(worldOf(player, guard), 'player')

    expect(stateOf(guard).discovered).toBe(true)
  })

  it('lets a guard strike the player with the guard weapon', () => {
    const guard = character('guard', 'guard', 0, { weaponId: 'guard-strike' })
    const player = character('player', 'player', SIZE + 5)

    const result = combat.attack(worldOf(player, guard), 'guard')

    expect(result).toMatchObject({ status: 'hit', targetId: 'player' })
    expect(stateOf(player).health).toBeLessThan(100)
  })
})

describe('attack cooldown', () => {
  const combat = new CombatService()

  it('refuses to attack again until the weapon cooldown has elapsed', () => {
    const player = character('player', 'player', 0, { weaponId: 'dagger' })
    const guard = character('guard', 'guard', SIZE + 1)
    const state = worldOf(player, guard)

    combat.attack(state, 'player')
    expect(combat.attack(state, 'player')).toEqual({ status: 'cooling-down' })

    combat.advanceCooldowns(state, 499)
    expect(combat.attack(state, 'player')).toEqual({ status: 'cooling-down' })

    combat.advanceCooldowns(state, 1)
    expect(combat.attack(state, 'player')).toMatchObject({ status: 'hit' })
    expect(stateOf(guard).health).toBe(100 - 2 * DAGGER.damage)
  })

  it('uses the cooldown of the weapon that made the attack', () => {
    const guard = character('guard', 'guard', 0, { weaponId: 'guard-strike' })
    const player = character('player', 'player', SIZE + 1)
    const state = worldOf(player, guard)

    combat.attack(state, 'guard')
    combat.advanceCooldowns(state, 999)

    expect(combat.attack(state, 'guard')).toEqual({ status: 'cooling-down' })
  })

  it('does not start a cooldown when the attack misses', () => {
    const player = character('player', 'player', 0)
    const guard = character('guard', 'guard', 100)
    const state = worldOf(player, guard)

    combat.attack(state, 'player')

    expect(stateOf(player).attackCooldownMs).toBe(0)
  })

  it('commits a swing with cooldown and attackSequence when commitOnMiss is enabled and the target dodges', () => {
    const guard = character('guard', 'enemy', 0, { weaponId: 'guard-strike' })
    const player = character('player', 'player', 100)
    const state = worldOf(guard, player)

    const result = combat.attack(state, 'guard', { commitOnMiss: true })

    expect(result).toEqual({ status: 'missed' })
    expect(stateOf(guard).attackCooldownMs).toBe(1000)
    expect((stateOf(guard) as { attackSequence?: number }).attackSequence).toBe(1)
  })
})

describe('spear', () => {
  const combat = new CombatService()
  /** An 80 px crate sits between the player and the archer: their boxes are 80 px apart. */
  const CRATE_GAP = 80

  it('reaches further than a dagger and strikes like every held Weapon', () => {
    expect(weaponFor('spear')).toBe(SPEAR)
    expect(SPEAR.reach).toBeGreaterThan(CRATE_GAP)
    expect(SPEAR.reach).toBeGreaterThan(DAGGER.reach)
    expect(SPEAR.damage).toBe(HELD_WEAPON_STRIKE_DAMAGE)
    expect(DAGGER.damage).toBe(HELD_WEAPON_STRIKE_DAMAGE)
  })

  it('stabs a Character across a crate-sized gap, where a dagger misses', () => {
    const archerX = SIZE + CRATE_GAP
    const withSpear = worldOf(character('player', 'player', 0, { weaponId: 'spear' }), character('archer', 'enemy', archerX))
    expect(combat.attack(withSpear, 'player')).toEqual({ status: 'hit', targetId: 'archer', damage: SPEAR.damage })

    const withDagger = worldOf(character('player', 'player', 0, { weaponId: 'dagger' }), character('archer', 'enemy', archerX))
    expect(combat.attack(withDagger, 'player')).toEqual({ status: 'no-target' })
  })

  it('is the Weapon of a spear-kind object; every other weapon object is a dagger', () => {
    expect(weaponIdForKind('spear')).toBe('spear')
    expect(weaponIdForKind(undefined)).toBe('dagger')
    expect(weaponIdForKind('crate')).toBe('dagger')
  })
})
