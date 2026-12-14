import type Phaser from 'phaser'
import type { WorldState } from '../domain/WorldState.ts'
import { BossIntroView, type BossDisplay } from '../presentation/BossIntroView.ts'
import { BOSS_INTRO_DELAY_MS, findIntroBoss } from '../presentation/bossIntroTimeline.ts'

export interface BossIntroSequenceDeps {
  readonly scene: Phaser.Scene
  /** Makes the Boss dormant (hidden, not in play) or brings it into play, through the session. */
  readonly setDormant: (objectId: string, dormant: boolean) => void
  readonly bossDisplay: (objectId: string) => BossDisplay
  readonly mainCamera: () => Phaser.Cameras.Scene2D.Camera | undefined
  readonly glitch: (strength: number) => void
  /** Called as the intro starts, to end Command Mode (and cue the music). */
  readonly onIntroStart?: () => void
}

/**
 * Walking into a Boss's Room: the Boss is made dormant as the room scroll starts. Once the scroll ends the game runs
 * for `BOSS_INTRO_DELAY_MS` with the Boss still dormant, then the Boss Intro plays (the game stands still) and the
 * Boss is brought into play when it ends. Leaving the room or a Room Reset before then calls it off.
 */
export class BossIntroSequence {
  private bossId: string | undefined
  private delayMs: number | undefined
  private intro: BossIntroView | undefined
  private readonly deps: BossIntroSequenceDeps

  constructor(deps: BossIntroSequenceDeps) {
    this.deps = deps
  }

  /** A room scroll from `fromRoomId` has started; makes the room's Boss dormant if the player walked in on it. */
  onRoomScrollStarted(state: WorldState, fromRoomId: string): void {
    const boss = findIntroBoss(state, fromRoomId)
    if (!boss) return
    this.bossId = boss.id
    this.delayMs = undefined
    this.deps.setDormant(boss.id, true)
    BossIntroView.hideBoss(this.deps.bossDisplay(boss.id))
  }

  /** The room scroll has ended: the delay before the intro starts counting. */
  onRoomScrollEnded(): void {
    if (this.bossId && !this.intro) this.delayMs = BOSS_INTRO_DELAY_MS
  }

  /** True while the intro plays, when the game must stand still. */
  isPlaying(): boolean {
    return this.intro !== undefined
  }

  /** Advances the delay or the intro by `deltaMs` (real time); true while the game must stand still. */
  update(deltaMs: number): boolean {
    if (this.intro) {
      if (!this.intro.update(deltaMs)) return true
      this.wake()
      return false
    }
    if (this.delayMs === undefined) return false
    this.delayMs -= deltaMs
    if (this.delayMs > 0) return false
    this.startIntro()
    // The frame the intro starts on still runs, so every view catches up with the Command Input it closed (glitch,
    // music, `acc` preview, poses); the game stands still from the next frame.
    return false
  }

  /** Calls the sequence off (the player left the room, or before a Room Reset), bringing the Boss back into play. */
  cancel(): void {
    this.intro?.finish()
    this.wake()
  }

  private startIntro(): void {
    this.delayMs = undefined
    const mainCamera = this.deps.mainCamera()
    if (!this.bossId || !mainCamera) {
      this.wake()
      return
    }
    this.deps.onIntroStart?.()
    this.intro = new BossIntroView()
    this.intro.start(this.deps.scene, {
      boss: this.deps.bossDisplay(this.bossId),
      mainCamera,
      glitch: this.deps.glitch,
    })
  }

  private wake(): void {
    if (this.bossId) this.deps.setDormant(this.bossId, false)
    this.bossId = undefined
    this.delayMs = undefined
    this.intro = undefined
  }
}
