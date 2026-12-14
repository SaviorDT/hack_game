import { describe, expect, it, vi } from 'vitest'
import { ARENA_IDS } from '../content/arena.ts'
import { BGM_KEY, BGM_VOLUME_SCALE, BackgroundMusicView, roomHasBgm } from './BackgroundMusicView.ts'

function fakeScene() {
  const music = {
    isPlaying: false,
    isPaused: false,
    play: vi.fn(function (this: { isPlaying: boolean }) { this.isPlaying = true }),
    pause: vi.fn(function (this: { isPlaying: boolean; isPaused: boolean }) { this.isPlaying = false; this.isPaused = true }),
    resume: vi.fn(function (this: { isPlaying: boolean; isPaused: boolean }) { this.isPlaying = true; this.isPaused = false }),
    stop: vi.fn(),
    destroy: vi.fn(),
    setVolume: vi.fn(),
  }
  const scene = {
    load: { audio: vi.fn() },
    sound: { add: vi.fn(() => music) },
    cache: { audio: { exists: vi.fn(() => true) } },
  }
  return { scene: scene as never, music, raw: scene }
}

const settings = (muted = false, volume = 1) => ({ isMuted: () => muted, getMasterVolume: () => volume })

describe('roomHasBgm', () => {
  it('is silent in the arena and plays elsewhere', () => {
    expect(roomHasBgm(ARENA_IDS.room)).toBe(false)
    expect(roomHasBgm('tutorial1')).toBe(true)
    expect(roomHasBgm(null)).toBe(false)
  })
})

describe('BackgroundMusicView', () => {
  it('preloads and adds a looping track', () => {
    const { scene, raw } = fakeScene()
    const view = new BackgroundMusicView(settings())
    view.preload(scene)
    view.mount(scene)
    expect(raw.load.audio).toHaveBeenCalledWith(BGM_KEY, expect.any(String))
    expect(raw.sound.add).toHaveBeenCalledWith(BGM_KEY, { loop: true })
  })

  it('plays in normal rooms, pauses in the arena and resumes after', () => {
    const { scene, music } = fakeScene()
    const view = new BackgroundMusicView(settings(false, 0.5))
    view.mount(scene)
    view.update('tutorial1')
    expect(music.play).toHaveBeenCalledTimes(1)
    expect(music.setVolume).toHaveBeenCalledWith(0.5 * BGM_VOLUME_SCALE)
    view.update(ARENA_IDS.room)
    expect(music.pause).toHaveBeenCalledTimes(1)
    view.update('tutorial1')
    expect(music.resume).toHaveBeenCalledTimes(1)
  })

  it('stays silent when sound is muted and stops on destroy', () => {
    const { scene, music } = fakeScene()
    const view = new BackgroundMusicView(settings(true))
    view.mount(scene)
    view.update('tutorial1')
    expect(music.play).not.toHaveBeenCalled()
    view.destroy()
    expect(music.stop).toHaveBeenCalled()
  })

  it('pauses while the game is paused and resumes after', () => {
    const { scene, music } = fakeScene()
    const view = new BackgroundMusicView(settings())
    view.mount(scene)
    view.update('tutorial1')
    view.setSuspended(true)
    expect(music.pause).toHaveBeenCalledTimes(1)
    view.update('tutorial1')
    expect(music.resume).not.toHaveBeenCalled()
    view.setSuspended(false)
    expect(music.resume).toHaveBeenCalledTimes(1)
  })
})
