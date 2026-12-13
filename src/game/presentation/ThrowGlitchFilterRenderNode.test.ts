import { describe, expect, it, vi } from 'vitest'
import {
  createThrowGlitchRenderNodeClass,
  THROW_GLITCH_FRAGMENT_SHADER,
  ThrowGlitchFilterController,
} from './ThrowGlitchFilterRenderNode.ts'

describe('ThrowGlitchFilterRenderNode', () => {
  it('sets every uniform the shader declares', () => {
    const Node = createThrowGlitchRenderNodeClass(class {})
    const node = new Node({})
    const setUniform = vi.fn()
    node.programManager = { setUniform }

    node.setupUniforms(new ThrowGlitchFilterController({} as Phaser.Cameras.Scene2D.Camera), { width: 8, height: 4 })

    const declared = [...THROW_GLITCH_FRAGMENT_SHADER.matchAll(/uniform (?!sampler2D)\w+ (\w+);/g)].map((match) => match[1])
    expect(setUniform.mock.calls.map(([name]) => name).sort()).toEqual(declared.sort())
    expect(setUniform).toHaveBeenCalledWith('resolution', [8, 4])
  })
})
