import Phaser from 'phaser'
import { gameMusic } from '../presentation/BackgroundMusicView.ts'

/**
 * Downloads the background music without holding up any visible scene. It draws nothing and starts with the game,
 * and because no scene change stops it, a download in progress is never cancelled. Files load one at a time, and
 * each theme starts as soon as both its layers have arrived. A file that fails to load leaves its theme silent.
 */
export class MusicLoaderScene extends Phaser.Scene {
  constructor() {
    super({ key: 'music-loader', active: true })
  }

  preload(): void {
    this.load.maxParallelDownloads = 1
    this.load.on('filecomplete', () => gameMusic.mount(this))
    gameMusic.preload(this)
  }
}
