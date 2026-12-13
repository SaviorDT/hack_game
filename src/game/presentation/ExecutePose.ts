/** How long the hacker holds the execute pose after a command runs, unless input cancels it first. */
export const EXECUTE_POSE_DURATION_MS = 350

/**
 * Times the execute pose the Player Character strikes after a successful command.
 * Any player input cancels it, so it only shows while the player is idle.
 */
export class ExecutePose {
  private remainingMs = 0

  get active(): boolean {
    return this.remainingMs > 0
  }

  play(): void {
    this.remainingMs = EXECUTE_POSE_DURATION_MS
  }

  cancel(): void {
    this.remainingMs = 0
  }

  update(deltaMs: number): void {
    this.remainingMs = Math.max(0, this.remainingMs - Math.max(0, deltaMs))
  }
}
