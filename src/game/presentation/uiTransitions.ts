import type Phaser from 'phaser'
import { POPUP_FADE_DURATION_MS } from './uiTheme.ts'

export const SCROLL_SPEED_MS = 27
export const GAME_OVER_SHRINK_MS = 100

export function offsetDisplayObject(
  child: Phaser.GameObjects.GameObject,
  offsetX: number,
  offsetY: number,
): void {
  const displayObject = child as Phaser.GameObjects.GameObject & {
    x?: number
    y?: number
    setPosition?: (x: number, y: number) => void
  }
  if (displayObject.x !== undefined && displayObject.y !== undefined && displayObject.setPosition) {
    displayObject.setPosition(displayObject.x + offsetX, displayObject.y + offsetY)
  }
}

export function tweenPointScale(
  scene: Phaser.Scene,
  pivot: Phaser.GameObjects.Container,
  scale: number,
  duration: number,
  ease: string,
  onComplete: () => void,
): void {
  if (scene.tweens?.add) {
    scene.tweens.add({
      targets: pivot,
      scaleX: scale,
      scaleY: scale,
      duration,
      ease,
      onComplete,
    })
  } else {
    pivot.setScale(scale)
    onComplete()
  }
}

export function shrinkContainerToPoint(
  scene: Phaser.Scene,
  container: Phaser.GameObjects.Container,
  targetX: number,
  targetY: number,
  durationMs: number,
  onComplete: () => void,
): void {
  for (const child of container.list ?? []) {
    offsetDisplayObject(child, -targetX, -targetY)
  }
  container.setPosition?.(targetX, targetY)
  tweenPointScale(scene, container, 0, durationMs, 'Quad.easeIn', onComplete)
}

export function scrollTransition(
  scene: Phaser.Scene,
  fromContainer: Phaser.GameObjects.Container,
  toContainer: Phaser.GameObjects.Container,
  onComplete: () => void,
): Phaser.Tweens.Tween | undefined {
  toContainer.setY(850).setVisible(true)
  if (scene.tweens?.add) {
    return scene.tweens.add({
      targets: [fromContainer, toContainer],
      y: '-=850',
      duration: SCROLL_SPEED_MS,
      ease: 'Linear',
      onComplete,
    })
  } else {
    toContainer.setY(0)
    fromContainer.setY(-850)
    onComplete()
    return undefined
  }
}

export function fadeOut(
  scene: Phaser.Scene,
  targets: Phaser.GameObjects.GameObject | Phaser.GameObjects.GameObject[],
  onComplete: () => void,
  durationMs = POPUP_FADE_DURATION_MS,
): Phaser.Tweens.Tween | undefined {
  if (!scene.tweens?.add) {
    onComplete()
    return undefined
  }

  return scene.tweens.add({
    targets,
    alpha: 0,
    duration: durationMs,
    ease: 'Linear',
    onComplete,
  })
}
