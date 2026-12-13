import { describe, expect, it } from 'vitest'
import { EMPTY_ACC_PREVIEW } from '../commands/accPreview.ts'
import {
  PLAYER_COMMAND_POSE_CHARGED_TEXTURE_KEY,
  PLAYER_COMMAND_POSE_START_TEXTURE_KEY,
  PLAYER_COMMAND_POSE_TEXTURE_KEY,
  commandPoseTextureKey,
} from './CommandPose.ts'

describe('commandPoseTextureKey', () => {
  it('keeps the eyes shadowed until the first argument names a source', () => {
    expect(commandPoseTextureKey(EMPTY_ACC_PREVIEW)).toBe(PLAYER_COMMAND_POSE_START_TEXTURE_KEY)
  })

  it('sparks the eye once the first argument names a source', () => {
    expect(commandPoseTextureKey({ sourceIds: ['dagger'] })).toBe(PLAYER_COMMAND_POSE_TEXTURE_KEY)
  })

  it('sparks the raised hand once the second argument names a target', () => {
    expect(commandPoseTextureKey({ sourceIds: ['dagger'], target: { x: 1, y: 2 } }))
      .toBe(PLAYER_COMMAND_POSE_CHARGED_TEXTURE_KEY)
  })
})
