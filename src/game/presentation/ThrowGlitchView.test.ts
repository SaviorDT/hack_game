import { describe, expect, it, vi } from 'vitest'
import { computeThrowGlitchDirection, ThrowGlitchView } from './ThrowGlitchView.ts'
import { THROW_GLITCH_FADE_OUT_MS } from './throwGlitchConstants.ts'
import { createInitialWorldState } from '../content/roomWorldState.ts'
import { WORLD_OBJECT_IDS } from '../content/roomConstants.ts'
import { getMutableWorldObjectState, type MutableWorldObjectState } from '../domain/WorldObjectState.ts'
import { EMPTY_ACC_PREVIEW } from '../commands/accPreview.ts'

const { dagger, guard, player } = WORLD_OBJECT_IDS

function fakeSprite(x: number, y: number) {
  const list: unknown[] = []
  const external = {
    add: vi.fn((filter: unknown) => list.push(filter)),
    remove: vi.fn((filter: unknown) => list.splice(list.indexOf(filter), 1)),
  }
  const sprite = { x, y, enableFilters: vi.fn(), filters: { external }, filterCamera: {}, list }
  return sprite as unknown as Phaser.GameObjects.Image & { list: unknown[] }
}

function setup() {
  const state = createInitialWorldState()
  const sprites: Record<string, ReturnType<typeof fakeSprite>> = {
    [dagger]: fakeSprite(0, 0),
    [guard]: fakeSprite(100, 0),
  }
  const play = vi.fn()
  const view = new ThrowGlitchView({ play })
  const update = (preview = EMPTY_ACC_PREVIEW, deltaMs = 16) =>
    view.update(state, preview, (id) => sprites[id], deltaMs)
  const daggerState = getMutableWorldObjectState<MutableWorldObjectState>(
    state.worldObjects.find((object) => object.id === dagger)!,
  )
  return { view, sprites, update, daggerState, play }
}

const drafted = { sourceIds: [dagger] }
const aimed = { sourceIds: [dagger], target: { x: 100, y: 0, objectId: guard } }

describe('computeThrowGlitchDirection', () => {
  const previous = { x: 0, y: 1 }

  it('is horizontal without a target', () => {
    expect(computeThrowGlitchDirection({ x: 3, y: 4 }, undefined, previous)).toEqual({ x: 1, y: 0 })
  })

  it('is the unit vector towards the target', () => {
    expect(computeThrowGlitchDirection({ x: 0, y: 0 }, { x: 30, y: 40 }, previous)).toEqual({ x: 0.6, y: 0.8 })
  })

  it('keeps the previous direction when the points coincide', () => {
    expect(computeThrowGlitchDirection({ x: 5, y: 5 }, { x: 5, y: 5 }, previous)).toBe(previous)
  })
})

describe('ThrowGlitchView', () => {
  it('filters a drafted source horizontally', () => {
    const { view, sprites, update } = setup()
    update(drafted)
    expect(sprites[dagger].list).toHaveLength(1)
    expect(view.getController(dagger)).toMatchObject({ dirX: 1, dirY: 0, strength: 1 })
    expect(sprites[guard].list).toHaveLength(0)
  })

  it('follows the target as it moves', () => {
    const { view, sprites, update } = setup()
    update(aimed)
    expect(view.getController(dagger)).toMatchObject({ dirX: 1, dirY: 0 })
    sprites[guard].x = 0
    sprites[guard].y = 50
    update(aimed)
    expect(view.getController(dagger)).toMatchObject({ dirX: 0, dirY: 1 })
    expect(sprites[dagger].list).toHaveLength(1)
  })

  it('filters a thrown object until the Throw ends, then fades it out', () => {
    const { view, sprites, update, daggerState } = setup()
    daggerState.thrown = { targetX: 0, targetY: -40, targetObjectId: null }
    daggerState.immuneId = player
    update()
    expect(view.getController(dagger)).toMatchObject({ dirX: 0, dirY: -1 })

    daggerState.thrown = null
    update(EMPTY_ACC_PREVIEW, THROW_GLITCH_FADE_OUT_MS / 2)
    expect(view.getController(dagger)?.strength).toBeCloseTo(0.5)
    update(EMPTY_ACC_PREVIEW, THROW_GLITCH_FADE_OUT_MS)
    expect(view.getController(dagger)).toBeUndefined()
    expect(sprites[dagger].list).toHaveLength(0)
  })

  it('ignores a Throw that spares someone other than the player', () => {
    const { view, update, daggerState } = setup()
    daggerState.thrown = { targetX: 0, targetY: 40, targetObjectId: null }
    daggerState.immuneId = 'boss'
    update()
    expect(view.getController(dagger)).toBeUndefined()
  })

  it('moves the filter to a replaced sprite', () => {
    const { sprites, update } = setup()
    const first = sprites[dagger]
    update(drafted)
    sprites[dagger] = fakeSprite(0, 0)
    update(drafted)
    expect(first.list).toHaveLength(0)
    expect(sprites[dagger].list).toHaveLength(1)
  })

  it('removes every filter on clear', () => {
    const { view, sprites, update } = setup()
    update(drafted)
    view.clear()
    expect(sprites[dagger].list).toHaveLength(0)
  })

  it('does nothing when filters are unavailable', () => {
    const { view, sprites, update } = setup()
    sprites[dagger] = { x: 0, y: 0 } as unknown as ReturnType<typeof fakeSprite>
    expect(() => update(drafted)).not.toThrow()
    expect(view.getController(dagger)).toBeUndefined()
  })
})

describe('ThrowGlitchView impulses', () => {
  it('plays a bigger impulse when A is typed and a smaller one when B is typed', () => {
    const { view, update } = setup()
    update(drafted, 0)
    const sourcePeak = view.getController(dagger)!.impulse
    update(drafted, 1000)
    expect(view.getController(dagger)!.impulse).toBe(1)
    update(aimed, 0)
    const targetPeak = view.getController(dagger)!.impulse
    expect(sourcePeak).toBeGreaterThan(targetPeak)
    expect(targetPeak).toBeGreaterThan(1)
    update(aimed, 1000)
    expect(view.getController(dagger)!.impulse).toBe(1)
  })

  it('does not replay the target impulse while B stays typed', () => {
    const { view, update } = setup()
    update(aimed, 0)
    update(aimed, 1000)
    update(aimed, 16)
    expect(view.getController(dagger)!.impulse).toBe(1)
  })
})

describe('ThrowGlitchView sound', () => {
  it('plays the sound when A is typed, and at the target volume when B is typed', () => {
    const { update, play } = setup()
    update(drafted)
    update(drafted)
    expect(play.mock.calls).toEqual([['accLock']])
    update(aimed)
    update(aimed)
    expect(play.mock.calls).toEqual([['accLock'], ['accLockTarget']])
  })

  it('plays once for a wildcard and not for a Throw that was never typed', () => {
    const { update, play } = setup()
    update({ sourceIds: [dagger, guard] })
    expect(play).toHaveBeenCalledTimes(1)
    const second = setup()
    second.daggerState.thrown = { targetX: 0, targetY: 40, targetObjectId: null }
    second.daggerState.immuneId = player
    second.update()
    expect(second.play).not.toHaveBeenCalled()
  })
})
