import type Phaser from 'phaser'
import type { InputMode } from '../application/InputModeController.ts'
import {
  DEFAULT_GLITCH_IMPULSE_COLOR_RATE_MULTIPLIER,
  DEFAULT_GLITCH_IMPULSE_END_DURATION_MS,
  DEFAULT_GLITCH_IMPULSE_HORIZONTAL_SHIFT_MULTIPLIER,
  DEFAULT_GLITCH_IMPULSE_START_DURATION_MS,
  DEFAULT_GLITCH_SHAKE_COLOR_RATE,
  resolveGlitchTimeSection,
  resolveHorizontalShiftScale,
} from './glitchShaderConstants.ts'
import {
  GlitchFilterController,
  registerGlitchFilter,
} from './GlitchFilterRenderNode.ts'

export class TimeDilationGlitchView {
  private scene?: Phaser.Scene
  private filter?: GlitchFilterController
  private currentMode: InputMode = 'movement'
  private fadeTween?: Phaser.Tweens.Tween
  private impulseTween?: Phaser.Tweens.Tween
  private impulseFactor = 0
  private timeAccumulator = 0

  mount(scene: Phaser.Scene): void {
    this.destroy()
    this.scene = scene
    this.currentMode = 'movement'
    this.timeAccumulator = 0
    this.impulseFactor = 0

    const renderer = (scene as unknown as { renderer?: unknown }).renderer
    const camera = scene.cameras?.main
    const filterList = (camera as unknown as { filters?: { internal?: { add: (filter: unknown) => void } } })
      ?.filters?.internal

    if (!renderer || !filterList) {
      return
    }

    registerGlitchFilter(renderer)
    const filter = new GlitchFilterController(camera)
    this.filter = filter
    filterList.add(filter)
  }

  setMode(mode: InputMode): void {
    if (this.currentMode === mode) return
    this.currentMode = mode

    if (mode === 'command') {
      this.activate()
    } else {
      this.deactivate()
    }
  }

  update(delta: number): void {
    if (!this.filter || !this.filter.active) return
    this.timeAccumulator += delta * 0.001
    this.filter.time = this.timeAccumulator

    this.applyFilterParameters()
  }

  private applyFilterParameters(): void {
    if (!this.filter) return
    const section = resolveGlitchTimeSection(this.timeAccumulator)
    const horizontalShiftScale = resolveHorizontalShiftScale()
    const horizontalShiftImpulseMultiplier =
      1.0 + (DEFAULT_GLITCH_IMPULSE_HORIZONTAL_SHIFT_MULTIPLIER - 1.0) * this.impulseFactor

    const scaledPowerMax = section.power.max * horizontalShiftScale * horizontalShiftImpulseMultiplier
    const scaledPowerMin = Math.min(section.power.min * Math.min(1.0, horizontalShiftScale), scaledPowerMax)

    this.filter.shakePowerMin = scaledPowerMin
    this.filter.shakePowerMax = scaledPowerMax
    this.filter.shakeBlockSizeMin = section.blockSize.min
    this.filter.shakeBlockSizeMax = section.blockSize.max

    const colorRateMultiplier = 1.0 + (DEFAULT_GLITCH_IMPULSE_COLOR_RATE_MULTIPLIER - 1.0) * this.impulseFactor
    this.filter.shakeColorRate = DEFAULT_GLITCH_SHAKE_COLOR_RATE * colorRateMultiplier
  }

  private startImpulseTween(durationMs: number): void {
    this.impulseTween?.stop()
    this.impulseFactor = 1.0
    this.applyFilterParameters()

    if (this.scene?.tweens?.add) {
      this.impulseTween = this.scene.tweens.add({
        targets: this,
        impulseFactor: 0,
        duration: durationMs,
        ease: 'Cubic.easeOut',
        onUpdate: () => {
          this.applyFilterParameters()
        },
      })
    } else {
      this.impulseFactor = 0
      this.applyFilterParameters()
    }
  }

  private activate(): void {
    if (!this.filter) return
    this.filter.active = true
    this.filter.shakePower = 1.0
    this.fadeTween?.stop()
    this.startImpulseTween(DEFAULT_GLITCH_IMPULSE_START_DURATION_MS)
  }

  private deactivate(): void {
    if (!this.filter) return
    this.fadeTween?.stop()
    this.startImpulseTween(DEFAULT_GLITCH_IMPULSE_END_DURATION_MS)

    if (this.scene?.tweens?.add) {
      this.fadeTween = this.scene.tweens.add({
        targets: this.filter,
        shakePower: 0,
        duration: DEFAULT_GLITCH_IMPULSE_END_DURATION_MS,
        ease: 'Linear',
        onComplete: () => {
          if (this.filter && this.currentMode === 'movement') {
            this.filter.active = false
            this.impulseFactor = 0
          }
        },
      })
    } else {
      this.filter.shakePower = 0
      this.filter.active = false
    }
  }

  getFilter(): GlitchFilterController | undefined {
    return this.filter
  }

  isActive(): boolean {
    return this.filter?.active ?? false
  }

  getShakePower(): number {
    return this.filter?.shakePower ?? 0
  }

  getShakePowerMax(): number {
    return this.filter?.shakePowerMax ?? 0
  }

  getImpulseFactor(): number {
    return this.impulseFactor
  }

  getShakeColorRate(): number {
    return this.filter?.shakeColorRate ?? 0
  }

  getShakeBlockSizeMax(): number {
    return this.filter?.shakeBlockSizeMax ?? 0
  }

  destroy(): void {
    this.fadeTween?.stop()
    this.fadeTween = undefined
    this.impulseTween?.stop()
    this.impulseTween = undefined
    this.impulseFactor = 0

    if (this.filter && this.scene?.cameras?.main) {
      const filterList = (this.scene.cameras.main as unknown as {
        filters?: { internal?: { remove: (filter: unknown) => void } }
      })?.filters?.internal
      filterList?.remove(this.filter)
    }

    this.filter = undefined
    this.scene = undefined
    this.currentMode = 'movement'
    this.timeAccumulator = 0
  }
}
