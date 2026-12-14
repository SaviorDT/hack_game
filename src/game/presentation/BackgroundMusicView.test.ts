import { describe, expect, it, vi } from 'vitest'
import { ARENA_IDS } from '../content/arena.ts'
import {
  ARENA_BGM_GUITAR_SECONDS,
  arenaPlayheadForGuitarIn,
  ARENA_BGM_KEY,
  ARENA_BGM_MELODY_KEY,
  ARENA_BGM_VOLUME_SCALE,
  BGM_KEY,
  BGM_MELODY_KEY,
  BGM_MELODY_VOLUME_SCALE,
  BGM_VOLUME_SCALE,
  BackgroundMusicView,
  gameSceneMix,
  musicSwitchCue,
  themeAfterRoom,
} from './BackgroundMusicView.ts'

const ALL_KEYS = [BGM_KEY, BGM_MELODY_KEY, ARENA_BGM_KEY, ARENA_BGM_MELODY_KEY]

function fakeSound() {
  return {
    isPlaying: false,
    totalDuration: 85,
    addMarker: vi.fn(),
    play: vi.fn(function (this: { isPlaying: boolean }) { this.isPlaying = true }),
    pause: vi.fn(),
    resume: vi.fn(),
    stop: vi.fn(),
    destroy: vi.fn(),
    setVolume: vi.fn(),
  }
}

/** The `seek` passed to the `call`-th play of a fake sound (a restart passes its config as the last argument). */
function playSeek(sound: ReturnType<typeof fakeSound>, call: number): number | undefined {
  const args = sound.play.mock.calls[call] as unknown[] | undefined
  return (args?.at(-1) as { seek?: number } | undefined)?.seek
}

function fakeScene(cached = true) {
  const sounds: Record<string, ReturnType<typeof fakeSound>> = Object.fromEntries(ALL_KEYS.map((key) => [key, fakeSound()]))
  const playOrder: string[] = []
  for (const [key, sound] of Object.entries(sounds)) sound.play.mockImplementation(() => { playOrder.push(key) })
  const scene = {
    load: { audio: vi.fn() },
    sound: { add: vi.fn((key: string) => sounds[key]) },
    cache: { audio: { exists: vi.fn((_key: string) => cached) } },
    game: { events: { on: vi.fn(), off: vi.fn() } },
  }
  return {
    scene: scene as never,
    raw: scene,
    full: sounds[BGM_KEY],
    melody: sounds[BGM_MELODY_KEY],
    arenaFull: sounds[ARENA_BGM_KEY],
    arenaMelody: sounds[ARENA_BGM_MELODY_KEY],
    playOrder,
  }
}

const settings = (muted = false, volume = 1) => ({ isMuted: () => muted, getMasterVolume: () => volume })
const lastVolume = (sound: ReturnType<typeof fakeSound>) => sound.setVolume.mock.calls.at(-1)?.[0]

describe('gameSceneMix', () => {
  it('plays the full track in every room, the arena included, and the melody under the pause menu', () => {
    expect(gameSceneMix('tutorial1', false)).toBe('full')
    expect(gameSceneMix(ARENA_IDS.room, false)).toBe('full')
    expect(gameSceneMix(null, false)).toBe('silent')
    expect(gameSceneMix('tutorial1', true)).toBe('melody')
    expect(gameSceneMix(ARENA_IDS.room, true)).toBe('melody')
  })

  it('is silent once the game is over, even under the pause menu', () => {
    expect(gameSceneMix('tutorial1', false, true)).toBe('silent')
    expect(gameSceneMix(ARENA_IDS.room, true, true)).toBe('silent')
  })
})

describe('themeAfterRoom', () => {
  it('turns to the arena theme in the arena and keeps whichever theme plays elsewhere', () => {
    expect(themeAfterRoom(ARENA_IDS.room, 'main')).toBe('arena')
    expect(themeAfterRoom('tutorial1', 'main')).toBe('main')
    expect(themeAfterRoom('tutorial1', 'arena')).toBe('arena')
    expect(themeAfterRoom(null, 'arena')).toBe('arena')
  })
})

describe('musicSwitchCue', () => {
  it('marks cuts into the menu melody as pauseOpen and cuts out of it as gameStart', () => {
    expect(musicSwitchCue('full', 'melody')).toBe('pauseOpen')
    expect(musicSwitchCue('silent', 'melody')).toBe('pauseOpen')
    expect(musicSwitchCue('melody', 'full')).toBe('gameStart')
    expect(musicSwitchCue('melody', 'silent')).toBe('gameStart')
  })

  it('stays quiet when the mix does not change or never touches the melody', () => {
    expect(musicSwitchCue('full', 'full')).toBeUndefined()
    expect(musicSwitchCue('melody', 'melody')).toBeUndefined()
    expect(musicSwitchCue('full', 'silent')).toBeUndefined()
    expect(musicSwitchCue('silent', 'full')).toBeUndefined()
  })
})

describe('BackgroundMusicView', () => {
  it('queues every layer not cached yet, the current theme first and each melody before its full mix', () => {
    const fresh = fakeScene(false)
    const view = new BackgroundMusicView(settings())
    view.preload(fresh.scene)
    expect(fresh.raw.load.audio.mock.calls.map(([key]) => key)).toEqual([BGM_MELODY_KEY, BGM_KEY, ARENA_BGM_MELODY_KEY, ARENA_BGM_KEY])
    fresh.raw.load.audio.mockClear()
    view.setTheme('arena')
    view.preload(fresh.scene)
    expect(fresh.raw.load.audio.mock.calls.map(([key]) => key)).toEqual([ARENA_BGM_MELODY_KEY, ARENA_BGM_KEY, BGM_MELODY_KEY, BGM_KEY])
    const cached = fakeScene(true)
    view.preload(cached.scene)
    expect(cached.raw.load.audio).not.toHaveBeenCalled()
  })

  it('starts each theme as soon as both its layers are loaded', () => {
    const { scene, raw, playOrder } = fakeScene()
    const loaded = new Set<string>([BGM_MELODY_KEY])
    raw.cache.audio.exists.mockImplementation(((key: string) => loaded.has(key)) as never)
    const view = new BackgroundMusicView(settings())
    view.mount(scene)
    expect(raw.sound.add).not.toHaveBeenCalled()
    loaded.add(BGM_KEY)
    view.mount(scene)
    expect(playOrder).toEqual([BGM_KEY, BGM_MELODY_KEY])
    view.setTheme('arena')
    loaded.add(ARENA_BGM_KEY).add(ARENA_BGM_MELODY_KEY)
    view.mount(scene)
    expect(playOrder).toEqual([BGM_KEY, BGM_MELODY_KEY, ARENA_BGM_KEY, ARENA_BGM_MELODY_KEY])
    expect(raw.game.events.on).toHaveBeenCalledTimes(1)
  })

  it('starts the main theme looping layers together, once, the melody looping over the full track length', () => {
    const { scene, raw, full, melody, playOrder } = fakeScene()
    const view = new BackgroundMusicView(settings())
    view.mount(scene)
    for (const key of ALL_KEYS) expect(raw.sound.add).toHaveBeenCalledWith(key, expect.objectContaining({ loop: true }))
    expect(playOrder).toEqual([BGM_KEY, BGM_MELODY_KEY])
    expect(melody.addMarker).toHaveBeenCalledWith(expect.objectContaining({
      start: 0,
      duration: full.totalDuration,
      config: expect.objectContaining({ loop: true }),
    }))
    expect(melody.play).toHaveBeenCalledWith(melody.addMarker.mock.calls[0][0].name)
    expect(raw.game.events.on).toHaveBeenCalledWith('step', expect.any(Function))
    view.mount(scene)
    expect(raw.sound.add).toHaveBeenCalledTimes(ALL_KEYS.length)
    expect(playOrder).toHaveLength(2)
  })

  it('starts the arena theme from the top in the current mix and silences the main theme', () => {
    const { scene, full, melody, arenaFull, arenaMelody, playOrder } = fakeScene()
    const view = new BackgroundMusicView(settings(false, 0.5))
    view.setMix('full')
    view.mount(scene)
    view.setTheme('arena')
    expect(view.getTheme()).toBe('arena')
    expect(full.stop).toHaveBeenCalled()
    expect(melody.stop).toHaveBeenCalled()
    expect(playOrder).toEqual([BGM_KEY, BGM_MELODY_KEY, ARENA_BGM_KEY, ARENA_BGM_MELODY_KEY])
    expect(arenaMelody.play).toHaveBeenCalledWith(arenaMelody.addMarker.mock.calls[0][0].name)
    expect(lastVolume(arenaFull)).toBeCloseTo(0.5 * ARENA_BGM_VOLUME_SCALE)
    expect(lastVolume(full)).toBe(0)
    view.setTheme('arena')
    expect(arenaFull.play).toHaveBeenCalledTimes(1)
  })

  it('plays the theme chosen before mounting, and restarts the main theme when switched back', () => {
    const { scene, full, arenaFull, playOrder } = fakeScene()
    const view = new BackgroundMusicView(settings())
    view.setTheme('arena')
    view.mount(scene)
    expect(playOrder).toEqual([ARENA_BGM_KEY, ARENA_BGM_MELODY_KEY])
    view.setTheme('main')
    expect(arenaFull.stop).toHaveBeenCalled()
    expect(full.play).toHaveBeenCalledTimes(1)
  })

  it('restarts the current theme from its restart point, both layers in step, in the current mix', () => {
    const { scene, full, melody, arenaFull, playOrder } = fakeScene()
    const view = new BackgroundMusicView(settings(false, 0.5))
    view.setMix('melody')
    view.mount(scene)
    view.restart()
    expect(full.stop).toHaveBeenCalled()
    expect(melody.stop).toHaveBeenCalled()
    expect(playOrder).toEqual([BGM_KEY, BGM_MELODY_KEY, BGM_KEY, BGM_MELODY_KEY])
    const fullSeek = playSeek(full, 1)
    expect(fullSeek).toBeGreaterThan(0)
    expect(fullSeek).toBeLessThan(full.totalDuration)
    expect(melody.play).toHaveBeenLastCalledWith(melody.addMarker.mock.calls[0][0].name, { seek: fullSeek })
    expect(lastVolume(melody)).toBeCloseTo(0.5 * BGM_MELODY_VOLUME_SCALE)
    expect(arenaFull.play).not.toHaveBeenCalled()
  })

  it('restarts the arena theme from its own restart point', () => {
    const { scene, full, arenaFull, arenaMelody } = fakeScene()
    const view = new BackgroundMusicView(settings())
    view.mount(scene)
    view.setTheme('arena')
    view.restart()
    expect(arenaFull.play).toHaveBeenCalledTimes(2)
    expect(arenaFull.play.mock.calls[0]).toEqual([])
    const arenaSeek = playSeek(arenaFull, 1)
    expect(arenaSeek).toBeGreaterThan(0)
    expect(arenaMelody.play).toHaveBeenLastCalledWith(arenaMelody.addMarker.mock.calls[0][0].name, { seek: arenaSeek })
    expect(full.play).toHaveBeenCalledTimes(1)
  })

  it('cues the arena theme so its guitar comes in after the lead-in, both layers in step', () => {
    const { scene, arenaFull, arenaMelody } = fakeScene()
    const view = new BackgroundMusicView(settings())
    view.mount(scene)
    view.setTheme('arena')
    view.cueArenaGuitarIn(3000)
    expect(arenaFull.stop).toHaveBeenCalled()
    const seek = playSeek(arenaFull, 1)
    expect(seek).toBeCloseTo(arenaPlayheadForGuitarIn(3000))
    expect(seek! + 3).toBeCloseTo(ARENA_BGM_GUITAR_SECONDS)
    expect(arenaMelody.play).toHaveBeenLastCalledWith(arenaMelody.addMarker.mock.calls[0][0].name, { seek })
  })

  it('leaves the main theme alone when cued for the arena guitar', () => {
    const { scene, full } = fakeScene()
    const view = new BackgroundMusicView(settings())
    view.mount(scene)
    view.cueArenaGuitarIn(3000)
    expect(full.stop).not.toHaveBeenCalled()
    expect(full.play).toHaveBeenCalledTimes(1)
  })

  it('never puts the arena playhead before the start of the track', () => {
    expect(arenaPlayheadForGuitarIn(ARENA_BGM_GUITAR_SECONDS * 1000 + 5000)).toBe(0)
    expect(arenaPlayheadForGuitarIn(0)).toBeCloseTo(ARENA_BGM_GUITAR_SECONDS)
  })

  it('does not start until both layers are loaded', () => {
    const { scene, raw } = fakeScene(false)
    new BackgroundMusicView(settings()).mount(scene)
    expect(raw.sound.add).not.toHaveBeenCalled()
  })

  it('cuts between the full track and the melody at once, without pausing or restarting', () => {
    const { scene, full, melody } = fakeScene()
    const view = new BackgroundMusicView(settings(false, 0.5))
    view.setMix('full')
    view.mount(scene)
    expect(lastVolume(full)).toBeCloseTo(0.5 * BGM_VOLUME_SCALE)
    expect(lastVolume(melody)).toBe(0)
    view.setMix('melody')
    expect(lastVolume(full)).toBe(0)
    expect(lastVolume(melody)).toBeCloseTo(0.5 * BGM_MELODY_VOLUME_SCALE)
    view.setMix('silent')
    expect(lastVolume(full)).toBe(0)
    expect(lastVolume(melody)).toBe(0)
    for (const sound of [full, melody]) {
      expect(sound.play).toHaveBeenCalledTimes(1)
      expect(sound.pause).not.toHaveBeenCalled()
      expect(sound.stop).not.toHaveBeenCalled()
    }
  })

  it('follows volume changes on every step', () => {
    let volume = 1
    const { scene, full } = fakeScene()
    const view = new BackgroundMusicView({ isMuted: () => false, getMasterVolume: () => volume })
    view.setMix('full')
    view.mount(scene)
    volume = 0.2
    view.tick()
    expect(lastVolume(full)).toBeCloseTo(0.2 * BGM_VOLUME_SCALE)
  })

  it('is inaudible while sound is muted and stops both layers on destroy', () => {
    const { scene, raw, full, melody } = fakeScene()
    const view = new BackgroundMusicView(settings(true))
    view.setMix('full')
    view.mount(scene)
    expect(lastVolume(full)).toBe(0)
    view.destroy()
    expect(full.stop).toHaveBeenCalled()
    expect(melody.stop).toHaveBeenCalled()
    expect(raw.game.events.off).toHaveBeenCalledWith('step', expect.any(Function))
  })
})

describe('BackgroundMusicView sample-rate degrade', () => {
  it('routes every Web Audio layer through one crusher on its way to the manager destination', () => {
    const { scene, raw, full, melody, arenaFull, arenaMelody } = fakeScene()
    const gain = { connect: vi.fn(), disconnect: vi.fn() }
    const destination = {}
    Object.assign(raw.sound, { context: { createGain: () => gain, sampleRate: 48000, currentTime: 0 }, destination })
    const outputs = [full, melody, arenaFull, arenaMelody].map((sound) => {
      const node = { connect: vi.fn(), disconnect: vi.fn() }
      Object.assign(sound, { pannerNode: node })
      return node
    })
    const view = new BackgroundMusicView(settings())
    view.mount(scene)
    expect(gain.connect).toHaveBeenCalledWith(destination)
    for (const node of outputs) {
      expect(node.disconnect).toHaveBeenCalled()
      expect(node.connect).toHaveBeenCalledWith(gain)
    }
    expect(() => view.setSampleRate(8000)).not.toThrow()
    view.destroy()
    expect(gain.disconnect).toHaveBeenCalled()
  })

  it('ignores the sample rate without Web Audio', () => {
    const { scene } = fakeScene()
    const view = new BackgroundMusicView(settings())
    view.mount(scene)
    expect(() => view.setSampleRate(8000)).not.toThrow()
  })
})
