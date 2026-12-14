import type Phaser from 'phaser'
import fullTrackUrl from '../../assets/game/audio/technovillain.mp3'
import melodyTrackUrl from '../../assets/game/audio/technovillain-melody.mp3'
import { ARENA_IDS } from '../content/arena.ts'
import { gameSoundEngine } from './SoundEngine.ts'
import type { SoundId } from './soundConstants.ts'

/** Phaser cache key of the full background-music mix, heard during play. */
export const BGM_KEY = 'bgm-main'
/** Phaser cache key of the melody-only stem of the same track, heard in menus. */
export const BGM_MELODY_KEY = 'bgm-melody'
/** Full-mix loudness relative to the sound-effect master volume. Tunable. */
export const BGM_VOLUME_SCALE = 0.35
/** Melody-stem loudness relative to the sound-effect master volume. Tunable. */
export const BGM_MELODY_VOLUME_SCALE = 0.35

/** Which layers are audible: the full mix (play), the melody alone (menus) or neither. */
export type MusicMix = 'full' | 'melody' | 'silent'

type Layer = 'full' | 'melody'
type LayerGains = Record<Layer, number>

const LAYERS: readonly Layer[] = ['full', 'melody']
const MELODY_LOOP_MARKER = 'synced-loop'
const LAYER_KEYS: Record<Layer, string> = { full: BGM_KEY, melody: BGM_MELODY_KEY }
const LAYER_URLS: Record<Layer, string> = { full: fullTrackUrl, melody: melodyTrackUrl }
const LAYER_VOLUME_SCALES: Record<Layer, number> = { full: BGM_VOLUME_SCALE, melody: BGM_MELODY_VOLUME_SCALE }
const MIX_GAINS: Record<MusicMix, LayerGains> = {
  full: { full: 1, melody: 0 },
  melody: { full: 0, melody: 1 },
  silent: { full: 0, melody: 0 },
}

/** Rooms that play without background music. */
const SILENT_ROOM_IDS: ReadonlySet<string> = new Set([ARENA_IDS.room])

/** Whether the background music plays while `roomId` is on screen. */
export function roomHasBgm(roomId: string | null | undefined): boolean {
  return roomId != null && !SILENT_ROOM_IDS.has(roomId)
}

/** The mix the game scene asks for: the melody under the pause menu, else the full track unless the room is silent. */
export function gameSceneMix(roomId: string | null | undefined, pauseMenuOpen: boolean): MusicMix {
  if (pauseMenuOpen) return 'melody'
  return roomHasBgm(roomId) ? 'full' : 'silent'
}

/**
 * The sound effect that marks a hard cut between the game music and the menu melody: `pauseOpen` into the melody,
 * `gameStart` out of it (a game started or resumed from a menu). Other mix changes are silent.
 */
export function musicSwitchCue(from: MusicMix, to: MusicMix): SoundId | undefined {
  if (from === to) return undefined
  if (to === 'melody') return 'pauseOpen'
  return from === 'melody' ? 'gameStart' : undefined
}

interface AudioSettings {
  isMuted(): boolean
  getMasterVolume(): number
}

interface StepEvents {
  on(event: string, fn: () => void): unknown
  off(event: string, fn: () => void): unknown
}

type Sound = Phaser.Sound.BaseSound & { setVolume?: (volume: number) => unknown }

/**
 * Game-wide background music: the full track and its melody-only stem loop together from the moment the first scene
 * mounts them, always in step and never paused or restarted. Scenes only choose the mix (`setMix`), which cuts
 * between the layers at once; the game's step event re-applies the sound setting and master volume. It outlives scene
 * changes.
 */
export class BackgroundMusicView {
  private sounds: Partial<Record<Layer, Sound>> = {}
  private mix: MusicMix = 'silent'
  private stepEvents: StepEvents | undefined
  private readonly settings: AudioSettings

  constructor(settings: AudioSettings = gameSoundEngine) {
    this.settings = settings
  }

  preload(scene: Phaser.Scene): void {
    for (const layer of LAYERS) {
      if (!scene.cache?.audio?.exists?.(LAYER_KEYS[layer])) scene.load?.audio?.(LAYER_KEYS[layer], LAYER_URLS[layer])
    }
  }

  /** Starts both layers in the same tick, silent until a mix is chosen. Does nothing once they are running. */
  mount(scene: Phaser.Scene): void {
    if (this.sounds.full) return
    const sound = scene.sound
    if (!sound?.add || !LAYERS.every((layer) => scene.cache?.audio?.exists?.(LAYER_KEYS[layer]))) return
    const full = sound.add(BGM_KEY, { loop: true, volume: 0 }) as Sound
    const melody = sound.add(BGM_MELODY_KEY, { loop: true, volume: 0 }) as Sound
    this.sounds = { full, melody }
    // The melody loops over exactly the full track's length, so a few samples of decoder padding can never drift it.
    melody.addMarker?.({ name: MELODY_LOOP_MARKER, start: 0, duration: full.totalDuration, config: { loop: true, volume: 0 } })
    full.play()
    melody.play(MELODY_LOOP_MARKER)
    this.applyVolumes()
    this.stepEvents = scene.game?.events as StepEvents | undefined
    this.stepEvents?.on('step', this.handleStep)
  }

  /** Switches to `mix` at once: no fade, so the cut lands exactly with any sound effect played alongside. */
  setMix(mix: MusicMix): void {
    this.mix = mix
    this.applyVolumes()
  }

  getMix(): MusicMix {
    return this.mix
  }

  /** Re-applies the sound setting and master volume, which can change while the music plays. */
  tick(): void {
    this.applyVolumes()
  }

  destroy(): void {
    this.stepEvents?.off('step', this.handleStep)
    this.stepEvents = undefined
    for (const layer of LAYERS) {
      this.sounds[layer]?.stop()
      this.sounds[layer]?.destroy()
    }
    this.sounds = {}
    this.mix = 'silent'
  }

  private readonly handleStep = (): void => {
    this.tick()
  }

  private applyVolumes(): void {
    const master = this.settings.isMuted() ? 0 : this.settings.getMasterVolume()
    const gains = MIX_GAINS[this.mix]
    for (const layer of LAYERS) {
      this.sounds[layer]?.setVolume?.(master * LAYER_VOLUME_SCALES[layer] * gains[layer])
    }
  }
}

/** The one background-music player shared by every scene. */
export const gameMusic = new BackgroundMusicView()
