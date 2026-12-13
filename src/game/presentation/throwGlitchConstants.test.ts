import { describe, expect, it } from 'vitest'
import * as constants from './throwGlitchConstants.ts'

describe('throwGlitchConstants', () => {
  it('are all positive numbers', () => {
    for (const value of Object.values(constants)) {
      expect(value).toBeGreaterThan(0)
    }
  })
})
