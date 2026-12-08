import { describe, expect, it, vi } from 'vitest'
import {
  GLITCH_FILTER_NAME,
  GLITCH_FRAGMENT_SHADER,
  GlitchFilterController,
  GlitchFilterRenderNode,
  registerGlitchFilter,
} from './GlitchFilterRenderNode.ts'

describe('GlitchFilterRenderNode & Controller', () => {
  it('contains required GLSL variables in the fragment shader', () => {
    expect(GLITCH_FILTER_NAME).toBe('FilterGlitch')
    expect(GLITCH_FRAGMENT_SHADER).toContain('#pragma phaserTemplate(shaderName)')
    expect(GLITCH_FRAGMENT_SHADER).toContain('uniform float shake_power;')
    expect(GLITCH_FRAGMENT_SHADER).toContain('uniform float shake_power_min;')
    expect(GLITCH_FRAGMENT_SHADER).toContain('uniform float shake_power_max;')
    expect(GLITCH_FRAGMENT_SHADER).toContain('uniform float shake_block_size_min;')
    expect(GLITCH_FRAGMENT_SHADER).toContain('uniform float shake_block_size_max;')
    expect(GLITCH_FRAGMENT_SHADER).toContain('uniform float shake_color_rate;')
    expect(GLITCH_FRAGMENT_SHADER).toContain('uniform sampler2D uMainSampler;')
    expect(GLITCH_FRAGMENT_SHADER).toContain('varying vec2 outTexCoord;')
    expect(GLITCH_FRAGMENT_SHADER).toContain('pixel_color.a = max(pixel_color.a,')
    expect(GLITCH_FRAGMENT_SHADER).toContain('gl_FragColor = pixel_color;')
  })

  it('initializes GlitchFilterController with inactive state and positive tuning values', () => {
    const mockCamera = {} as unknown as Phaser.Cameras.Scene2D.Camera
    const controller = new GlitchFilterController(mockCamera)

    expect(controller.active).toBe(false)
    expect(controller.time).toBe(0)
    expect(controller.shakeRate).toBeGreaterThan(0)
    expect(controller.shakeSpeed).toBeGreaterThan(0)
    expect(controller.shakePowerMin).toBeGreaterThan(0)
    expect(controller.shakePowerMax).toBeGreaterThanOrEqual(controller.shakePowerMin)
    expect(controller.shakeBlockSizeMin).toBeGreaterThan(0)
    expect(controller.shakeBlockSizeMax).toBeGreaterThanOrEqual(controller.shakeBlockSizeMin)
  })

  it('sets uniforms through programManager during setupUniforms', () => {
    const mockManager = {}
    const node = new GlitchFilterRenderNode(mockManager)
    const setUniformMock = vi.fn()
      ; (node as unknown as { programManager: { setUniform: typeof setUniformMock } }).programManager = {
        setUniform: setUniformMock,
      }

    const mockCamera = {} as unknown as Phaser.Cameras.Scene2D.Camera
    const controller = new GlitchFilterController(mockCamera)
    controller.time = 1.25

    node.setupUniforms(controller)

    expect(setUniformMock).toHaveBeenCalledWith('time', 1.25)
    expect(setUniformMock).toHaveBeenCalledWith('shake_power', controller.shakePower)
    expect(setUniformMock).toHaveBeenCalledWith('shake_power_min', controller.shakePowerMin)
    expect(setUniformMock).toHaveBeenCalledWith('shake_power_max', controller.shakePowerMax)
    expect(setUniformMock).toHaveBeenCalledWith('shake_block_size_min', controller.shakeBlockSizeMin)
    expect(setUniformMock).toHaveBeenCalledWith('shake_block_size_max', controller.shakeBlockSizeMax)
    expect(setUniformMock).toHaveBeenCalledWith('shake_rate', controller.shakeRate)
    expect(setUniformMock).toHaveBeenCalledWith('shake_speed', controller.shakeSpeed)
    expect(setUniformMock).toHaveBeenCalledWith('shake_color_rate', controller.shakeColorRate)
  })

  it('registers FilterGlitch constructor with renderer.renderNodes', () => {
    const addNodeConstructorMock = vi.fn()
    const mockRenderer = {
      renderNodes: {
        _nodeConstructors: {} as Record<string, unknown>,
        addNodeConstructor: addNodeConstructorMock,
      },
    }

    registerGlitchFilter(mockRenderer)
    expect(addNodeConstructorMock).toHaveBeenCalledWith(
      GLITCH_FILTER_NAME,
      expect.any(Function),
    )
  })
})
