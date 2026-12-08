import { describe, expect, it, vi } from 'vitest'
import {
  DEFAULT_GLITCH_IMPULSE_COLOR_RATE_MULTIPLIER,
  DEFAULT_GLITCH_IMPULSE_END_DURATION_MS,
  DEFAULT_GLITCH_IMPULSE_HORIZONTAL_SHIFT_MULTIPLIER,
  DEFAULT_GLITCH_IMPULSE_START_DURATION_MS,
  DEFAULT_GLITCH_SHAKE_COLOR_RATE,
  RESET_GLITCH_COLOR_RATE,
  RESET_GLITCH_DURATION_MS,
  RESET_GLITCH_SHAKE_POWER_MAX,
  resolveGlitchTimeSection,
  resolveHorizontalShiftScale,
} from './glitchShaderConstants.ts'
import { TimeDilationGlitchView } from './TimeDilationGlitchView.ts'

describe('TimeDilationGlitchView', () => {
  function setupMockScene() {
    const addFilterMock = vi.fn()
    const removeFilterMock = vi.fn()
    const mockCamera = {
      filters: {
        internal: {
          add: addFilterMock,
          remove: removeFilterMock,
        },
      },
    }

    const addUiFilterMock = vi.fn()
    const removeUiFilterMock = vi.fn()
    const mockUiCamera = {
      filters: {
        internal: {
          add: addUiFilterMock,
          remove: removeUiFilterMock,
        },
      },
    } as unknown as Phaser.Cameras.Scene2D.Camera

    const mockRenderer = {
      renderNodes: {
        _nodeConstructors: {} as Record<string, unknown>,
        addNodeConstructor: vi.fn(),
      },
    }

    const tweensList: {
      targets: unknown
      duration: number
      impulseFactor?: number
      shakePower?: number
      onUpdate?: () => void
      onComplete?: () => void
    }[] = []
    const addTweenMock = vi.fn((config: {
      targets: unknown
      duration: number
      impulseFactor?: number
      shakePower?: number
      onUpdate?: () => void
      onComplete?: () => void
    }) => {
      tweensList.push(config)
      return {
        stop: vi.fn(),
      }
    })

    const mockScene = {
      renderer: mockRenderer,
      cameras: {
        main: mockCamera,
      },
      tweens: {
        add: addTweenMock,
      },
    } as unknown as Phaser.Scene

    return {
      mockScene,
      mockCamera,
      mockUiCamera,
      mockRenderer,
      addFilterMock,
      removeFilterMock,
      addUiFilterMock,
      removeUiFilterMock,
      addTweenMock,
      tweensList,
    }
  }

  it('mounts filter controller to camera.filters.internal when WebGL is available', () => {
    const { mockScene, addFilterMock } = setupMockScene()
    const view = new TimeDilationGlitchView()

    view.mount(mockScene)

    expect(addFilterMock).toHaveBeenCalledTimes(1)
    expect(view.getFilter()).toBeDefined()
    expect(view.isActive()).toBe(false)
  })

  it('gracefully handles headless / non-WebGL scenes without throwing', () => {
    const view = new TimeDilationGlitchView()
    expect(() => view.mount({} as Phaser.Scene)).not.toThrow()
    expect(view.getFilter()).toBeUndefined()
    expect(view.isActive()).toBe(false)
    expect(() => view.setMode('command')).not.toThrow()
    expect(() => view.update(16)).not.toThrow()
    expect(() => view.setMode('movement')).not.toThrow()
    expect(() => view.destroy()).not.toThrow()
  })

  it('activates and tweens shakePower on setMode("command")', () => {
    const { mockScene, addTweenMock } = setupMockScene()
    const view = new TimeDilationGlitchView()
    view.mount(mockScene)

    view.setMode('command')

    expect(view.isActive()).toBe(true)
    expect(addTweenMock).toHaveBeenCalledTimes(1)
    const filter = view.getFilter()
    expect(filter).toBeDefined()
  })

  it('deactivates and fades shakePower down on setMode("movement")', () => {
    const { mockScene, tweensList } = setupMockScene()
    const view = new TimeDilationGlitchView()
    view.mount(mockScene)

    view.setMode('command')
    expect(view.isActive()).toBe(true)

    view.setMode('movement')
    // Trigger onComplete of the deactivation tween
    const lastTween = tweensList.at(-1)
    lastTween?.onComplete?.()

    expect(view.isActive()).toBe(false)
  })

  it('accumulates shader time on update while active', () => {
    const { mockScene } = setupMockScene()
    const view = new TimeDilationGlitchView()
    view.mount(mockScene)

    view.setMode('command')
    view.update(100) // 100ms = 0.1s
    view.update(50) // 50ms = 0.05s

    const filter = view.getFilter()
    expect(filter?.time).toBeCloseTo(0.15, 3)

    view.setMode('movement')
    // When inactive, time does not advance
    if (filter) filter.active = false
    const timeBefore = filter?.time
    view.update(100)
    expect(filter?.time).toBe(timeBefore)
  })

  it('removes filter from camera on destroy()', () => {
    const { mockScene, removeFilterMock } = setupMockScene()
    const view = new TimeDilationGlitchView()
    view.mount(mockScene)

    const filter = view.getFilter()
    expect(filter).toBeDefined()

    view.destroy()
    expect(removeFilterMock).toHaveBeenCalledWith(filter)
    expect(view.getFilter()).toBeUndefined()
  })

  it('dynamically updates filter range parameters across time sections on update()', () => {
    const { mockScene } = setupMockScene()
    const view = new TimeDilationGlitchView()
    view.mount(mockScene)

    view.setMode('command')
    const filter = view.getFilter()!

    // Initial update at t=0
    view.update(16)
    const initialPowerMin = filter.shakePowerMin
    const initialBlockSizeMin = filter.shakeBlockSizeMin
    expect(initialPowerMin).toBeGreaterThan(0)
    expect(initialBlockSizeMin).toBeGreaterThan(0)

    // Advance across multiple time sections (e.g. 1500ms = 1.5s)
    view.update(1500)
    expect(filter.shakePowerMin).toBeGreaterThan(0)
    expect(filter.shakeBlockSizeMin).toBeGreaterThan(0)
  })

  it('applies start impulse multiplier to shakeColorRate and shakePowerMax and decays back to baseline', () => {
    const { mockScene, tweensList } = setupMockScene()
    const view = new TimeDilationGlitchView()
    view.mount(mockScene)

    view.setMode('command')

    const baseSection = resolveGlitchTimeSection(0)
    const shiftScale = resolveHorizontalShiftScale()
    expect(view.getShakePower()).toBe(1.0)
    expect(view.getImpulseFactor()).toBe(1.0)
    expect(view.getShakeBlockSizeMax()).toBeCloseTo(baseSection.blockSize.max)
    expect(view.getShakePowerMax()).toBeCloseTo(
      baseSection.power.max * shiftScale * DEFAULT_GLITCH_IMPULSE_HORIZONTAL_SHIFT_MULTIPLIER,
    )
    expect(view.getShakeColorRate()).toBeCloseTo(
      DEFAULT_GLITCH_SHAKE_COLOR_RATE * DEFAULT_GLITCH_IMPULSE_COLOR_RATE_MULTIPLIER,
    )

    const startTween = tweensList.at(-1)
    expect(startTween?.duration).toBe(DEFAULT_GLITCH_IMPULSE_START_DURATION_MS)

    // Simulate tween completion
    ;(view as unknown as { impulseFactor: number }).impulseFactor = 0
    startTween?.onUpdate?.()

    expect(view.getShakeBlockSizeMax()).toBeCloseTo(baseSection.blockSize.max)
    expect(view.getShakePowerMax()).toBeCloseTo(baseSection.power.max * shiftScale)
    expect(view.getShakeColorRate()).toBeCloseTo(DEFAULT_GLITCH_SHAKE_COLOR_RATE)
  })

  it('applies exit impulse multiplier on setMode("movement") and deactivates on completion', () => {
    const { mockScene, tweensList } = setupMockScene()
    const view = new TimeDilationGlitchView()
    view.mount(mockScene)

    view.setMode('command')
    // Settle entry impulse
    ;(view as unknown as { impulseFactor: number }).impulseFactor = 0
    tweensList.at(-1)?.onUpdate?.()

    view.setMode('movement')

    const baseSection = resolveGlitchTimeSection(0)
    const shiftScale = resolveHorizontalShiftScale()
    expect(view.isActive()).toBe(true)
    expect(view.getImpulseFactor()).toBe(1.0)
    expect(view.getShakeBlockSizeMax()).toBeCloseTo(baseSection.blockSize.max)
    expect(view.getShakePowerMax()).toBeCloseTo(
      baseSection.power.max * shiftScale * DEFAULT_GLITCH_IMPULSE_HORIZONTAL_SHIFT_MULTIPLIER,
    )
    expect(view.getShakeColorRate()).toBeCloseTo(
      DEFAULT_GLITCH_SHAKE_COLOR_RATE * DEFAULT_GLITCH_IMPULSE_COLOR_RATE_MULTIPLIER,
    )

    const endFadeTween = tweensList.at(-1)
    const endImpulseTween = tweensList.at(-2)
    expect(endFadeTween?.duration).toBe(DEFAULT_GLITCH_IMPULSE_END_DURATION_MS)
    expect(endImpulseTween?.duration).toBe(DEFAULT_GLITCH_IMPULSE_END_DURATION_MS)

    endFadeTween?.onComplete?.()
    expect(view.isActive()).toBe(false)
    expect(view.getImpulseFactor()).toBe(0)
  })

  it('keeps uiCamera filter inactive during Command Mode and activates both world + UI filters on triggerResetGlitch', () => {
    const { mockScene, mockUiCamera, addUiFilterMock, removeUiFilterMock, tweensList } = setupMockScene()
    const view = new TimeDilationGlitchView()
    view.mount(mockScene, mockUiCamera)

    expect(addUiFilterMock).toHaveBeenCalledTimes(1)
    const uiFilter = view.getUiFilter()!
    const worldFilter = view.getFilter()!
    expect(uiFilter.active).toBe(false)

    // Command mode keeps uiFilter inactive
    view.setMode('command')
    expect(worldFilter.active).toBe(true)
    expect(uiFilter.active).toBe(false)

    view.setMode('movement')
    tweensList.at(-1)?.onComplete?.()
    expect(worldFilter.active).toBe(false)
    expect(uiFilter.active).toBe(false)

    // Reset glitch activates both world and UI filters with huge parameters
    view.triggerResetGlitch()
    expect(worldFilter.active).toBe(true)
    expect(uiFilter.active).toBe(true)
    expect(view.getResetGlitchFactor()).toBe(1)
    expect(worldFilter.shakePowerMax).toBeCloseTo(RESET_GLITCH_SHAKE_POWER_MAX)
    expect(uiFilter.shakePowerMax).toBeCloseTo(RESET_GLITCH_SHAKE_POWER_MAX)
    expect(worldFilter.shakeColorRate).toBeCloseTo(RESET_GLITCH_COLOR_RATE)
    expect(uiFilter.shakeColorRate).toBeCloseTo(RESET_GLITCH_COLOR_RATE)

    const resetTween = tweensList.at(-1)
    expect(resetTween?.duration).toBe(RESET_GLITCH_DURATION_MS)

    view.update(50)
    expect(worldFilter.time).toBeGreaterThan(0)
    expect(uiFilter.time).toBeCloseTo(worldFilter.time)

    resetTween?.onComplete?.()
    expect(view.getResetGlitchFactor()).toBe(0)
    expect(worldFilter.active).toBe(false)
    expect(uiFilter.active).toBe(false)

    view.destroy()
    expect(removeUiFilterMock).toHaveBeenCalledWith(uiFilter)
    expect(view.getUiFilter()).toBeUndefined()
  })
})
