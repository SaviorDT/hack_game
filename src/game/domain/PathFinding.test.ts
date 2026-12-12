import { describe, expect, it } from 'vitest'
import { findPathWaypoint } from './PathFinding.ts'

const bounds = { left: 0, top: 0, right: 1000, bottom: 600 }
const mover = { x: 800, y: 300, width: 100, height: 100 }
const block = { x: 500, y: 300, width: 100, height: 100 }

describe('findPathWaypoint', () => {
  it('heads straight for the target when nothing is in the way', () => {
    const target = { x: 200, y: 300 }
    expect(findPathWaypoint(mover, target, [], bounds)).toBe(target)
  })

  it('heads around an obstacle in the way', () => {
    const waypoint = findPathWaypoint(mover, { x: 200, y: 300 }, [block], bounds)
    expect(Math.abs(waypoint.y - block.y)).toBeGreaterThanOrEqual((block.height + mover.height) / 2 - 1)
  })

  it('heads for the target when there is no path at all', () => {
    const target = { x: 200, y: 300 }
    const barrier = { x: 500, y: 300, width: 100, height: 600 }
    expect(findPathWaypoint(mover, target, [barrier], bounds)).toBe(target)
  })

  it('closes in on a target hugging an obstacle once it is as near as it can stand', () => {
    const target = { x: 570, y: 300 }
    const arrived = { ...mover, x: 600 }
    expect(findPathWaypoint(arrived, target, [block], bounds)).toBe(target)
  })
})
