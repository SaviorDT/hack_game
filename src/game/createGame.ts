import Phaser from 'phaser'
import { TitleScene } from './scenes/TitleScene.ts'
import { PauseScene } from './scenes/PauseScene.ts'
import { GameScene } from './scenes/GameScene.ts'
import { LevelEditorScene } from './scenes/LevelEditorScene.ts'
import { SpeedEditorScene } from './scenes/SpeedEditorScene.ts'
import { BehaviorTreeEditorScene } from './scenes/BehaviorTreeEditorScene.ts'
import { MusicLoaderScene } from './scenes/MusicLoaderScene.ts'
import { SceneManager } from './scenes/SceneManager.ts'
import { keepEscapeInFullscreen } from './presentation/fullscreenEscapeLock.ts'

const SCENE_WIDTH = 1920
const SCENE_HEIGHT = 1080
const BACKGROUND_COLOR = '#101010'

export function createGame(parent: HTMLElement): Phaser.Game {
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    pixelArt: true,
    parent,
    width: SCENE_WIDTH,
    height: SCENE_HEIGHT,
    backgroundColor: BACKGROUND_COLOR,
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
      fullscreenTarget: parent,
    },
    scene: [TitleScene, GameScene, PauseScene, LevelEditorScene, SpeedEditorScene, BehaviorTreeEditorScene,
      // Last, so it never counts as the active scene ahead of a visible one.
      MusicLoaderScene],
  })

  new SceneManager(game)
  keepEscapeInFullscreen()

  return game
}
