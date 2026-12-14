import type Phaser from 'phaser'
import type { InputMode } from '../application/InputModeController.ts'
import type { AccFeedbackStage } from '../commands/accPreview.ts'
import {
  ACC_STAGE_GLITCH_IMPULSE_DURATION_MS,
  ACC_STAGE_GLITCH_IMPULSE_MULTIPLIER,
  DEFAULT_GLITCH_IMPULSE_COLOR_RATE_MULTIPLIER,
  DEFAULT_GLITCH_IMPULSE_END_DURATION_MS,
  DEFAULT_GLITCH_IMPULSE_HORIZONTAL_SHIFT_MULTIPLIER,
  DEFAULT_GLITCH_IMPULSE_START_DURATION_MS,
  DEFAULT_GLITCH_SHAKE_COLOR_RATE,
  DEFAULT_GLITCH_SHAKE_SPEED,
  RESET_GLITCH_BLOCK_SIZE_MAX,
  RESET_GLITCH_BLOCK_SIZE_MIN,
  RESET_GLITCH_COLOR_RATE,
  RESET_GLITCH_DURATION_MS,
  RESET_GLITCH_SHAKE_POWER_MAX,
  RESET_GLITCH_SHAKE_POWER_MIN,
  RESET_GLITCH_SHAKE_SPEED,
  resolveAccStageShiftMultiplier,
  resolveGlitchTimeSection,
  resolveHorizontalShiftScale,
} from './glitchShaderConstants.ts'
import {
  GlitchFilterController,
  registerGlitchFilter,
} from './GlitchFilterRenderNode.ts'

export { RESET_GLITCH_DURATION_MS }

/** Draft stages in order; moving forward to `source` or `target` plays the smaller `acc` stage impulse. */
const ACC_STAGE_ORDER: readonly AccFeedbackStage[] = ['off', 'command', 'source', 'target']

interface ImpulsePeak {
  readonly shift: number
  readonly color: number
}

const MODE_IMPULSE_PEAK: ImpulsePeak = {
  shift: DEFAULT_GLITCH_IMPULSE_HORIZONTAL_SHIFT_MULTIPLIER,
  color: DEFAULT_GLITCH_IMPULSE_COLOR_RATE_MULTIPLIER,
}
const ACC_STAGE_IMPULSE_PEAK: ImpulsePeak = {
  shift: ACC_STAGE_GLITCH_IMPULSE_MULTIPLIER,
  color: ACC_STAGE_GLITCH_IMPULSE_MULTIPLIER,
}

type CameraWithFilters = Phaser.Cameras.Scene2D.Camera & {
  filters?: { internal?: { add: (filter: unknown) => void; remove: (filter: unknown) => void } }
}

export class TimeDilationGlitchView {
  private scene?: Phaser.Scene
  private filter?: GlitchFilterController
  private uiFilter?: GlitchFilterController
  private currentMode: InputMode = 'movement'
  private fadeTween?: Phaser.Tweens.Tween
  private impulseTween?: Phaser.Tweens.Tween
  private resetGlitchTween?: Phaser.Tweens.Tween
  private impulseFactor = 0
  private resetGlitchFactor = 0
  private timeAccumulator = 0
  private stageShiftMultiplier = 1.0
  private accStage: AccFeedbackStage = 'off'
  private impulsePeak: ImpulsePeak = MODE_IMPULSE_PEAK

  mount(scene: Phaser.Scene, uiCamera?: Phaser.Cameras.Scene2D.Camera): void {
    this.destroy()
    this.scene = scene
    this.currentMode = 'movement'
    this.timeAccumulator = 0
    this.impulseFactor = 0
    this.resetGlitchFactor = 0
    this.stageShiftMultiplier = 1.0
    this.accStage = 'off'

    const renderer = (scene as unknown as { renderer?: unknown }).renderer
    if (!renderer) {
      return
    }

    this.filter = this.attachCameraFilter(renderer, scene.cameras?.main)
    this.uiFilter = this.attachCameraFilter(renderer, uiCamera)
  }

  private attachCameraFilter(
    renderer: unknown,
    camera: Phaser.Cameras.Scene2D.Camera | undefined,
  ): GlitchFilterController | undefined {
    const filterList = (camera as CameraWithFilters | undefined)?.filters?.internal
    if (!camera || !filterList) return undefined
    registerGlitchFilter(renderer)
    const controller = new GlitchFilterController(camera)
    filterList.add(controller)
    return controller
  }

  private detachCameraFilter(filter: GlitchFilterController | undefined): void {
    if (!filter) return
    const filterList = (filter.camera as CameraWithFilters | undefined)?.filters?.internal
    filterList?.remove(filter)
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

  /**
   * Scales the Command Mode horizontal shift (displacement and color split) by the `acc` draft stage, and plays the
   * smaller stage impulse when the draft moves forward to `source` (A finished) or `target` (B finished).
   */
  setAccStage(stage: AccFeedbackStage): void {
    const previous = this.accStage
    this.accStage = stage
    this.stageShiftMultiplier = resolveAccStageShiftMultiplier(stage)
    if (!this.filter?.active) return
    const advanced = ACC_STAGE_ORDER.indexOf(stage) > ACC_STAGE_ORDER.indexOf(previous)
    if (advanced && (stage === 'source' || stage === 'target')) {
      this.startImpulseTween(ACC_STAGE_GLITCH_IMPULSE_DURATION_MS, ACC_STAGE_IMPULSE_PEAK)
    } else if (stage !== previous) {
      this.applyFilterParameters()
    }
  }

  getStageShiftMultiplier(): number {
    return this.stageShiftMultiplier
  }

  /** Triggers a whole-screen (world + UI) reset glitch burst decaying over RESET_GLITCH_DURATION_MS. */
  triggerResetGlitch(): void {
    this.startResetBurst(true, 1)
  }

  /**
   * The reset glitch burst on the world camera only, starting at `strength` (0 to 1) of the full burst: what the
   * main camera draws (the room, and anything fixed to it such as the Boss Intro letterbox) tears, the UI does not.
   */
  triggerWorldGlitch(strength: number): void {
    this.startResetBurst(false, Math.min(1, Math.max(0, strength)))
  }

  private startResetBurst(includeUi: boolean, strength: number): void {
    const controllers = includeUi ? [this.filter, this.uiFilter] : [this.filter]
    if (!controllers.some(Boolean)) return
    this.fadeTween?.stop()
    this.fadeTween = undefined
    this.impulseTween?.stop()
    this.impulseTween = undefined
    this.resetGlitchTween?.stop()
    this.impulseFactor = 0
    this.resetGlitchFactor = strength

    for (const controller of controllers) {
      if (!controller) continue
      controller.active = true
      controller.shakePower = 1.0
    }
    this.applyFilterParameters()

    if (this.scene?.tweens?.add) {
      this.resetGlitchTween = this.scene.tweens.add({
        targets: this,
        resetGlitchFactor: 0,
        duration: RESET_GLITCH_DURATION_MS,
        ease: 'Cubic.easeOut',
        onUpdate: () => {
          this.applyFilterParameters()
        },
        onComplete: () => {
          this.finishResetGlitch()
        },
      })
    } else {
      this.finishResetGlitch()
    }
  }

  private finishResetGlitch(): void {
    this.resetGlitchFactor = 0
    if (this.uiFilter) {
      this.uiFilter.shakePower = 0
      this.uiFilter.active = false
    }
    if (this.filter && this.currentMode === 'movement') {
      this.filter.shakePower = 0
      this.filter.active = false
    }
    this.applyFilterParameters()
  }

  update(delta: number): void {
    const worldActive = Boolean(this.filter?.active)
    const uiActive = Boolean(this.uiFilter?.active)
    if (!worldActive && !uiActive) return

    this.timeAccumulator += delta * 0.001
    if (this.filter && worldActive) this.filter.time = this.timeAccumulator
    if (this.uiFilter && uiActive) this.uiFilter.time = this.timeAccumulator

    this.applyFilterParameters()
  }

  private applyFilterParameters(): void {
    const section = resolveGlitchTimeSection(this.timeAccumulator)
    const horizontalShiftScale = resolveHorizontalShiftScale() * this.stageShiftMultiplier
    const horizontalShiftImpulseMultiplier =
      1.0 + (this.impulsePeak.shift - 1.0) * this.impulseFactor

    const cmdPowerMax = section.power.max * horizontalShiftScale * horizontalShiftImpulseMultiplier
    const cmdPowerMin = Math.min(section.power.min * Math.min(1.0, horizontalShiftScale), cmdPowerMax)
    const colorRateMultiplier = 1.0 + (this.impulsePeak.color - 1.0) * this.impulseFactor
    const cmdColorRate = DEFAULT_GLITCH_SHAKE_COLOR_RATE * colorRateMultiplier * this.stageShiftMultiplier

    const rf = this.resetGlitchFactor
    const resetPowerMin = RESET_GLITCH_SHAKE_POWER_MIN * rf
    const resetPowerMax = RESET_GLITCH_SHAKE_POWER_MAX * rf
    const resetColorRate = RESET_GLITCH_COLOR_RATE * rf
    const resetShakeSpeed = DEFAULT_GLITCH_SHAKE_SPEED + (RESET_GLITCH_SHAKE_SPEED - DEFAULT_GLITCH_SHAKE_SPEED) * rf

    if (this.uiFilter) {
      this.uiFilter.shakePower = rf
      this.uiFilter.shakePowerMin = resetPowerMin
      this.uiFilter.shakePowerMax = resetPowerMax
      this.uiFilter.shakeBlockSizeMin = RESET_GLITCH_BLOCK_SIZE_MIN
      this.uiFilter.shakeBlockSizeMax = RESET_GLITCH_BLOCK_SIZE_MAX
      this.uiFilter.shakeColorRate = resetColorRate
      this.uiFilter.shakeSpeed = resetShakeSpeed
    }

    if (!this.filter) return

    if (rf > 0 && this.currentMode === 'movement') {
      this.filter.shakePower = rf
      this.filter.shakePowerMin = resetPowerMin
      this.filter.shakePowerMax = resetPowerMax
      this.filter.shakeBlockSizeMin = RESET_GLITCH_BLOCK_SIZE_MIN
      this.filter.shakeBlockSizeMax = RESET_GLITCH_BLOCK_SIZE_MAX
      this.filter.shakeColorRate = resetColorRate
      this.filter.shakeSpeed = resetShakeSpeed
      return
    }

    this.filter.shakePowerMin = rf > 0 ? Math.max(cmdPowerMin, resetPowerMin) : cmdPowerMin
    this.filter.shakePowerMax = rf > 0 ? Math.max(cmdPowerMax, resetPowerMax) : cmdPowerMax
    this.filter.shakeBlockSizeMin = rf > 0 ? Math.min(section.blockSize.min, RESET_GLITCH_BLOCK_SIZE_MIN) : section.blockSize.min
    this.filter.shakeBlockSizeMax = rf > 0 ? Math.min(section.blockSize.max, RESET_GLITCH_BLOCK_SIZE_MAX) : section.blockSize.max
    this.filter.shakeColorRate = rf > 0 ? Math.max(cmdColorRate, resetColorRate) : cmdColorRate
    this.filter.shakeSpeed = rf > 0 ? resetShakeSpeed : DEFAULT_GLITCH_SHAKE_SPEED
  }

  private startImpulseTween(durationMs: number, peak: ImpulsePeak = MODE_IMPULSE_PEAK): void {
    this.impulseTween?.stop()
    this.impulsePeak = peak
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
          if (this.filter && this.currentMode === 'movement' && this.resetGlitchFactor <= 0) {
            this.filter.active = false
            this.impulseFactor = 0
          }
        },
      })
    } else {
      if (this.resetGlitchFactor <= 0) {
        this.filter.shakePower = 0
        this.filter.active = false
      }
    }
  }

  getFilter(): GlitchFilterController | undefined {
    return this.filter
  }

  getUiFilter(): GlitchFilterController | undefined {
    return this.uiFilter
  }

  isActive(): boolean {
    return (this.filter?.active ?? false) || (this.uiFilter?.active ?? false)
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

  getResetGlitchFactor(): number {
    return this.resetGlitchFactor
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
    this.resetGlitchTween?.stop()
    this.resetGlitchTween = undefined
    this.impulseFactor = 0
    this.resetGlitchFactor = 0
    this.stageShiftMultiplier = 1.0
    this.accStage = 'off'
    this.impulsePeak = MODE_IMPULSE_PEAK

    this.detachCameraFilter(this.filter)
    this.detachCameraFilter(this.uiFilter)

    this.filter = undefined
    this.uiFilter = undefined
    this.scene = undefined
    this.currentMode = 'movement'
    this.timeAccumulator = 0
  }
}
