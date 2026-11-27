import type Phaser from 'phaser'

/**
 * Creates a dedicated UI camera overlaid on the main world camera.
 * The UI camera does not clear the background, allowing the world to render beneath it.
 */
export function createUiCamera(scene: Phaser.Scene): Phaser.Cameras.Scene2D.Camera | undefined {
  if (!scene.cameras?.add) return undefined
  const width = scene.scale?.width ?? 1920
  const height = scene.scale?.height ?? 1080
  return scene.cameras.add(0, 0, width, height)
}

/**
 * Recursively clears a camera's ignore bit from all children within a container.
 */
export function clearChildCameraFilter(
  container: Phaser.GameObjects.Container,
  cameraId: number,
): void {
  if (!container || !Array.isArray(container.list)) return
  for (const child of container.list) {
    if (!child) continue
    child.cameraFilter &= ~cameraId
    if (Array.isArray((child as Phaser.GameObjects.Container).list)) {
      clearChildCameraFilter(child as Phaser.GameObjects.Container, cameraId)
    }
  }
}

/**
 * Sets camera filters so main camera renders only world objects (subject to post-fx shaders),
 * while UI camera renders registered UI containers and overlays (unaffected by glitch shader).
 */
export function isolateCameraLayers(
  mainCamera: Phaser.Cameras.Scene2D.Camera | undefined,
  uiCamera: Phaser.Cameras.Scene2D.Camera | undefined,
  topLevelChildren: readonly Phaser.GameObjects.GameObject[],
  uiElements: readonly (Phaser.GameObjects.GameObject | undefined)[],
): void {
  if (!mainCamera || !uiCamera) return

  const validUiElements = new Set(uiElements.filter((c): c is Phaser.GameObjects.GameObject => Boolean(c)))

  for (const child of topLevelChildren) {
    if (!child) continue
    if (validUiElements.has(child)) {
      mainCamera.ignore(child)
      child.cameraFilter &= ~uiCamera.id
      if (Array.isArray((child as Phaser.GameObjects.Container).list)) {
        clearChildCameraFilter(child as Phaser.GameObjects.Container, uiCamera.id)
      }
    } else {
      uiCamera.ignore(child)
      child.cameraFilter &= ~mainCamera.id
    }
  }
}

/**
 * Handles newly added top-level GameObjects, ensuring world objects are ignored by UI camera
 * and UI/overlay elements are ignored by main camera.
 */
export function handleTopLevelChildAdded(
  mainCamera: Phaser.Cameras.Scene2D.Camera | undefined,
  uiCamera: Phaser.Cameras.Scene2D.Camera | undefined,
  child: Phaser.GameObjects.GameObject,
  uiElements: readonly (Phaser.GameObjects.GameObject | undefined)[],
): void {
  if (!mainCamera || !uiCamera || !child) return
  const validUiElements = new Set(uiElements.filter((c): c is Phaser.GameObjects.GameObject => Boolean(c)))

  if (validUiElements.has(child)) {
    mainCamera.ignore(child)
    child.cameraFilter &= ~uiCamera.id
    if (Array.isArray((child as Phaser.GameObjects.Container).list)) {
      clearChildCameraFilter(child as Phaser.GameObjects.Container, uiCamera.id)
    }
  } else if (!child.parentContainer) {
    uiCamera.ignore(child)
    child.cameraFilter &= ~mainCamera.id
  }
}
