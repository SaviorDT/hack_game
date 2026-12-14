import type Phaser from 'phaser'
import bgmUrl from '../../assets/game/audio/cyberpunk-moonlight-sonata.mp3'
import { ARENA_IDS } from '../content/arena.ts'
import { gameSoundEngine } from './SoundEngine.ts'

/** Phaser cache key of the main-game background music (the track is already a seamless loop). */
export const BGM_KEY = 'bgm-main'
/** Background music loudness relative to the sound-effect master volume. Tunable. */
export const BGM_VOLUME_SCALE = 0.35

/** Rooms that play without background music. */
const SILENT_ROOM_IDS: ReadonlySet<string> = new Set([ARENA_IDS.room])

/** Whether the background music plays while `roomId` is on screen. */
export function roomHasBgm(roomId: string | null | undefined): boolean {
  return roomId != null && !SILENT_ROOM_IDS.has(roomId)
}

interface AudioSettings {
  isMuted(): boolean
  getMasterVolume(): number
}

/**
 * Loops the main-game background music in every room except the silent ones (the arena), following the sound
 * setting and master volume. Only the game scene uses it: menus and editors have no music.
 */
export class BackgroundMusicView {
  private music: Phaser.Sound.BaseSound | undefined
  private readonly settings: AudioSettings
  private suspended = false
  private roomId: string | null | undefined

  constructor(settings: AudioSettings = gameSoundEngine) {
    this.settings = settings
  }

  preload(scene: Phaser.Scene): void {
    scene.load?.audio?.(BGM_KEY, bgmUrl)
  }

  mount(scene: Phaser.Scene): void {
    this.destroy()
    if (!scene.sound?.add || !scene.cache?.audio?.exists?.(BGM_KEY)) return
    this.music = scene.sound.add(BGM_KEY, { loop: true })
  }

  /** Pauses the music while the game is paused (or resumes it), keeping its place in the track. */
  setSuspended(suspended: boolean): void {
    this.suspended = suspended
    this.update(this.roomId)
  }

  update(roomId: string | null | undefined): void {
    this.roomId = roomId
    const music = this.music
    if (!music) return
    const volume = this.settings.isMuted() ? 0 : this.settings.getMasterVolume() * BGM_VOLUME_SCALE
    const shouldPlay = !this.suspended && roomHasBgm(roomId) && volume > 0
      ; (music as Phaser.Sound.WebAudioSound).setVolume?.(volume)
    if (shouldPlay && !music.isPlaying) {
      if (music.isPaused) music.resume()
      else music.play()
    } else if (!shouldPlay && music.isPlaying) {
      music.pause()
    }
  }

  destroy(): void {
    this.music?.stop()
    this.music?.destroy()
    this.music = undefined
    this.suspended = false
  }
}
