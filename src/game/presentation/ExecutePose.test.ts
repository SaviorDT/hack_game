import { describe, expect, it } from 'vitest'
import { EXECUTE_POSE_DURATION_MS, ExecutePose } from './ExecutePose.ts'

describe('ExecutePose', () => {
  it('uses a positive duration', () => {
    expect(EXECUTE_POSE_DURATION_MS).toBeGreaterThan(0)
  })

  it('is active after play until the duration elapses', () => {
    const pose = new ExecutePose()
    expect(pose.active).toBe(false)
    pose.play()
    pose.update(EXECUTE_POSE_DURATION_MS - 1)
    expect(pose.active).toBe(true)
    pose.update(1)
    expect(pose.active).toBe(false)
  })

  it('ends immediately when canceled and restarts on the next play', () => {
    const pose = new ExecutePose()
    pose.play()
    pose.cancel()
    expect(pose.active).toBe(false)
    pose.play()
    pose.update(-50)
    pose.update(EXECUTE_POSE_DURATION_MS - 1)
    expect(pose.active).toBe(true)
  })
})
