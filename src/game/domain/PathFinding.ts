import type { Bounds, Box } from './CollisionWorld.ts'

interface Point {
  readonly x: number
  readonly y: number
}

/** Side of a path grid cell, in px. */
const CELL_SIZE = 20

/** How far a path may graze a grown obstacle and still count as touching it, against rounding error. */
const TOUCH_TOLERANCE = 0.01

interface Grid {
  readonly columns: number
  readonly rows: number
  readonly pointOf: (cell: number) => Point
  readonly free: readonly boolean[]
}

/** An obstacle grown by the mover's half size, so that the mover can be treated as a point. */
interface Blocked {
  readonly left: number
  readonly top: number
  readonly right: number
  readonly bottom: number
}

function grow(obstacle: Box, mover: Box): Blocked {
  const halfWidth = (obstacle.width + mover.width) / 2 - TOUCH_TOLERANCE
  const halfHeight = (obstacle.height + mover.height) / 2 - TOUCH_TOLERANCE
  return {
    left: obstacle.x - halfWidth,
    top: obstacle.y - halfHeight,
    right: obstacle.x + halfWidth,
    bottom: obstacle.y + halfHeight,
  }
}

function contains(area: Blocked, point: Point): boolean {
  return point.x > area.left && point.x < area.right && point.y > area.top && point.y < area.bottom
}

/** Whether the straight segment passes through the inside of the area (the slab method). */
function crosses(area: Blocked, from: Point, to: Point): boolean {
  let enter = 0
  let leave = 1
  for (const [start, delta, low, high] of [
    [from.x, to.x - from.x, area.left, area.right],
    [from.y, to.y - from.y, area.top, area.bottom],
  ]) {
    if (delta === 0) {
      if (start <= low || start >= high) {
        return false
      }
      continue
    }
    const first = (low - start) / delta
    const second = (high - start) / delta
    enter = Math.max(enter, Math.min(first, second))
    leave = Math.min(leave, Math.max(first, second))
  }
  return enter < leave
}

/** Cells for the positions the mover's centre can take inside the bounds. */
function buildGrid(mover: Box, blocked: readonly Blocked[], bounds: Bounds): Grid {
  const left = bounds.left + mover.width / 2
  const top = bounds.top + mover.height / 2
  const columns = Math.max(1, Math.floor((bounds.right - mover.width / 2 - left) / CELL_SIZE) + 1)
  const rows = Math.max(1, Math.floor((bounds.bottom - mover.height / 2 - top) / CELL_SIZE) + 1)
  const pointOf = (cell: number): Point => ({
    x: left + (cell % columns) * CELL_SIZE,
    y: top + Math.floor(cell / columns) * CELL_SIZE,
  })
  const free = Array.from({ length: columns * rows }, (_, cell) => {
    const point = pointOf(cell)
    return !blocked.some((area) => contains(area, point))
  })
  return { columns, rows, pointOf, free }
}

function distanceBetween(a: Point, b: Point): number {
  return Math.hypot(b.x - a.x, b.y - a.y)
}

function nearestFreeCell(grid: Grid, point: Point): number | undefined {
  let nearest: number | undefined
  let nearestDistance = Number.POSITIVE_INFINITY
  for (let cell = 0; cell < grid.free.length; cell += 1) {
    if (!grid.free[cell]) {
      continue
    }
    const distance = distanceBetween(grid.pointOf(cell), point)
    if (distance < nearestDistance) {
      nearest = cell
      nearestDistance = distance
    }
  }
  return nearest
}

/** The free neighbours of a cell, in eight directions; a diagonal step may not cut a blocked corner. */
function neighboursOf(grid: Grid, cell: number): number[] {
  const column = cell % grid.columns
  const row = Math.floor(cell / grid.columns)
  const isFree = (x: number, y: number): boolean =>
    x >= 0 && y >= 0 && x < grid.columns && y < grid.rows && grid.free[y * grid.columns + x]
  const neighbours: number[] = []
  for (const dy of [-1, 0, 1]) {
    for (const dx of [-1, 0, 1]) {
      if ((dx !== 0 || dy !== 0) && isFree(column + dx, row + dy) && isFree(column + dx, row) && isFree(column, row + dy)) {
        neighbours.push((row + dy) * grid.columns + column + dx)
      }
    }
  }
  return neighbours
}

/** A binary min-heap of cells ordered by priority. */
class OpenCells {
  private readonly entries: { cell: number; priority: number }[] = []

  push(cell: number, priority: number): void {
    let index = this.entries.length
    while (index > 0) {
      const parent = (index - 1) >> 1
      if (this.entries[parent].priority <= priority) {
        break
      }
      this.entries[index] = this.entries[parent]
      index = parent
    }
    this.entries[index] = { cell, priority }
  }

  pop(): number | undefined {
    const top = this.entries[0]
    const last = this.entries.pop()
    if (!last || this.entries.length === 0) {
      return top?.cell
    }
    let index = 0
    for (let child = 1; child < this.entries.length; child = index * 2 + 1) {
      if (child + 1 < this.entries.length && this.entries[child + 1].priority < this.entries[child].priority) {
        child += 1
      }
      if (this.entries[child].priority >= last.priority) {
        break
      }
      this.entries[index] = this.entries[child]
      index = child
    }
    this.entries[index] = last
    return top.cell
  }
}

/** A*: the cells from `start` to `goal`, or undefined when the goal cannot be reached. */
function searchPath(grid: Grid, start: number, goal: number): number[] | undefined {
  const goalPoint = grid.pointOf(goal)
  const cost = new Map<number, number>([[start, 0]])
  const cameFrom = new Map<number, number>()
  const open = new OpenCells()
  const closed = new Set<number>()
  open.push(start, 0)

  for (let cell = open.pop(); cell !== undefined; cell = open.pop()) {
    if (cell === goal) {
      const path = [goal]
      for (let step = cameFrom.get(goal); step !== undefined; step = cameFrom.get(step)) {
        path.unshift(step)
      }
      return path
    }
    if (closed.has(cell)) {
      continue
    }
    closed.add(cell)
    for (const next of neighboursOf(grid, cell)) {
      const nextCost = cost.get(cell)! + distanceBetween(grid.pointOf(cell), grid.pointOf(next))
      if (nextCost < (cost.get(next) ?? Number.POSITIVE_INFINITY)) {
        cost.set(next, nextCost)
        cameFrom.set(next, cell)
        open.push(next, nextCost + distanceBetween(grid.pointOf(next), goalPoint))
      }
    }
  }
  return undefined
}

/**
 * The point a mover should head for now to reach `target` around the obstacles: A* over a grid, then the
 * furthest point of the path it can walk to in a straight line. Returns `target` itself (the same object) when
 * the way there is clear, and also when there is no path at all, so that the mover still presses on.
 */
export function findPathWaypoint<T extends Point>(
  mover: Box,
  target: T,
  obstacles: readonly Box[],
  bounds: Bounds,
): T | Point {
  const blocked = obstacles.map((obstacle) => grow(obstacle, mover))
  const grid = buildGrid(mover, blocked, bounds)
  const start = nearestFreeCell(grid, mover)
  const goal = nearestFreeCell(grid, target)
  const path = start === undefined || goal === undefined ? undefined : searchPath(grid, start, goal)
  if (!path) {
    return target
  }

  const points: Point[] = path.map((cell) => grid.pointOf(cell))
  // A target hugging an obstacle is closer to it than the mover can stand, so no straight line to it is clear.
  const targetIsStandable = !blocked.some((area) => contains(area, target))
  if (targetIsStandable) {
    points.push(target)
  } else if (distanceBetween(mover, points[points.length - 1]) <= CELL_SIZE) {
    return target
  }

  for (let index = points.length - 1; index >= 0; index -= 1) {
    if (!blocked.some((area) => crosses(area, mover, points[index]))) {
      return points[index]
    }
  }
  // Already inside a grown obstacle (pushed against it): get back to the nearest free cell first.
  return points[0]
}
