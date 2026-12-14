import { describe, expect, it, vi } from 'vitest'
import { ARENA_IDS } from '../content/arena.ts'
import {
  BGM_KEY,
  BGM_MELODY_KEY,
  BGM_MELODY_VOLUME_SCALE,
  BGM_VOLUME_SCALE,
  BackgroundMusicView,
  gameSceneMix,
  roomHasBgm,
  musicSwitchCue,
} from './BackgroundMusicView.ts'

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

function fakeScene(cached = true) {
  const sounds: Record<string, ReturnType<typeof fakeSound>> = { [BGM_KEY]: fakeSound(), [BGM_MELODY_KEY]: fakeSound() }
  const playOrder: string[] = []
  for (const [key, sound] of Object.entries(sounds)) sound.play.mockImplementation(() => { playOrder.push(key) })
  const scene = {
    load: { audio: vi.fn() },
    sound: { add: vi.fn((key: string) => sounds[key]) },
    cache: { audio: { exists: vi.fn(() => cached) } },
    game: { events: { on: vi.fn(), off: vi.fn() } },
  }
  return { scene: scene as never, raw: scene, full: sounds[BGM_KEY], melody: sounds[BGM_MELODY_KEY], playOrder }
}

const settings = (muted = false, volume = 1) => ({ isMuted: () => muted, getMasterVolume: () => volume })
const lastVolume = (sound: ReturnType<typeof fakeSound>) => sound.setVolume.mock.calls.at(-1)?.[0]

describe('roomHasBgm', () => {
  it('is silent in the arena and plays elsewhere', () => {
    expect(roomHasBgm(ARENA_IDS.room)).toBe(false)
    expect(roomHasBgm('tutorial1')).toBe(true)
    expect(roomHasBgm(null)).toBe(false)
  })
})

describe('gameSceneMix', () => {
  it('plays the full track in rooms, nothing in the arena and the melody under the pause menu', () => {
    expect(gameSceneMix('tutorial1', false)).toBe('full')
    expect(gameSceneMix(ARENA_IDS.room, false)).toBe('silent')
    expect(gameSceneMix('tutorial1', true)).toBe('melody')
    expect(gameSceneMix(ARENA_IDS.room, true)).toBe('melody')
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
  it('preloads both layers only when they are not cached yet', () => {
    const fresh = fakeScene(false)
    new BackgroundMusicView(settings()).preload(fresh.scene)
    expect(fresh.raw.load.audio).toHaveBeenCalledWith(BGM_KEY, expect.any(String))
    expect(fresh.raw.load.audio).toHaveBeenCalledWith(BGM_MELODY_KEY, expect.any(String))
    const cached = fakeScene(true)
    new BackgroundMusicView(settings()).preload(cached.scene)
    expect(cached.raw.load.audio).not.toHaveBeenCalled()
  })

  it('starts both looping layers together, once, the melody looping over the full track length', () => {
    const { scene, raw, full, melody, playOrder } = fakeScene()
    const view = new BackgroundMusicView(settings())
    view.mount(scene)
    expect(raw.sound.add).toHaveBeenCalledWith(BGM_KEY, expect.objectContaining({ loop: true }))
    expect(raw.sound.add).toHaveBeenCalledWith(BGM_MELODY_KEY, expect.objectContaining({ loop: true }))
    expect(playOrder).toEqual([BGM_KEY, BGM_MELODY_KEY])
    expect(melody.addMarker).toHaveBeenCalledWith(expect.objectContaining({
      start: 0,
      duration: full.totalDuration,
      config: expect.objectContaining({ loop: true }),
    }))
    expect(melody.play).toHaveBeenCalledWith(melody.addMarker.mock.calls[0][0].name)
    expect(raw.game.events.on).toHaveBeenCalledWith('step', expect.any(Function))
    view.mount(scene)
    expect(raw.sound.add).toHaveBeenCalledTimes(2)
    expect(playOrder).toHaveLength(2)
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
