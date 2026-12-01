import { describe, expect, it, vi } from 'vitest'
import type Phaser from 'phaser'
import { PhaserGameOutcomePanel } from './PhaserGameOutcomePanel.ts'
import { createInitialWorldState } from '../content/roomWorldState.ts'

function createMockScene() {
  const containers: { visible: boolean; setVisible: (v: boolean) => unknown }[] = []
  const textStub = () => ({
    setOrigin() { return this },
    setInteractive() { return this },
    on() { return this },
    setText() { return this },
    setColor() { return this },
  })
  return {
    containers,
    scene: {
      add: {
        rectangle: () => ({ setStrokeStyle() { return this } }),
        text: () => textStub(),
        container: () => {
          const c = {
            visible: false,
            setDepth() { return c },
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
})
