import { describe, expect, it, vi } from 'vitest'
import type Phaser from 'phaser'
import { GAME_OVER_SHRINK_MS, PhaserGameOutcomePanel } from './PhaserGameOutcomePanel.ts'
import { createInitialWorldState } from '../content/roomWorldState.ts'

function createMockScene(withTweens = false) {
  const containers: { visible: boolean; setVisible: (v: boolean) => unknown; list: unknown[] }[] = []
  const tweenConfigs: { duration: number; scaleX?: number; scaleY?: number; onComplete?: () => void }[] = []
  const textStub = () => ({
    setOrigin() { return this },
    setInteractive() { return this },
    on() { return this },
    setText() { return this },
    setColor() { return this },
  })
  return {
    containers,
    tweenConfigs,
    scene: {
      tweens: withTweens
        ? {
            add: vi.fn((cfg: { duration: number; scaleX?: number; scaleY?: number; onComplete?: () => void }) => {
              tweenConfigs.push(cfg)
            }),
          }
        : undefined,
      add: {
        rectangle: () => ({ setStrokeStyle() { return this } }),
        text: () => textStub(),
        container: () => {
          const c = {
            visible: false,
            list: [] as unknown[],
            setDepth() { return c },
            setPosition() { return c },
            setScale() { return c },
            setVisible(v: boolean) { c.visible = v; return c },
            add() { return c },
            destroy() {},
          }
          containers.push(c)
          return c
        },
      },
    } as unknown as Phaser.Scene,
  }
}

describe('PhaserGameOutcomePanel', () => {
  it('delays showing game over panel and activating menu until showGameOver is true', () => {
    const { scene, containers } = createMockScene()
    const panel = new PhaserGameOutcomePanel(scene, vi.fn())
    const state = createInitialWorldState()
    state.outcome = 'game-over'

    panel.update(state, false)
    expect(containers[0].visible).toBe(false)
    expect(panel.menuActive).toBe(false)

    panel.update(state, true)
    expect(containers[0].visible).toBe(true)
    expect(panel.menuActive).toBe(true)
  })

  it('shrinks the Game Over panel over GAME_OVER_SHRINK_MS before invoking reset and ignores duplicate confirms', () => {
    const { scene, tweenConfigs } = createMockScene(true)
    const onChoice = vi.fn()
    const panel = new PhaserGameOutcomePanel(scene, onChoice)
    const state = createInitialWorldState()
    state.outcome = 'game-over'

    panel.update(state, true)
    expect(panel.menuActive).toBe(true)

    panel.confirmSelection()
    expect(panel.menuActive).toBe(false)
    expect(onChoice).not.toHaveBeenCalled()
    expect(tweenConfigs).toHaveLength(1)
    expect(tweenConfigs[0].duration).toBe(GAME_OVER_SHRINK_MS)
    expect(tweenConfigs[0].scaleX).toBe(0)
    expect(tweenConfigs[0].scaleY).toBe(0)

    // Duplicate confirm or update during shrink should be ignored
    panel.confirmSelection()
    panel.update(state, true)
    expect(tweenConfigs).toHaveLength(1)

    tweenConfigs[0].onComplete?.()
    expect(onChoice).toHaveBeenCalledTimes(1)
    expect(onChoice).toHaveBeenCalledWith('reset')
  })
})
