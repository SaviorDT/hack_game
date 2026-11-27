import { describe, expect, it, vi } from 'vitest'
import type Phaser from 'phaser'
import {
  clearChildCameraFilter,
  createUiCamera,
  handleTopLevelChildAdded,
  isolateCameraLayers,
} from './cameraIsolation.ts'

describe('cameraIsolation', () => {
  describe('createUiCamera', () => {
    it('creates camera with scene dimensions when available', () => {
      const mockCamera = { id: 2 }
      const mockScene = {
        scale: { width: 1280, height: 720 },
        cameras: {
          add: vi.fn(() => mockCamera),
        },
      } as unknown as Phaser.Scene

      const cam = createUiCamera(mockScene)
      expect(mockScene.cameras.add).toHaveBeenCalledWith(0, 0, 1280, 720)
      expect(cam).toBe(mockCamera)
    })

    it('falls back to 1920x1080 when scale is missing', () => {
      const mockCamera = { id: 2 }
      const mockScene = {
        cameras: {
          add: vi.fn(() => mockCamera),
        },
      } as unknown as Phaser.Scene

      const cam = createUiCamera(mockScene)
      expect(mockScene.cameras.add).toHaveBeenCalledWith(0, 0, 1920, 1080)
      expect(cam).toBe(mockCamera)
    })

    it('returns undefined if cameras.add is missing', () => {
      const mockScene = {} as unknown as Phaser.Scene
      expect(createUiCamera(mockScene)).toBeUndefined()
    })
  })

  describe('clearChildCameraFilter', () => {
    it('clears camera bit from children and nested containers', () => {
      const child1 = { cameraFilter: 0b11 }
      const nestedChild = { cameraFilter: 0b11 }
      const nestedContainer = {
        cameraFilter: 0b11,
        list: [nestedChild],
      }
      const rootContainer = {
        cameraFilter: 0b11,
        list: [child1, nestedContainer],
      } as unknown as Phaser.GameObjects.Container

      clearChildCameraFilter(rootContainer, 0b10)

      expect(child1.cameraFilter).toBe(0b01)
      expect(nestedContainer.cameraFilter).toBe(0b01)
      expect(nestedChild.cameraFilter).toBe(0b01)
    })

    it('handles empty or malformed container safely', () => {
      expect(() => clearChildCameraFilter({} as Phaser.GameObjects.Container, 2)).not.toThrow()
    })
  })

  describe('isolateCameraLayers', () => {
    function createMockCamera(id: number) {
      return {
        id,
        ignore: vi.fn((obj: { cameraFilter: number }) => {
          obj.cameraFilter |= id
        }),
      } as unknown as Phaser.Cameras.Scene2D.Camera
    }

    it('separates world objects to mainCamera and UI containers to uiCamera', () => {
      const mainCamera = createMockCamera(1)
      const uiCamera = createMockCamera(2)

      const worldObject1 = { cameraFilter: 0 } as Phaser.GameObjects.GameObject
      const worldObject2 = { cameraFilter: 0 } as Phaser.GameObjects.GameObject
      const uiChild = { cameraFilter: 2 }
      const uiContainer = {
        cameraFilter: 0,
        list: [uiChild],
      } as unknown as Phaser.GameObjects.Container

      isolateCameraLayers(
        mainCamera,
        uiCamera,
        [worldObject1, worldObject2, uiContainer],
        [uiContainer],
      )

      // Main camera should ignore UI container
      expect(mainCamera.ignore).toHaveBeenCalledWith(uiContainer)
      expect(mainCamera.ignore).not.toHaveBeenCalledWith(worldObject1)
      expect(mainCamera.ignore).not.toHaveBeenCalledWith(worldObject2)

      // UI camera should ignore world objects
      expect(uiCamera.ignore).toHaveBeenCalledWith(worldObject1)
      expect(uiCamera.ignore).toHaveBeenCalledWith(worldObject2)
      expect(uiCamera.ignore).not.toHaveBeenCalledWith(uiContainer)

      // UI container and its children must not have uiCamera.id bit
      expect((uiContainer.cameraFilter & 2)).toBe(0)
      expect((uiChild.cameraFilter & 2)).toBe(0)

      // World objects must have uiCamera.id bit and not mainCamera.id bit
      expect((worldObject1.cameraFilter & 2)).toBe(2)
      expect((worldObject1.cameraFilter & 1)).toBe(0)
    })

    it('separates loose overlay GameObjects (Graphics, Text) to uiCamera and ignores on mainCamera', () => {
      const mainCamera = createMockCamera(1)
      const uiCamera = createMockCamera(2)

      const worldSprite = { cameraFilter: 0 } as Phaser.GameObjects.GameObject
      const healthBars = { cameraFilter: 0 } as Phaser.GameObjects.GameObject
      const nameLabel = { cameraFilter: 2 } as Phaser.GameObjects.GameObject

      isolateCameraLayers(
        mainCamera,
        uiCamera,
        [worldSprite, healthBars, nameLabel],
        [healthBars, nameLabel],
      )

      expect(mainCamera.ignore).toHaveBeenCalledWith(healthBars)
      expect(mainCamera.ignore).toHaveBeenCalledWith(nameLabel)
      expect(mainCamera.ignore).not.toHaveBeenCalledWith(worldSprite)

      expect(uiCamera.ignore).toHaveBeenCalledWith(worldSprite)
      expect(uiCamera.ignore).not.toHaveBeenCalledWith(healthBars)
      expect(uiCamera.ignore).not.toHaveBeenCalledWith(nameLabel)

      expect(healthBars.cameraFilter & 2).toBe(0)
      expect(nameLabel.cameraFilter & 2).toBe(0)
      expect(worldSprite.cameraFilter & 2).toBe(2)
    })

    it('no-ops if mainCamera or uiCamera is missing', () => {
      const mainCamera = createMockCamera(1)
      const obj = { cameraFilter: 0 } as Phaser.GameObjects.GameObject
      isolateCameraLayers(mainCamera, undefined, [obj], [])
      expect(mainCamera.ignore).not.toHaveBeenCalled()
    })
  })

  describe('handleTopLevelChildAdded', () => {
    function createMockCamera(id: number) {
      return {
        id,
        ignore: vi.fn((obj: { cameraFilter: number }) => {
          obj.cameraFilter |= id
        }),
      } as unknown as Phaser.Cameras.Scene2D.Camera
    }

    it('ignores UI container on mainCamera and clears uiCamera bit', () => {
      const mainCamera = createMockCamera(1)
      const uiCamera = createMockCamera(2)
      const uiChild = { cameraFilter: 2 }
      const uiContainer = {
        cameraFilter: 2,
        list: [uiChild],
      } as unknown as Phaser.GameObjects.Container

      handleTopLevelChildAdded(mainCamera, uiCamera, uiContainer, [uiContainer])

      expect(mainCamera.ignore).toHaveBeenCalledWith(uiContainer)
      expect(uiContainer.cameraFilter & 2).toBe(0)
      expect(uiChild.cameraFilter & 2).toBe(0)
    })

    it('ignores top-level world object on uiCamera and ensures mainCamera bit is clear', () => {
      const mainCamera = createMockCamera(1)
      const uiCamera = createMockCamera(2)
      const worldObj = { cameraFilter: 1 } as Phaser.GameObjects.GameObject

      handleTopLevelChildAdded(mainCamera, uiCamera, worldObj, [])

      expect(uiCamera.ignore).toHaveBeenCalledWith(worldObj)
      expect(worldObj.cameraFilter & 1).toBe(0)
      expect(worldObj.cameraFilter & 2).toBe(2)
    })

    it('ignores child objects with parentContainer when added', () => {
      const mainCamera = createMockCamera(1)
      const uiCamera = createMockCamera(2)
      const nestedChild = {
        cameraFilter: 0,
        parentContainer: {},
      } as unknown as Phaser.GameObjects.GameObject

      handleTopLevelChildAdded(mainCamera, uiCamera, nestedChild, [])

      expect(mainCamera.ignore).not.toHaveBeenCalled()
      expect(uiCamera.ignore).not.toHaveBeenCalled()
    })
  })
})
