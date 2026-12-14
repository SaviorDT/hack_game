// Keyboard Lock is Chromium-only and missing from TypeScript's DOM types.
interface KeyboardLock {
  lock(keyCodes: string[]): Promise<void>
  unlock(): void
}

/**
 * While the page is in fullscreen, delivers Esc to the game instead of letting it leave fullscreen.
 * Holding Esc still leaves. Without Keyboard Lock, the browser keeps its usual Esc behaviour.
 */
export function keepEscapeInFullscreen(): void {
  const keyboard = (navigator as { keyboard?: Partial<KeyboardLock> }).keyboard

  document.addEventListener('fullscreenchange', () => {
    if (document.fullscreenElement) {
      keyboard?.lock?.(['Escape']).catch((error) => console.warn('Could not lock the Escape key.', error))
    } else {
      keyboard?.unlock?.()
    }
  })
}
