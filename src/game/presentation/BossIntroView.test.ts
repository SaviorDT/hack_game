import type Phaser from 'phaser'
import { describe, expect, it, vi } from 'vitest'
import { BossIntroView } from './BossIntroView.ts'
import { BOSS_INTRO_GLITCHES, BOSS_INTRO_TITLE, bossIntroDurationMs, glitchMidpointMs } from './bossIntroTimeline.ts'

function chainable() {
  const object: Record<string, ReturnType<typeof vi.fn>> & { width: number } = { width: 200 } as never
  for (const method of [
    'fillStyle',
    'fillRect',
    'setOrigin',
    'setX',
    'setText',
    'setLetterSpacing',
    'setScrollFactor',
    'setDepth',
    'destroy',
  ]) {
    object[method] = vi.fn(() => object)
  }
  return object
}

function setup() {
  const created: ReturnType<typeof chainable>[] = []
  const make = () => {
    const object = chainable()
    created.push(object)
    return object
  }
  const scene = { add: { graphics: vi.fn(make), text: vi.fn(make) }, scale: { width: 1920 } } as unknown as Phaser.Scene
  const sprite = { setVisible: vi.fn(), setTint: vi.fn(), setTintMode: vi.fn(), clearTint: vi.fn() }
  const label = { setVisible: vi.fn() }
  const mainCamera = { shake: vi.fn() }
  const glitch = vi.fn()
  const sound = { play: vi.fn() }
  const view = new BossIntroView(sound)
  view.start(scene, {
    boss: { sprite: sprite as unknown as Phaser.GameObjects.Image, label: label as unknown as Phaser.GameObjects.Text },
    mainCamera: mainCamera as unknown as Phaser.Cameras.Scene2D.Camera,
    glitch,
  })
  return { view, created, sprite, label, mainCamera, glitch, sound }
}

describe('BossIntroView', () => {
  it('pops the letterbox in at once, fixed to the screen, hides the Boss and sounds the alarm', () => {
    const { view, created, sprite, label, sound } = setup()
    expect(view.getObjects().length).toBeGreaterThan(0)
    for (const object of created) expect(object.setScrollFactor).toHaveBeenCalledWith(0)
    expect(sprite.setVisible).toHaveBeenLastCalledWith(false)
    expect(label.setVisible).toHaveBeenLastCalledWith(false)
    expect(sound.play).toHaveBeenCalledWith('bossAlarm')
  })

  it('shakes the camera once per title letter', () => {
    const { view, mainCamera } = setup()
    for (let at = 0; at < BOSS_INTRO_GLITCHES[0].atMs; at += 16) view.update(16)
    expect(mainCamera.shake).toHaveBeenCalledTimes(BOSS_INTRO_TITLE.length)
  })

  it('glitches three times, the last hardest, changing the Boss and the letterbox in the middle of each glitch', () => {
    const { view, glitch, sprite, label, created } = setup()
    let now = 0
    const advanceTo = (at: number) => {
      view.update(at - now)
      now = at
    }
    const [first, second, big] = BOSS_INTRO_GLITCHES.map(glitchMidpointMs)

    advanceTo(first)
    expect(sprite.setTint).not.toHaveBeenCalled()
    expect(sprite.setVisible).toHaveBeenLastCalledWith(false)

    advanceTo(second)
    expect(sprite.setTint).toHaveBeenCalled()
    expect(sprite.setVisible).toHaveBeenLastCalledWith(true)
    expect(label.setVisible).toHaveBeenLastCalledWith(false)

    advanceTo(big - 1)
    expect(sprite.clearTint).not.toHaveBeenCalled()
    expect(view.getObjects().length).toBeGreaterThan(0)
    advanceTo(big)
    expect(sprite.clearTint).toHaveBeenCalled()
    expect(label.setVisible).toHaveBeenLastCalledWith(true)
    expect(view.getObjects()).toHaveLength(0)
    for (const object of created) expect(object.destroy).toHaveBeenCalled()

    const strengths = glitch.mock.calls.map(([strength]) => strength as number)
    expect(strengths).toHaveLength(3)
    expect(strengths[2]).toBeGreaterThan(Math.max(strengths[0], strengths[1]))
  })

  it('ends after the intro, removing the letterbox', () => {
    const { view, created } = setup()
    expect(view.update(bossIntroDurationMs() - 1)).toBe(false)
    expect(view.update(1)).toBe(true)
    for (const object of created) expect(object.destroy).toHaveBeenCalled()
    expect(view.getObjects()).toHaveLength(0)
  })

  it('finish() cuts it short and shows the Boss as usual, and is safe to repeat', () => {
    const { view, sprite, label } = setup()
    view.finish()
    view.finish()
    expect(sprite.clearTint).toHaveBeenCalledTimes(1)
    expect(sprite.setVisible).toHaveBeenLastCalledWith(true)
    expect(label.setVisible).toHaveBeenLastCalledWith(true)
    expect(view.update(16)).toBe(true)
  })
})
