import type Phaser from 'phaser'
import mainFullUrl from '../../assets/game/audio/technovillain.mp3'
import mainMelodyUrl from '../../assets/game/audio/technovillain-melody.mp3'
import arenaFullUrl from '../../assets/game/audio/fight-theme01.mp3'
import arenaMelodyUrl from '../../assets/game/audio/fight-theme01-melody.mp3'
import { ARENA_IDS } from '../content/arena.ts'
import { SampleRateCrusher } from './MusicDegrade.ts'
import { gameSoundEngine } from './SoundEngine.ts'
import type { SoundId } from './soundConstants.ts'

/** Phaser cache key of the main theme's full mix, heard during play. */
export const BGM_KEY = 'bgm-main'
/** Phaser cache key of the main theme's melody-only stem, heard in menus. */
export const BGM_MELODY_KEY = 'bgm-melody'
/** Phaser cache key of the arena theme's full mix. */
export const ARENA_BGM_KEY = 'bgm-arena'
/** Phaser cache key of the arena theme's melody-only stem. */
export const ARENA_BGM_MELODY_KEY = 'bgm-arena-melody'
/** Main full-mix loudness relative to the sound-effect master volume. Tunable. */
export const BGM_VOLUME_SCALE = 0.35
/** Main melody-stem loudness relative to the sound-effect master volume. Tunable. */
export const BGM_MELODY_VOLUME_SCALE = 0.35
/** Arena full-mix loudness relative to the sound-effect master volume; the recording is hotter, so lower. Tunable. */
export const ARENA_BGM_VOLUME_SCALE = 0.24
/** Arena melody-stem loudness relative to the sound-effect master volume. Tunable. */
export const ARENA_BGM_MELODY_VOLUME_SCALE = 0.42
/** Seconds into the main theme where `restart` starts it: where its lead melody comes in. Tunable. */
export const BGM_RESTART_SECONDS = 10.55
/** Seconds into the arena theme where `restart` starts it: where its lead melody comes in after the intro. Tunable. */
export const ARENA_BGM_RESTART_SECONDS = 18.5
/**
 * Seconds into the arena theme where its main dirty guitar comes in. When the Boss Intro starts, the arena theme jumps
 * to `leadIn` before this point, so the guitar lands right as the intro ends. Tunable.
 */
export const ARENA_BGM_GUITAR_SECONDS = 18.5

/** Where to put the arena theme's playhead so its guitar comes in `leadInMs` from now (never before the start). */
export function arenaPlayheadForGuitarIn(leadInMs: number): number {
  return Math.max(0, ARENA_BGM_GUITAR_SECONDS - leadInMs / 1000)
}

/** Which layers are audible: the full mix (play), the melody alone (menus) or neither. */
export type MusicMix = 'full' | 'melody' | 'silent'
/** Which track plays: the main theme, or the arena theme from the arena on until a new game. */
export type MusicTheme = 'main' | 'arena'

type Layer = 'full' | 'melody'
type LayerGains = Record<Layer, number>
type ThemeTable<T> = Record<MusicTheme, Record<Layer, T>>

const THEMES: readonly MusicTheme[] = ['main', 'arena']
const LAYERS: readonly Layer[] = ['full', 'melody']
const LOAD_ORDER: readonly Layer[] = ['melody', 'full']
const MELODY_LOOP_MARKER = 'synced-loop'
const LAYER_KEYS: ThemeTable<string> = {
  main: { full: BGM_KEY, melody: BGM_MELODY_KEY },
  arena: { full: ARENA_BGM_KEY, melody: ARENA_BGM_MELODY_KEY },
}
const LAYER_URLS: ThemeTable<string> = {
  main: { full: mainFullUrl, melody: mainMelodyUrl },
  arena: { full: arenaFullUrl, melody: arenaMelodyUrl },
}
const LAYER_VOLUME_SCALES: ThemeTable<number> = {
  main: { full: BGM_VOLUME_SCALE, melody: BGM_MELODY_VOLUME_SCALE },
  arena: { full: ARENA_BGM_VOLUME_SCALE, melody: ARENA_BGM_MELODY_VOLUME_SCALE },
}
const RESTART_SECONDS: Record<MusicTheme, number> = {
  main: BGM_RESTART_SECONDS,
  arena: ARENA_BGM_RESTART_SECONDS,
}
const MIX_GAINS: Record<MusicMix, LayerGains> = {
  full: { full: 1, melody: 0 },
  melody: { full: 0, melody: 1 },
  silent: { full: 0, melody: 0 },
}

/**
 * The mix the game scene asks for: silence once the game is over (the Player Character's health reached 0), the
 * melody under the pause menu, else the full track while a room is on screen, except an empty room, which is silent.
 */
export function gameSceneMix(
  roomId: string | null | undefined,
  pauseMenuOpen: boolean,
  gameOver = false,
  emptyRoom = false,
): MusicMix {
  if (gameOver) return 'silent'
  if (pauseMenuOpen) return 'melody'
  return roomId != null && !emptyRoom ? 'full' : 'silent'
}

/** The theme once `roomId` is (or was saved as) the current room: the arena turns it to `arena`, which then stays. */
export function themeAfterRoom(roomId: string | null | undefined, current: MusicTheme): MusicTheme {
  return roomId === ARENA_IDS.room ? 'arena' : current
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

type Sound = Phaser.Sound.BaseSound & {
  setVolume?: (volume: number) => unknown
  /** Web Audio only: the sound's last node, wired straight to the manager's destination. */
  pannerNode?: AudioNode | null
  volumeNode?: AudioNode
}
type LayerSounds = Record<Layer, Sound>
type WebAudioManager = { context?: BaseAudioContext; destination?: AudioNode }

/**
 * Game-wide background music, in two themes of two layers each: a full track and its melody-only stem, which loop
 * together, always in step. Only the current theme's pair plays; choosing another theme (`setTheme`) stops the old
 * pair and starts the new one from its beginning. Within a theme nothing is paused: scenes choose the mix (`setMix`),
 * which cuts between the layers at once, and only `restart` takes the pair back, to its theme's restart point (where
 * the melody comes in). The game's step event re-applies the sound setting and master volume. It outlives scene changes.
 */
export class BackgroundMusicView {
  private sounds: Partial<Record<MusicTheme, LayerSounds>> = {}
  private mix: MusicMix = 'silent'
  private theme: MusicTheme = 'main'
  private stepEvents: StepEvents | undefined
  private crusher: SampleRateCrusher | undefined
  private readonly settings: AudioSettings

  constructor(settings: AudioSettings = gameSoundEngine) {
    this.settings = settings
  }

  /** Queues every layer not cached yet: the current theme first, each theme's melody (the title's mix) leading. */
  preload(scene: Phaser.Scene): void {
    for (const theme of [this.theme, ...THEMES.filter((other) => other !== this.theme)]) {
      for (const layer of LOAD_ORDER) {
        const key = LAYER_KEYS[theme][layer]
        if (!scene.cache?.audio?.exists?.(key)) scene.load?.audio?.(key, LAYER_URLS[theme][layer])
      }
    }
  }

  /**
   * Creates the layers of every theme whose two files have both arrived, starting the current theme's pair in the
   * current mix. Safe to call again as more files load: each theme is created only once.
   */
  mount(scene: Phaser.Scene): void {
    for (const theme of THEMES) this.mountTheme(scene, theme)
  }

  private mountTheme(scene: Phaser.Scene, theme: MusicTheme): void {
    const sound = scene.sound
    const loaded = LAYERS.every((layer) => scene.cache?.audio?.exists?.(LAYER_KEYS[theme][layer]))
    if (this.sounds[theme] || !sound?.add || !loaded) return
    const full = sound.add(LAYER_KEYS[theme].full, { loop: true, volume: 0 }) as Sound
    const melody = sound.add(LAYER_KEYS[theme].melody, { loop: true, volume: 0 }) as Sound
    // The melody loops over exactly the full track's length, so a few samples of decoder padding can never drift it.
    melody.addMarker?.({ name: MELODY_LOOP_MARKER, start: 0, duration: full.totalDuration, config: { loop: true, volume: 0 } })
    this.sounds[theme] = { full, melody }
    this.routeThroughCrusher(sound as unknown as WebAudioManager, { full, melody })
    if (theme === this.theme) this.startTheme()
    else this.applyVolumes()
    this.listenForSteps(scene)
  }

  private listenForSteps(scene: Phaser.Scene): void {
    if (this.stepEvents) return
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

  /** Cuts to `theme`, its pair starting from the top in the current mix. Does nothing if it already plays. */
  setTheme(theme: MusicTheme): void {
    if (theme === this.theme) return
    const previous = this.sounds[this.theme]
    previous?.full.stop()
    previous?.melody.stop()
    this.theme = theme
    this.startTheme()
  }

  getTheme(): MusicTheme {
    return this.theme
  }

  /**
   * Plays the current theme again from its restart point, where its melody comes in, in the current mix (a Room Reset,
   * or back to the title after a game over). Both layers seek to the same point, so they stay in step; their loops
   * still wrap to the very beginning.
   */
  restart(): void {
    this.playFrom(RESTART_SECONDS[this.theme])
  }

  /** Arena theme only: moves its playhead so the main guitar comes in `leadInMs` from now (the Boss Intro's end). */
  cueArenaGuitarIn(leadInMs: number): void {
    if (this.theme !== 'arena') return
    this.playFrom(arenaPlayheadForGuitarIn(leadInMs))
  }

  /** Plays the current theme's two layers from `seconds` in, in step, in the current mix. */
  private playFrom(seconds: number): void {
    const pair = this.sounds[this.theme]
    pair?.full.stop()
    pair?.melody.stop()
    this.startTheme(seconds)
  }

  /** Degrades every layer to `hz` samples a second (command mode), or plays them clean when `undefined`. */
  setSampleRate(hz: number | undefined): void {
    this.crusher?.setSampleRate(hz)
  }

  /** Re-applies the sound setting and master volume, which can change while the music plays. */
  tick(): void {
    this.applyVolumes()
  }

  destroy(): void {
    this.stepEvents?.off('step', this.handleStep)
    this.stepEvents = undefined
    for (const theme of THEMES) {
      for (const layer of LAYERS) {
        this.sounds[theme]?.[layer].stop()
        this.sounds[theme]?.[layer].destroy()
      }
    }
    this.sounds = {}
    this.crusher?.destroy()
    this.crusher = undefined
    this.mix = 'silent'
    this.theme = 'main'
  }

  private readonly handleStep = (): void => {
    this.tick()
  }

  /** Web Audio only: sends a theme's layers through the one sample-rate crusher to the manager's destination. */
  private routeThroughCrusher(manager: WebAudioManager, pair: LayerSounds): void {
    if (!manager.context || !manager.destination) return
    this.crusher ??= new SampleRateCrusher(manager.context, manager.destination)
    for (const layer of LAYERS) {
      const output = pair[layer].pannerNode ?? pair[layer].volumeNode
      if (!output) continue
      output.disconnect()
      output.connect(this.crusher.input)
    }
  }

  /** Starts the current theme's two layers in the same tick, both `seek` seconds in. */
  private startTheme(seek = 0): void {
    const pair = this.sounds[this.theme]
    if (!pair) return
    if (seek > 0) {
      pair.full.play({ seek })
      pair.melody.play(MELODY_LOOP_MARKER, { seek })
    } else {
      pair.full.play()
      pair.melody.play(MELODY_LOOP_MARKER)
    }
    this.applyVolumes()
  }

  private applyVolumes(): void {
    const master = this.settings.isMuted() ? 0 : this.settings.getMasterVolume()
    const gains = MIX_GAINS[this.mix]
    for (const theme of THEMES) {
      const themeGain = theme === this.theme ? master : 0
      for (const layer of LAYERS) {
        this.sounds[theme]?.[layer].setVolume?.(themeGain * LAYER_VOLUME_SCALES[theme][layer] * gains[layer])
      }
    }
  }
}

/** The one background-music player shared by every scene. */
export const gameMusic = new BackgroundMusicView()
