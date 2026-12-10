import { describe, expect, it } from 'vitest'
import { DUST_COUNT, EMBER_CONFIG, stepEmbers, torchFlicker, type Ember } from './RoomAmbienceView.ts'
import { floorMarksFor, hashString, seededRandom } from './floorMarks.ts'
import { ROOM_LAYOUT } from '../content/roomConstants.ts'

describe('embers', () => {
  const ember = (overrides: Partial<Ember> = {}): Ember => ({ x: 500, y: 300, ageMs: 0, driftX: 0, color: 0xffffff, ...overrides })

  it('has positive tuning', () => {
    expect(EMBER_CONFIG.perSecond).toBeGreaterThan(0)
    expect(EMBER_CONFIG.lifeMs).toBeGreaterThan(0)
    expect(EMBER_CONFIG.risePx).toBeGreaterThan(0)
    expect(DUST_COUNT).toBeGreaterThan(0)
  })

  it('rise and drift as they age', () => {
    const [next] = stepEmbers([ember({ driftX: 0.01 })], 100)
    expect(next.y).toBeLessThan(300)
    expect(next.x).toBeGreaterThan(500)
    expect(next.ageMs).toBe(100)
  })

  it('burn out at the end of their life, or at the top of the wall', () => {
    expect(stepEmbers([ember({ ageMs: EMBER_CONFIG.lifeMs - 1 })], 10)).toHaveLength(0)
    expect(stepEmbers([ember({ y: ROOM_LAYOUT.top - 7 })], 100)).toHaveLength(0)
    expect(stepEmbers([ember()], 10)).toHaveLength(1)
  })
})

describe('torch flicker', () => {
  it('stays close to full brightness and changes over time', () => {
    const samples = Array.from({ length: 200 }, (_, i) => torchFlicker(i * 37, 0))
    expect(Math.min(...samples)).toBeGreaterThan(0.8)
    expect(Math.max(...samples)).toBeLessThan(1.2)
    expect(new Set(samples.map((value) => value.toFixed(3))).size).toBeGreaterThan(50)
  })

  it('is out of step between torches', () => {
    expect(torchFlicker(1000, 0)).not.toBeCloseTo(torchFlicker(1000, 1), 3)
  })
})

describe('floor marks', () => {
  it('come from a deterministic random generator', () => {
    const a = seededRandom(42)
    const b = seededRandom(42)
    const first = [a(), a(), a()]
    expect([b(), b(), b()]).toEqual(first)
    expect(first.every((value) => value >= 0 && value < 1)).toBe(true)
    expect(hashString('yard')).toBe(hashString('yard'))
    expect(hashString('yard')).not.toBe(hashString('lane'))
  })

  it('are the same every time for a room, and differ between rooms', () => {
    expect(floorMarksFor('yard')).toEqual(floorMarksFor('yard'))
    expect(floorMarksFor('yard')).not.toEqual(floorMarksFor('lane'))
  })

  it('stay on the floor, below the north wall', () => {
    for (const roomId of ['tutorial1', 'yard', 'lane', 'arena']) {
      for (const mark of floorMarksFor(roomId)) {
        const points = 'points' in mark ? mark.points : [{ x: mark.x, y: mark.y }]
        for (const point of points) {
          expect(point.x).toBeGreaterThanOrEqual(ROOM_LAYOUT.left)
          expect(point.x).toBeLessThanOrEqual(ROOM_LAYOUT.right)
          expect(point.y).toBeGreaterThan(ROOM_LAYOUT.top + 56)
          expect(point.y).toBeLessThanOrEqual(ROOM_LAYOUT.bottom)
        }
      }
    }
  })

  it('lays circuit traces along the stone grid, with right-angle turns only', () => {
    for (const mark of floorMarksFor('yard')) {
      if (mark.kind !== 'circuit') continue
      for (let i = 1; i < mark.points.length; i++) {
        const dx = mark.points[i].x - mark.points[i - 1].x
        const dy = mark.points[i].y - mark.points[i - 1].y
        expect(Math.abs(dx) < 1 || Math.abs(dy) < 1).toBe(true)
      }
    }
  })
})
