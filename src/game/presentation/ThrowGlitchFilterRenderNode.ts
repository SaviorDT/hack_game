import type Phaser from 'phaser'
import { registerFilterRenderNode } from './filterRenderNodeRegistry.ts'
import {
  THROW_GLITCH_DISPLACEMENT_INTERVAL_MS,
  THROW_GLITCH_DISPLACEMENT_MAX_PX,
  THROW_GLITCH_HIGH_PASS_BIAS,
  THROW_GLITCH_HIGH_PASS_CHANCE,
  THROW_GLITCH_HIGH_PASS_GAIN,
  THROW_GLITCH_HIGH_PASS_RADIUS_PX,
  THROW_GLITCH_NOISE_AMOUNT,
  THROW_GLITCH_NOISE_PIXEL_SIZE,
  THROW_GLITCH_SLICE_SIZE_PX,
  THROW_GLITCH_SWITCH_INTERVAL_MS,
} from './throwGlitchConstants.ts'

export const THROW_GLITCH_FILTER_NAME = 'FilterThrowGlitch'

export const THROW_GLITCH_FRAGMENT_SHADER = [
  '#pragma phaserTemplate(shaderName)',
  'precision highp float;',
  'uniform sampler2D uMainSampler;',
  'uniform vec2 resolution;',
  'uniform vec2 direction;',
  'uniform float time;',
  'uniform float seed;',
  'uniform float strength;',
  'uniform float impulse;',
  'uniform float high_pass_radius;',
  'uniform float high_pass_gain;',
  'uniform float high_pass_bias;',
  'uniform float high_pass_chance;',
  'uniform float switch_interval;',
  'uniform float noise_amount;',
  'uniform float noise_pixel_size;',
  'uniform float displacement_max;',
  'uniform float slice_size;',
  'uniform float displacement_interval;',
  'varying vec2 outTexCoord;',
  'float random(vec2 value) {',
  '    return fract(43758.5453 * sin(dot(value, vec2(12.9898, 78.233))));',
  '}',
  'void main() {',
  // Screen y points down, texture y points up.
  '    vec2 dir = vec2(direction.x, -direction.y);',
  '    vec2 px = outTexCoord * resolution;',
  '    float slice = floor(dot(px, vec2(-dir.y, dir.x)) / slice_size);',
  '    float jitter = random(vec2(slice + seed, floor(time / displacement_interval))) * 2.0 - 1.0;',
  '    vec2 uv = (px - dir * jitter * displacement_max * strength * impulse) / resolution;',
  '    vec4 color = texture2D(uMainSampler, uv);',
  '    vec2 offset = high_pass_radius / resolution;',
  '    vec4 left = texture2D(uMainSampler, uv - vec2(offset.x, 0.0));',
  '    vec4 right = texture2D(uMainSampler, uv + vec2(offset.x, 0.0));',
  '    vec4 down = texture2D(uMainSampler, uv - vec2(0.0, offset.y));',
  '    vec4 up = texture2D(uMainSampler, uv + vec2(0.0, offset.y));',
  '    vec3 detail = color.rgb - (left.rgb + right.rgb + down.rgb + up.rgb) * 0.25;',
  '    float alpha = max(color.a, max(max(left.a, right.a), max(down.a, up.a)));',
  // Colours are premultiplied by alpha.
  '    vec4 filtered = vec4(clamp(high_pass_bias + detail * high_pass_gain, 0.0, 1.0) * alpha, alpha);',
  '    float use_filtered = step(random(vec2(floor(time / switch_interval), seed)), high_pass_chance);',
  '    color = mix(color, filtered, use_filtered * strength);',
  '    float grain = random(floor(px / noise_pixel_size) + fract(time)) - 0.5;',
  '    color.rgb = clamp(color.rgb + grain * min(1.0, noise_amount * impulse) * strength * color.a, 0.0, color.a);',
  '    gl_FragColor = color;',
  '}',
].join('\n')

/** One filtered sprite's state. It goes in the sprite's external (screen space) filter list. */
export class ThrowGlitchFilterController {
  active = true
  camera: Phaser.Cameras.Scene2D.Camera
  readonly renderNode = THROW_GLITCH_FILTER_NAME
  time = 0
  /** 0 (normal sprite) to 1 (full effect). */
  strength = 1
  /** Multiplier on slice shift and noise; 1 when no impulse is playing. */
  impulse = 1
  /** Unit vector of the displacement line on screen; horizontal until there is a target. */
  dirX = 1
  dirY = 0
  /** Keeps sprites from glitching in step with each other. */
  readonly seed: number
  ignoreDestroy = false
  /** Read by Phaser for external filters. The buffer is screen sized, so no padding is needed. */
  readonly currentPadding = { x: 0, y: 0, width: 0, height: 0, left: 0, right: 0, top: 0, bottom: 0 }

  constructor(camera: Phaser.Cameras.Scene2D.Camera, seed = 0) {
    this.camera = camera
    this.seed = seed
  }

  getPaddingCeil(): ThrowGlitchFilterController['currentPadding'] {
    return this.currentPadding
  }

  destroy(): void {
    this.camera = null as unknown as Phaser.Cameras.Scene2D.Camera
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function createThrowGlitchRenderNodeClass(BaseFilterShaderClass: any): any {
  return class ThrowGlitchFilterRenderNode extends BaseFilterShaderClass {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    constructor(manager: any) {
      super(THROW_GLITCH_FILTER_NAME, manager, null, THROW_GLITCH_FRAGMENT_SHADER)
    }

    setupUniforms(controller: ThrowGlitchFilterController, drawingContext: { width: number; height: number }): void {
      const pm = (this as { programManager?: { setUniform: (name: string, val: unknown) => void } }).programManager
      if (!pm) return
      const uniforms = {
        resolution: [drawingContext.width, drawingContext.height],
        direction: [controller.dirX, controller.dirY],
        time: controller.time,
        seed: controller.seed,
        strength: controller.strength,
        impulse: controller.impulse,
        high_pass_radius: THROW_GLITCH_HIGH_PASS_RADIUS_PX,
        high_pass_gain: THROW_GLITCH_HIGH_PASS_GAIN,
        high_pass_bias: THROW_GLITCH_HIGH_PASS_BIAS,
        high_pass_chance: THROW_GLITCH_HIGH_PASS_CHANCE,
        switch_interval: THROW_GLITCH_SWITCH_INTERVAL_MS / 1000,
        noise_amount: THROW_GLITCH_NOISE_AMOUNT,
        noise_pixel_size: THROW_GLITCH_NOISE_PIXEL_SIZE,
        displacement_max: THROW_GLITCH_DISPLACEMENT_MAX_PX,
        slice_size: THROW_GLITCH_SLICE_SIZE_PX,
        displacement_interval: THROW_GLITCH_DISPLACEMENT_INTERVAL_MS / 1000,
      }
      for (const [name, value] of Object.entries(uniforms)) pm.setUniform(name, value)
    }
  }
}

export function registerThrowGlitchFilter(renderer: unknown): void {
  registerFilterRenderNode(renderer, THROW_GLITCH_FILTER_NAME, createThrowGlitchRenderNodeClass)
}
