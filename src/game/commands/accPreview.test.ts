import { describe, expect, it } from 'vitest'
import { EMPTY_ACC_PREVIEW, accFeedbackStage, finishesAccArgument, resolveAccPreview } from './accPreview.ts'
import { createInitialWorldState } from '../content/roomWorldState.ts'
import { WORLD_OBJECT_IDS } from '../content/roomConstants.ts'

describe('resolveAccPreview', () => {
  const state = createInitialWorldState()
  const { dagger, guard } = WORLD_OBJECT_IDS

  it('names nothing until the first argument resolves', () => {
    for (const draft of ['', 'acc', 'acc ', 'acc dag', 'acc nothing', 'mv dagger guard_a']) {
      expect(resolveAccPreview(state, draft)).toEqual(EMPTY_ACC_PREVIEW)
    }
  })

  it('names the source without a target until the second argument resolves', () => {
    expect(resolveAccPreview(state, 'acc dagger')).toEqual({ sourceIds: [dagger] })
    expect(resolveAccPreview(state, 'acc dagger gu')).toEqual({ sourceIds: [dagger] })
  })

  it('returns an object target with its id', () => {
    const preview = resolveAccPreview(state, 'ACC dagger guard_a')
    expect(preview.sourceIds).toEqual([dagger])
    expect(preview.target?.objectId).toBe(guard)
  })

  it('leaves the target out of a wildcard source', () => {
    const preview = resolveAccPreview(state, 'acc * guard_a')
    expect(preview.sourceIds).toContain(dagger)
    expect(preview.sourceIds).not.toContain(guard)
  })

  it('aims at the mouse only when a mouse point is given', () => {
    expect(resolveAccPreview(state, 'acc dagger $mouse', { x: 10, y: 20 }).target).toEqual({ x: 10, y: 20 })
    expect(resolveAccPreview(state, 'acc dagger $mouse').target).toBeUndefined()
  })

  it('aims at an Exit', () => {
    const room = state.rooms.find((candidate) => candidate.id === state.currentRoomId)!
    const exit = { ...room.exits[0], label: 'way-out', x: 5, y: 6 }
    const withExit = { ...state, rooms: [{ ...room, exits: [{ ...exit, lockedBy: undefined, hidden: false }] }] }
    expect(resolveAccPreview(withExit as typeof state, 'acc dagger way-out').target).toMatchObject({ x: 5, y: 6 })
  })

  it('has no target when the source is also the target', () => {
    expect(resolveAccPreview(state, 'acc dagger dagger')).toEqual({ sourceIds: [dagger] })
  })

  it('names nothing for extra arguments or an ended game', () => {
    expect(resolveAccPreview(state, 'acc dagger guard_a extra')).toEqual(EMPTY_ACC_PREVIEW)
    expect(resolveAccPreview({ ...state, outcome: 'lost' } as unknown as typeof state, 'acc dagger')).toEqual(EMPTY_ACC_PREVIEW)
  })
})

describe('finishesAccArgument', () => {
  const state = createInitialWorldState()

  it('reports the change that names the source or the target', () => {
    expect(finishesAccArgument(state, 'acc dagge', 'acc dagger')).toBe(true)
    expect(finishesAccArgument(state, 'acc dagger guard_', 'acc dagger guard_a')).toBe(true)
  })

  it('ignores changes that leave the named objects as they were', () => {
    expect(finishesAccArgument(state, 'acc dag', 'acc dagg')).toBe(false)
    expect(finishesAccArgument(state, 'acc dagger', 'acc dagger ')).toBe(false)
  })
})

describe('accFeedbackStage', () => {
  it('is off outside command mode, then command, source once A resolves, target once B resolves', () => {
    expect(accFeedbackStage(false, { sourceIds: ['dagger'], target: { x: 1, y: 2 } })).toBe('off')
    expect(accFeedbackStage(true, EMPTY_ACC_PREVIEW)).toBe('command')
    expect(accFeedbackStage(true, { sourceIds: ['dagger'] })).toBe('source')
    expect(accFeedbackStage(true, { sourceIds: ['dagger'], target: { x: 1, y: 2 } })).toBe('target')
  })
})
