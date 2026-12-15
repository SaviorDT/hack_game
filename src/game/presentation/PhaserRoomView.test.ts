import { ARCHER_SHOT_POSE_MS } from './archerLook.ts'
import { EMPTY_ACC_PREVIEW } from '../commands/accPreview.ts'
import { describe, expect, it, vi } from 'vitest'
import type Phaser from 'phaser'
import {
  PhaserRoomView,
  DAGGER_ATTACK_DURATION_MS,
  DAMAGE_FLASH_DURATION_MS,
  DAMAGE_FLICKER_ALPHA,
  DAMAGE_FLICKER_INTERVAL_MS,
  DAMAGE_TINT,
  PLAYER_DEAD_TEXTURE_KEY,
  PLAYER_DEATH_DURATION_MS,
  PLAYER_TEXTURE_KEY,
  PLAYER_COMMAND_POSE_TEXTURE_KEY,
  PLAYER_COMMAND_POSE_START_TEXTURE_KEY,
  PLAYER_COMMAND_POSE_CHARGED_TEXTURE_KEY,
  PLAYER_EXECUTE_POSE_TEXTURE_KEY,
  PLAYER_ATTACK_POSE_TEXTURE_KEY,
  ENEMY_DEATH_PARTICLE_CONFIG,
  ENEMY_DEATH_TIMING_CONFIG,
  DEATH_CAMERA_SHAKE_CONFIG,
  HIT_CAMERA_SHAKE_CONFIG,
} from './PhaserRoomView.ts'
import { DAMAGE_KNOCKBACK_DURATION_MS, applyDamage } from '../domain/Damage.ts'
import { BasicWorldObject } from '../domain/BasicWorldObject.ts'
import { applyPlayerDefeat } from '../domain/PlayerDefeat.ts'
import { CombatService } from '../domain/CombatService.ts'
import { MELEE_IMMUNE_TINT } from './enemyLook.ts'
import { NAME_TAG_FULL_HEALTH_COLOR, NAME_TAG_LOW_HEALTH_COLOR, TEXT_COLOR, nameTagColorForHealth } from './uiTheme.ts'
import { createInitialWorldState } from '../content/roomWorldState.ts'
import { EXECUTE_POSE_DURATION_MS } from './ExecutePose.ts'
import { SIMULATION_TICK_MS } from '../simulation/TickSimulationEngine.ts'

interface MockText {
  text: string
  x: number
  y: number
  width: number
  displayWidth: number
  visible: boolean
  originX: number
  originY: number
  depth: number
  fontSize: number | string
  stroke: string
  strokeThickness: number
  alpha: number
  color: string
  scaleX: number
  scaleY: number
  setOrigin(x: number, y?: number): MockText
  setDepth(d: number): MockText
  setText(t: string): MockText
  setPosition(x: number, y: number): MockText
  setVisible(v: boolean): MockText
  setFontSize(size: number | string): MockText
  setStroke(color: string, thickness: number): MockText
  setAlpha(alpha: number): MockText
  setScale(x: number, y?: number): MockText
  setColor(color: string): MockText
  destroy(): void
}

interface MockImage {
  originX: number
  originY: number
  setOrigin(x: number, y: number): MockImage
  angle: number
  setAngle(angle: number): MockImage
  texture: { key: string }
  setTexture(key: string): MockImage
  x: number
  y: number
  displayWidth: number
  displayHeight: number
  visible: boolean
  flipX: boolean
  depth: number
  tint: number | undefined
  alpha: number
  setDepth(d: number): MockImage
  setDisplaySize(w: number, h: number): MockImage
  setPosition(x: number, y: number): MockImage
  setVisible(v: boolean): MockImage
  setFlipX(flip: boolean): MockImage
  setTint(color: number): MockImage
  clearTint(): MockImage
  setAlpha(alpha: number): MockImage
  destroy(): void
}

interface MockGraphics {
  depth: number
  visible: boolean
  setDepth(d: number): MockGraphics
  lineStyle(): MockGraphics
  strokeRect(): MockGraphics
  lineBetween(): MockGraphics
  fillStyle(): MockGraphics
  fillRect(x?: number, y?: number, w?: number, h?: number): MockGraphics
  clear(): MockGraphics
  setVisible(v: boolean): MockGraphics
  destroy(): void
  fillRectCalls: Array<{ x: number; y: number; w: number; h: number }>
}

function createMockScene() {
  const images: MockImage[] = []
  const texts: MockText[] = []
  const graphics: MockGraphics[] = []
  const shakeCalls: Array<{ durationMs: number; intensity: number; force?: boolean }> = []

  const mockScene = {
    cameras: {
      main: {
        shake(durationMs = 0, intensity = 0, force?: boolean) {
          shakeCalls.push({ durationMs, intensity, force })
        },
      },
    },
    add: {
      graphics: (): MockGraphics => {
        const fillRectCalls: Array<{ x: number; y: number; w: number; h: number }> = []
        const g: MockGraphics = {
          depth: 0,
          visible: true,
          fillRectCalls,
          setDepth(d: number) { g.depth = d; return g },
          lineStyle() { return g },
          strokeRect() { return g },
          lineBetween() { return g },
          fillStyle() { return g },
          fillRect(x = 0, y = 0, w = 0, h = 0) { fillRectCalls.push({ x, y, w, h }); return g },
          clear() { fillRectCalls.length = 0; return g },
          setVisible(v: boolean) { g.visible = v; return g },
          destroy() { },
        }
        graphics.push(g)
        return g
      },
      text: (x: number, y: number, text: string): MockText => {
        const t: MockText = {
          x,
          y,
          text,
          visible: true,
          originX: 0,
          originY: 0,
          depth: 0,
          fontSize: 14,
          stroke: '#000000',
          strokeThickness: 3,
          alpha: 1,
          color: '#d6d6d6',
          scaleX: 1,
          scaleY: 1,
          get width() { return Math.max(1, t.text.length * 14) },
          get displayWidth() { return t.width * t.scaleX },
          setOrigin(ox: number, oy: number = ox) { t.originX = ox; t.originY = oy; return t },
          setDepth(d: number) { t.depth = d; return t },
          setText(val: string) { t.text = val; return t },
          setPosition(px: number, py: number) { t.x = px; t.y = py; return t },
          setVisible(v: boolean) { t.visible = v; return t },
          setFontSize(size: number | string) { t.fontSize = size; return t },
          setStroke(color: string, thickness: number) { t.stroke = color; t.strokeThickness = thickness; return t },
          setAlpha(alpha: number) { t.alpha = alpha; return t },
          setScale(sx: number, sy: number = sx) { t.scaleX = sx; t.scaleY = sy; return t },
          setColor(color: string) { t.color = color; return t },
          destroy() { },
        }
        texts.push(t)
        return t
      },
      image: (x: number, y: number, key: string): MockImage => {
        const img: MockImage = {
          originX: 0.5, originY: 0.5,
          setOrigin(x: number, y: number) { img.originX = x; img.originY = y; return img },
          angle: 0,
          setAngle(angle: number) { img.angle = angle; return img },
          texture: { key },
          setTexture(key: string) { img.texture.key = key; return img },
          x,
          y,
          displayWidth: 0,
          displayHeight: 0,
          visible: true,
          flipX: false,
          depth: 0,
          tint: undefined,
          alpha: 1,
          setDepth(d: number) { img.depth = d; return img },
          setDisplaySize(w: number, h: number) { img.displayWidth = w; img.displayHeight = h; return img },
          setPosition(px: number, py: number) { img.x = px; img.y = py; return img },
          setVisible(v: boolean) { img.visible = v; return img },
          setFlipX(flip: boolean) { img.flipX = flip; return img },
          setTint(color: number) { img.tint = color; return img },
          clearTint() { img.tint = undefined; return img },
          setAlpha(alpha: number) { img.alpha = alpha; return img },
          destroy() { },
        }
        images.push(img)
        return img
      },
    },
  } as unknown as Phaser.Scene

  return { mockScene, images, texts, graphics, shakeCalls }
}

describe('PhaserRoomView', () => {
  it('shows a guard strike and recovery before returning to idle', () => {
    const view = new PhaserRoomView()
    const { mockScene, images } = createMockScene()
    const state = createInitialWorldState()
    view.mount(mockScene, state)
    const guard = state.worldObjects.find(o => o.id === 'guard_a')!
    const data = guard.state as { attackSequence?: number }
    const image = images[state.worldObjects.indexOf(guard)]
    const size = [image.displayWidth, image.displayHeight]
    data.attackSequence = 1
    view.update(state)
    expect(image.texture.key).toBe('guard-attack')
    state.simulationTick += 8
    view.update(state)
    expect(image.texture.key).toBe('guard-recover')
    state.simulationTick += 8
    view.update(state)
    expect(image.texture.key).toBe('guard-idle')
    expect([image.displayWidth, image.displayHeight]).toEqual(size)
  })

  it('redraws the room theme on travel but not on ordinary animation frames', () => {
    const view = new PhaserRoomView()
    const { mockScene, graphics } = createMockScene()
    const state = createInitialWorldState()
    view.mount(mockScene, state)
    const clear = vi.spyOn(graphics[0], 'clear')
    view.update(state)
    expect(clear).not.toHaveBeenCalled()
    state.currentRoomId = 'arena'
    view.update(state)
    expect(clear).toHaveBeenCalledTimes(1)
    view.update(state)
    expect(clear).toHaveBeenCalledTimes(1)
    state.currentRoomId = 'storage'
    view.update(state)
    expect(clear).toHaveBeenCalledTimes(2)
  })

  it('draws a rat with its own frames, lunging when it bites and slumped while dazed', () => {
    const view = new PhaserRoomView()
    const { mockScene, images } = createMockScene()
    const state = createInitialWorldState([
      { id: 'player', role: 'player', x: 250, y: 420, displayWidth: 94, displayHeight: 94, maxHealth: 100 },
      { id: 'rat1', role: 'enemy', kind: 'rat', x: 1000, y: 420, displayWidth: 96, displayHeight: 96, maxHealth: 30 },
    ])
    view.mount(mockScene, state)
    const ratObject = state.worldObjects.find(o => o.id === 'rat1')!
    const ratImg = images[state.worldObjects.indexOf(ratObject)]
    expect(ratImg.texture.key).toBe('rat')

    ;(ratObject.state as { attackSequence?: number }).attackSequence = 1
    view.update(state)
    expect(ratImg.texture.key).toBe('rat-attack')

    ;(ratObject.state as { dazedRemainingMs?: number }).dazedRemainingMs = 500
    view.update(state)
    expect(ratImg.texture.key).toBe('rat-dazed')
  })

  it('tints only a Target Dummy that held weapons cannot hurt', () => {
    const view = new PhaserRoomView()
    const { mockScene, images } = createMockScene()
    const dummy = { role: 'object', kind: 'dummy', y: 420, displayWidth: 176, displayHeight: 176 } as const
    const state = createInitialWorldState([
      { ...dummy, id: 'plain', x: 600 },
      { ...dummy, id: 'immune', x: 1000, meleeImmune: true },
    ])
    view.mount(mockScene, state)
    const tintOf = (id: string) => images[state.worldObjects.findIndex((o) => o.id === id)].tint
    expect(tintOf('immune')).toBe(MELEE_IMMUNE_TINT)
    expect(tintOf('plain')).toBeUndefined()
  })

  it('shows pre-attack sprites for guard, boss, and archer when preAttacking is true', () => {
    const view = new PhaserRoomView()
    const { mockScene, images } = createMockScene()
    const state = createInitialWorldState([
      { id: 'player', role: 'player', x: 250, y: 420, displayWidth: 94, displayHeight: 94, maxHealth: 100 },
      { id: 'guard_a', role: 'enemy', x: 1000, y: 420, displayWidth: 176, displayHeight: 176, maxHealth: 200 },
      { id: 'arch', role: 'enemy', kind: 'archer', x: 1300, y: 420, displayWidth: 176, displayHeight: 176, maxHealth: 100 },
      { id: 'warden', role: 'enemy', kind: 'boss', x: 1500, y: 420, displayWidth: 264, displayHeight: 264, maxHealth: 300 },
    ])
    view.mount(mockScene, state)

    const imageFor = (id: string) => {
      const obj = state.worldObjects.find(o => o.id === id)!
      return images[state.worldObjects.indexOf(obj)]
    }
    const stateFor = (id: string) => state.worldObjects.find(o => o.id === id)!.state as { preAttacking?: boolean; attackSequence?: number }

    const guardImg = imageFor('guard_a')
    const archImg = imageFor('arch')
    const bossImg = imageFor('warden')
    const guardSize = [guardImg.displayWidth, guardImg.displayHeight]
    const archSize = [archImg.displayWidth, archImg.displayHeight]
    const bossSize = [bossImg.displayWidth, bossImg.displayHeight]

    stateFor('guard_a').preAttacking = true
    stateFor('arch').preAttacking = true
    stateFor('warden').preAttacking = true
    // Awake: past the eyeless part of its spawn hold.
    ;(stateFor('warden') as { spawnHoldMs?: number }).spawnHoldMs = 0
    view.update(state)

    expect(guardImg.texture.key).toBe('guard-pre-attack')
    expect(archImg.texture.key).toBe('archer-pre-attack')
    expect(bossImg.texture.key).toBe('boss-pre-attack')
    expect(bossImg.tint).toBeUndefined()

    stateFor('guard_a').preAttacking = false
    stateFor('guard_a').attackSequence = 1
    stateFor('arch').preAttacking = false
    stateFor('warden').preAttacking = false
    stateFor('warden').attackSequence = 1
    view.update(state)

    expect(guardImg.texture.key).toBe('guard-attack')
    expect(archImg.texture.key).toBe('archer')
    expect(bossImg.texture.key).toBe('boss-attack')
    expect([guardImg.displayWidth, guardImg.displayHeight]).toEqual(guardSize)
    expect([archImg.displayWidth, archImg.displayHeight]).toEqual(archSize)
    expect([bossImg.displayWidth, bossImg.displayHeight]).toEqual(bossSize)

    Object.assign(stateFor('arch'), { lastShotTick: state.simulationTick, facing: 'left' })
    view.update(state)
    expect(archImg.texture.key).toBe('archer-release')
    expect(archImg.flipX).toBe(true)
    state.simulationTick += Math.ceil(ARCHER_SHOT_POSE_MS.release / SIMULATION_TICK_MS)
    view.update(state)
    expect(archImg.texture.key).toBe('archer-recover')
    expect([archImg.displayWidth, archImg.displayHeight]).toEqual(archSize)
  })

  it('shows the hacker command pose only while in command mode, without resizing', () => {
    const view = new PhaserRoomView()
    const { mockScene, images } = createMockScene()
    const state = createInitialWorldState()
    view.mount(mockScene, state)
    const player = state.worldObjects.find(o => o.metadata.role === 'player')!
    const image = images[state.worldObjects.indexOf(player)]
    const dimensions = [image.displayWidth, image.displayHeight]

    view.update(state, undefined, 0, 'command', { sourceIds: ['dagger'] })
    expect(image.texture.key).toBe(PLAYER_COMMAND_POSE_TEXTURE_KEY)
    expect([image.displayWidth, image.displayHeight]).toEqual(dimensions)

    const guard = state.worldObjects.find(o => o.id === 'guard_a')!
    expect(images[state.worldObjects.indexOf(guard)].texture.key).not.toBe(PLAYER_COMMAND_POSE_TEXTURE_KEY)

    view.update(state, undefined, 0, 'movement')
    expect(image.texture.key).toBe(PLAYER_TEXTURE_KEY)
  })

  it('advances the command pose as the acc preview gains sources, then a target', () => {
    const view = new PhaserRoomView()
    const { mockScene, images } = createMockScene()
    const state = createInitialWorldState()
    view.mount(mockScene, state)
    const player = state.worldObjects.find(o => o.metadata.role === 'player')!
    const image = images[state.worldObjects.indexOf(player)]

    view.update(state, undefined, 0, 'command', EMPTY_ACC_PREVIEW)
    expect(image.texture.key).toBe(PLAYER_COMMAND_POSE_START_TEXTURE_KEY)
    view.update(state, undefined, 0, 'command', { sourceIds: ['dagger'] })
    expect(image.texture.key).toBe(PLAYER_COMMAND_POSE_TEXTURE_KEY)
    view.update(state, undefined, 0, 'command', { sourceIds: ['dagger'], target: { x: 1, y: 2, objectId: 'guard_a' } })
    expect(image.texture.key).toBe(PLAYER_COMMAND_POSE_CHARGED_TEXTURE_KEY)
  })

  it('shows the attack pose only while a held weapon swings, above the execute pose and below the command pose', () => {
    const view = new PhaserRoomView()
    const { mockScene, images } = createMockScene()
    const state = createInitialWorldState()
    view.mount(mockScene, state)
    const player = state.worldObjects.find(o => o.metadata.role === 'player')!
    const playerData = player.state as { attackSequence?: number }
    const weapon = state.worldObjects.find(o => o.metadata.role === 'weapon')!.state as Record<string, unknown>
    const image = images[state.worldObjects.indexOf(player)]
    const size = [image.displayWidth, image.displayHeight]

    playerData.attackSequence = (playerData.attackSequence ?? 0) + 1
    view.update(state, undefined, 16, 'movement')
    expect(image.texture.key).toBe(PLAYER_TEXTURE_KEY)

    view.playExecutePose()
    Object.assign(weapon, { equippedBy: player.id, attackDurationMs: 100, attackElapsedMs: 0 })
    view.update(state, undefined, 16, 'movement')
    expect(image.texture.key).toBe(PLAYER_ATTACK_POSE_TEXTURE_KEY)
    expect([image.displayWidth, image.displayHeight]).toEqual(size)

    view.update(state, undefined, 0, 'command', EMPTY_ACC_PREVIEW)
    expect(image.texture.key).toBe(PLAYER_COMMAND_POSE_START_TEXTURE_KEY)

    view.cancelExecutePose()
    Object.assign(weapon, { attackDurationMs: 0, attackElapsedMs: 0 })
    view.update(state, undefined, 0, 'movement')
    expect(image.texture.key).toBe(PLAYER_TEXTURE_KEY)
  })

  it('shows the execute pose after a command until it times out or is canceled, below the command pose', () => {
    const view = new PhaserRoomView()
    const { mockScene, images } = createMockScene()
    const state = createInitialWorldState()
    view.mount(mockScene, state)
    const player = state.worldObjects.find(o => o.metadata.role === 'player')!
    const image = images[state.worldObjects.indexOf(player)]

    view.playExecutePose()
    view.update(state, undefined, 16, 'movement')
    expect(image.texture.key).toBe(PLAYER_EXECUTE_POSE_TEXTURE_KEY)

    view.update(state, undefined, 0, 'command', { sourceIds: ['dagger'] })
    expect(image.texture.key).toBe(PLAYER_COMMAND_POSE_TEXTURE_KEY)

    view.update(state, undefined, EXECUTE_POSE_DURATION_MS, 'movement')
    expect(image.texture.key).toBe(PLAYER_TEXTURE_KEY)

    view.playExecutePose()
    view.cancelExecutePose()
    view.update(state, undefined, 16, 'movement')
    expect(image.texture.key).toBe(PLAYER_TEXTURE_KEY)
  })

  it('cycles walking poses during movement and restores idle when stationary without resizing', () => {
    const view = new PhaserRoomView()
    const { mockScene, images } = createMockScene()
    const state = createInitialWorldState()
    view.mount(mockScene, state)
    const player = state.worldObjects.find(o => o.metadata.role === 'player')!
    const image = images[state.worldObjects.indexOf(player)]
    const dimensions = [image.displayWidth, image.displayHeight]
    const data = player.state as { x: number }
    state.simulationTick = 7
    data.x += 5
    view.update(state)
    expect(image.texture.key).toBe('player-step-a')
    state.simulationTick = 21
    data.x += 5
    view.update(state)
    expect(image.texture.key).toBe('player-step-b')
    expect([image.displayWidth, image.displayHeight]).toEqual(dimensions)
    view.update(state)
    expect(image.texture.key).toBe('player-idle')
    view.destroy()
    view.mount(mockScene, state)
    expect(images.at(-state.worldObjects.length)?.texture.key).toBe('player-idle')
  })

  it('shows sprites and displays object labels by default', () => {
    const view = new PhaserRoomView()
    const { mockScene, images, texts } = createMockScene()
    const worldState = createInitialWorldState()

    view.mount(mockScene, worldState)

    // All sprites should be visible by default
    expect(images.length).toBe(worldState.worldObjects.length)
    for (const img of images) {
      expect(img.visible).toBe(true)
    }

    // Texts should include overhead labels with object names by default
    const labels = texts.map((t) => t.text)
    expect(labels).toContain('hacker')
    expect(labels).toContain('dagger')
    expect(labels).toContain('guard_a')
    expect(labels).toContain('guard_b')
    expect(labels).toContain('guard_c')
    expect(labels).not.toContain('?')
  })

  it('updates overhead label when an object is renamed', () => {
    const view = new PhaserRoomView()
    const { mockScene, texts } = createMockScene()
    const worldState = createInitialWorldState()

    view.mount(mockScene, worldState)

    expect(texts.some((t) => t.text === 'dagger')).toBe(true)
    expect(texts.some((t) => t.text === 'sword')).toBe(false)

    const dagger = worldState.worldObjects.find((o) => o.id === 'dagger')!
    dagger.rename('sword')

    view.update(worldState)

    expect(texts.some((t) => t.text === 'dagger')).toBe(false)
    expect(texts.some((t) => t.text === 'sword')).toBe(true)
  })

  it('appends an equipped weapon label to the holder name at full scale', () => {
    const view = new PhaserRoomView()
    const { mockScene, texts } = createMockScene()
    const worldState = createInitialWorldState()

    view.mount(mockScene, worldState)

    const player = worldState.worldObjects.find((o) => o.id === 'player')!
    const dagger = worldState.worldObjects.find((o) => o.id === 'dagger')!
      ; (dagger.state as Record<string, unknown>).discovered = true
      ; (dagger.state as Record<string, unknown>).equippedBy = 'player'

    view.update(worldState)

    const playerText = texts.find((t) => t.text === 'hacker')!
    const daggerText = texts.find((t) => t.text === ',dagger')!
    expect(daggerText).toBeDefined()
    expect(daggerText?.visible).toBe(true)
    expect(playerText?.text).toBe('hacker')
    expect(playerText?.x).toBe((player.state as Record<string, unknown>).x)
    expect(daggerText?.x).toBe(playerText.x + playerText.width / 2)
    expect(daggerText?.y).toBe(playerText.y)
    expect(daggerText?.scaleX).toBe(1)
  })

  it('renders an unequipped item with its bare name at full scale', () => {
    const view = new PhaserRoomView()
    const { mockScene, texts } = createMockScene()
    const worldState = createInitialWorldState()

    view.mount(mockScene, worldState)

    const daggerText = texts.find((t) => t.text === 'dagger')!
    expect(daggerText).toBeDefined()
    expect(daggerText.text).toBe('dagger')
    expect(daggerText.scaleX).toBe(1)
    expect(daggerText.originX).toBe(0.5)
  })

  it('updates overhead label when object is renamed', () => {
    const view = new PhaserRoomView()
    const { mockScene, texts } = createMockScene()
    const worldState = createInitialWorldState()

    view.mount(mockScene, worldState)

    const dagger = worldState.worldObjects.find((o) => o.id === 'dagger')!
    dagger.rename('sword')
      ; (dagger.state as Record<string, unknown>).discovered = true

    view.update(worldState)

    expect(texts.some((t) => t.text === 'sword')).toBe(true)
    expect(texts.some((t) => t.text === 'dagger')).toBe(false)
  })

  it('sets sprite flipX according to facing direction', () => {
    const view = new PhaserRoomView()
    const { mockScene, images } = createMockScene()
    const worldState = createInitialWorldState()

    view.mount(mockScene, worldState)

    const player = worldState.worldObjects.find((o) => o.id === 'player')!
    const playerIndex = worldState.worldObjects.indexOf(player)
    const playerImage = images[playerIndex]

    // Default player facing is 'right' -> flipX is false
    expect(playerImage.flipX).toBe(false)

      // When facing is 'left' -> flipX is true
      ; (player.state as Record<string, unknown>).facing = 'left'
    view.update(worldState)
    expect(playerImage.flipX).toBe(true)

      // When facing is 'right' -> flipX is false
      ; (player.state as Record<string, unknown>).facing = 'right'
    view.update(worldState)
    expect(playerImage.flipX).toBe(false)
  })

  it('renders equipped weapon in local coordinates of holder and flips with holder', () => {
    const view = new PhaserRoomView()
    const { mockScene, images } = createMockScene()
    const worldState = createInitialWorldState()

    view.mount(mockScene, worldState)

    const player = worldState.worldObjects.find((o) => o.id === 'player')!
    const dagger = worldState.worldObjects.find((o) => o.id === 'dagger')!
    const daggerIndex = worldState.worldObjects.indexOf(dagger)
    const daggerImage = images[daggerIndex]

    const playerState = player.state as Record<string, unknown>
    const daggerState = dagger.state as Record<string, unknown>
    playerState.x = 400
    playerState.y = 300
    playerState.facing = 'right'

    daggerState.equippedBy = 'player'
    daggerState.x = 400
    daggerState.y = 300
    daggerState.holdOffsetX = 44
    daggerState.holdOffsetY = 38

    // When holder faces right: local offset (+44, +38), flipX is false
    view.update(worldState)
    expect(daggerImage.angle).toBe(0)
    expect(daggerImage.originX).toBe(0.25)
    expect(daggerImage.x).toBe(444)
    expect(daggerImage.y).toBe(338)
    expect(daggerImage.flipX).toBe(false)

    // When holder faces left: mirrored local offset (-44, +38), flipX is true
    playerState.facing = 'left'
    view.update(worldState)
    expect(daggerImage.angle).toBe(0)
    expect(daggerImage.originX).toBe(0.75)
    expect(daggerImage.x).toBe(356)
    expect(daggerImage.y).toBe(338)
    expect(daggerImage.flipX).toBe(true)
  })

  it.each(['dagger', 'spear'])('keeps the attacking %s attached to the hand when mirrored', (kind) => {
    const view = new PhaserRoomView()
    const { mockScene, images } = createMockScene()
    const worldState = createInitialWorldState()

    view.mount(mockScene, worldState)

    const player = worldState.worldObjects.find((o) => o.id === 'player')!
    const dagger = worldState.worldObjects.find((o) => o.id === 'dagger')!
    const daggerIndex = worldState.worldObjects.indexOf(dagger)
    const daggerImage = images[daggerIndex]

    const playerState = player.state as Record<string, unknown>
    const daggerState = dagger.state as Record<string, unknown>
    playerState.x = 400
    playerState.y = 300
    playerState.facing = 'right'

    daggerState.equippedBy = 'player'
    daggerState.x = 400
    daggerState.y = 300
    daggerState.holdOffsetX = 44
    daggerState.holdOffsetY = 38

    dagger.metadata.kind = kind
    const playerImage = images[worldState.worldObjects.indexOf(player)]

    // Explicit horizontal thrust when facing right: +30px, body does not lunge, weapon stays horizontal.
    daggerState.attackOffsetX = 30
    view.update(worldState)
    expect(playerImage.x).toBe(400)
    expect(daggerImage.x).toBe(474)
    expect(daggerImage.y).toBe(338)
    expect(daggerImage.angle).toBe(0)

    // Explicit horizontal thrust when facing left: -30px
    playerState.facing = 'left'
    daggerState.attackOffsetX = -30
    view.update(worldState)
    expect(playerImage.x).toBe(400)
    expect(daggerImage.x).toBe(326)
    expect(daggerImage.y).toBe(338)
    expect(daggerImage.angle).toBe(0)

    // Dynamic horizontal translation from attackElapsedMs (body stays put, angle stays 0)
    delete daggerState.attackOffsetX
    daggerState.attackDurationMs = DAGGER_ATTACK_DURATION_MS
    daggerState.attackElapsedMs = DAGGER_ATTACK_DURATION_MS / 2

    playerState.facing = 'right'
    view.update(worldState)
    expect(playerImage.x).toBe(400)
    expect(daggerImage.x).toBeGreaterThan(444)
    expect(daggerImage.angle).toBe(0)

    playerState.facing = 'left'
    view.update(worldState)
    expect(playerImage.x).toBe(400)
    expect(daggerImage.x).toBeLessThan(356)
    expect(daggerImage.angle).toBe(0)

    // After animation completes, returns to resting position
    daggerState.attackElapsedMs = DAGGER_ATTACK_DURATION_MS
    view.update(worldState)
    expect(daggerImage.angle).toBe(0)
    expect(daggerImage.originX).toBe(0.75)
    expect(daggerImage.x).toBe(356) // 400 - 44 + 0
  })

  it('rotates thrown weapons and draws pixel trails while in flight, resetting angle when settled', () => {
    const view = new PhaserRoomView()
    const { mockScene, images, graphics } = createMockScene()
    const state = createInitialWorldState()
    const dagger = state.worldObjects.find((o) => o.id === 'dagger')!
    const daggerState = dagger.state as { vx?: number; vy?: number; thrown?: { targetX: number; targetY: number } | null }
    view.mount(mockScene, state)
    const daggerImage = images[state.worldObjects.indexOf(dagger)]

    const fillRectSpy = vi.spyOn(graphics[1], 'fillRect')
    daggerState.vx = 400
    daggerState.vy = 0
    daggerState.thrown = { targetX: 600, targetY: 300 }
    state.simulationTick += 4
    view.update(state)

    expect(daggerImage.angle).not.toBe(0)
    expect(fillRectSpy).toHaveBeenCalled()

    daggerState.vx = 0
    daggerState.thrown = null
    view.update(state)
    expect(daggerImage.angle).toBe(0)
  })

  it('exposes overlay elements including name labels without health bar graphics', () => {
    const view = new PhaserRoomView()
    const { mockScene, graphics } = createMockScene()
    const state = createInitialWorldState()
    view.mount(mockScene, state)
    const overlayElements = view.getOverlayElements()
    expect(overlayElements.length).toBeGreaterThan(0)
    // Only roomFrame, combatParticles, doorFrame, and wallGraphics are created (no healthBars graphics).
    expect(graphics).toHaveLength(4)
  })

  it('turns damaged character sprites red and flickers before restoring normal appearance', () => {
    const view = new PhaserRoomView()
    const { mockScene, images } = createMockScene()
    const state = createInitialWorldState()
    view.mount(mockScene, state)

    const guard = state.worldObjects.find(o => o.id === 'guard_a')!
    const guardImage = images[state.worldObjects.indexOf(guard)]
    const data = guard.state as { damageSequence?: number }

    expect(guardImage.tint).toBeUndefined()
    expect(guardImage.alpha).toBe(1)

    data.damageSequence = 1
    view.update(state)
    expect(guardImage.tint).toBe(DAMAGE_TINT)
    expect(guardImage.alpha).toBe(1)

    const intervalTicks = Math.ceil(DAMAGE_FLICKER_INTERVAL_MS / SIMULATION_TICK_MS)
    state.simulationTick += intervalTicks
    view.update(state)
    expect(guardImage.tint).toBe(DAMAGE_TINT)
    expect(guardImage.alpha).toBe(DAMAGE_FLICKER_ALPHA)

    state.simulationTick += intervalTicks
    view.update(state)
    expect(guardImage.alpha).toBe(1)

    state.simulationTick += Math.ceil(DAMAGE_FLASH_DURATION_MS / SIMULATION_TICK_MS)
    view.update(state)
    expect(guardImage.tint).toBeUndefined()
    expect(guardImage.alpha).toBe(1)
  })

  it('disables damage sprite flicker in command mode while preserving damage tint', () => {
    const view = new PhaserRoomView()
    const { mockScene, images } = createMockScene()
    const state = createInitialWorldState()
    view.mount(mockScene, state)

    const guard = state.worldObjects.find(o => o.id === 'guard_a')!
    const guardImage = images[state.worldObjects.indexOf(guard)]
    const data = guard.state as { damageSequence?: number }

    data.damageSequence = 1
    view.update(state, undefined, 0, 'movement')

    const intervalTicks = Math.ceil(DAMAGE_FLICKER_INTERVAL_MS / SIMULATION_TICK_MS)
    state.simulationTick += intervalTicks
    view.update(state, undefined, 0, 'movement')
    expect(guardImage.alpha).toBe(DAMAGE_FLICKER_ALPHA)

    view.update(state, undefined, 0, 'command')
    expect(guardImage.alpha).toBe(1)
    expect(guardImage.tint).toBe(DAMAGE_TINT)

    state.simulationTick += intervalTicks
    view.update(state, undefined, 0, 'command')
    expect(guardImage.alpha).toBe(1)

    state.simulationTick += intervalTicks
    view.update(state, undefined, 0, 'movement')
    expect(guardImage.alpha).toBe(DAMAGE_FLICKER_ALPHA)
  })

  it('colors name tags by remaining health and changes only hacker color in hacker,dagger', () => {
    const view = new PhaserRoomView()
    const { mockScene, texts } = createMockScene()
    const state = createInitialWorldState()
    view.mount(mockScene, state)

    const player = state.worldObjects.find(o => o.id === 'player')!
    const dagger = state.worldObjects.find(o => o.id === 'dagger')!
    const boulder = state.worldObjects.find(o => o.id === 'boulder')!
    const playerState = player.state as Record<string, unknown>
    const daggerState = dagger.state as Record<string, unknown>
    daggerState.equippedBy = 'player'

    view.update(state)
    const hackerLabel = texts[state.worldObjects.indexOf(player)]
    const daggerLabel = texts[state.worldObjects.indexOf(dagger)]
    const boulderLabel = texts[state.worldObjects.indexOf(boulder)]

    expect(hackerLabel.color).toBe(NAME_TAG_FULL_HEALTH_COLOR)
    expect(daggerLabel.color).toBe(TEXT_COLOR)
    expect(boulderLabel.color).toBe(TEXT_COLOR)

    const playerMaxHealth = playerState.maxHealth as number
    playerState.health = playerMaxHealth / 2
    view.update(state)
    expect(hackerLabel.color).toBe(nameTagColorForHealth(playerMaxHealth / 2, playerMaxHealth))
    expect(hackerLabel.color).not.toBe(NAME_TAG_FULL_HEALTH_COLOR)
    expect(daggerLabel.color).toBe(TEXT_COLOR)

    playerState.health = 1
    view.update(state)
    expect(hackerLabel.color).toBe(nameTagColorForHealth(1, playerMaxHealth))
    expect(nameTagColorForHealth(0, 100)).toBe(NAME_TAG_LOW_HEALTH_COLOR)
    expect(daggerLabel.color).toBe(TEXT_COLOR)
  })

  it('knocks back defeated player, hides label and held dagger, switches to dead sprite, and resets to idle', () => {
    const view = new PhaserRoomView()
    const { mockScene, images, texts } = createMockScene()
    const state = createInitialWorldState()
    view.mount(mockScene, state)

    const player = state.worldObjects.find(o => o.id === 'player')!
    const guard = state.worldObjects.find(o => o.id === 'guard_a')!
    const dagger = state.worldObjects.find(o => o.id === 'dagger')!
    const playerState = player.state as { x: number; y: number; health: number; alive: boolean }
    const guardState = guard.state as { x: number; y: number }
    const daggerState = dagger.state as { equippedBy?: string | null }
    const playerImage = images[state.worldObjects.indexOf(player)]
    const daggerImage = images[state.worldObjects.indexOf(dagger)]
    const hackerLabel = texts[state.worldObjects.indexOf(player)]
    const daggerLabel = texts[state.worldObjects.indexOf(dagger)]

    playerState.x = 400
    playerState.y = 300
    guardState.x = 420
    guardState.y = 300
    playerState.health = 1
    daggerState.equippedBy = 'player'
    view.update(state)

    new CombatService().attack(state, 'guard_a')
    applyPlayerDefeat(state)
    view.update(state, undefined, 16)

    expect(playerImage.visible).toBe(true)
    expect(playerImage.tint).toBe(DAMAGE_TINT)
    expect(playerImage.alpha).toBe(1)
    expect(playerImage.texture.key).toBe(PLAYER_TEXTURE_KEY)
    expect(hackerLabel.visible).toBe(false)
    expect(daggerImage.visible).toBe(false)
    expect(daggerLabel.visible).toBe(false)
    expect(view.isGameOverReady(state)).toBe(false)

    view.update(state, undefined, DAMAGE_FLICKER_INTERVAL_MS)
    expect(playerImage.tint).toBe(DAMAGE_TINT)
    expect(playerImage.alpha).toBe(DAMAGE_FLICKER_ALPHA)

    view.update(state, undefined, DAMAGE_KNOCKBACK_DURATION_MS)
    expect(playerImage.x).toBeLessThan(400)
    expect(playerImage.texture.key).toBe(PLAYER_DEAD_TEXTURE_KEY)
    expect(view.isGameOverReady(state)).toBe(false)

    view.update(state, undefined, PLAYER_DEATH_DURATION_MS)
    expect(view.isGameOverReady(state)).toBe(true)
    expect(playerImage.visible).toBe(true)
    expect(playerImage.tint).toBeUndefined()
    expect(playerImage.alpha).toBe(1)
    expect(playerImage.texture.key).toBe(PLAYER_DEAD_TEXTURE_KEY)

    state.outcome = 'playing'
    playerState.alive = true
    playerState.health = 100
    view.update(state)
    expect(playerImage.texture.key).toBe(PLAYER_TEXTURE_KEY)
    expect(hackerLabel.visible).toBe(true)
  })

  it('keeps defeated enemy visible with knockback, damage tint, hidden label, and camera shake before shattering into particles', () => {
    const view = new PhaserRoomView()
    const { mockScene, images, texts, graphics, shakeCalls } = createMockScene()
    const state = createInitialWorldState()
    view.mount(mockScene, state)

    const guard = state.worldObjects.find(o => o.id === 'guard_a')!
    const guardState = guard.state as { x: number; y: number; health: number; alive: boolean }
    const guardImage = images[state.worldObjects.indexOf(guard)]
    const guardLabel = texts[state.worldObjects.indexOf(guard)]
    const combatParticles = graphics[1]
    const startX = guardState.x

    applyDamage(guard, 999, { fromX: startX - 50, fromY: guardState.y })
    state.simulationTick += 1
    view.update(state)

    expect(guardImage.visible).toBe(true)
    expect(guardImage.tint).toBe(DAMAGE_TINT)
    expect(guardLabel.visible).toBe(false)
    expect(shakeCalls).toHaveLength(1)
    expect(shakeCalls[0].intensity).toBe(DEATH_CAMERA_SHAKE_CONFIG.standardKill.intensity)

    const halfTicks = Math.max(1, Math.floor((ENEMY_DEATH_TIMING_CONFIG.standardKnockbackMs / 2) / SIMULATION_TICK_MS))
    state.simulationTick += halfTicks
    view.update(state)
    expect(guardImage.visible).toBe(true)
    expect(guardImage.x).toBeGreaterThan(startX)

    const endTicks = Math.ceil(ENEMY_DEATH_TIMING_CONFIG.standardKnockbackMs / SIMULATION_TICK_MS)
    state.simulationTick += endTicks
    view.update(state)
    expect(guardImage.visible).toBe(false)
    expect(combatParticles.fillRectCalls.length).toBeGreaterThanOrEqual(ENEMY_DEATH_PARTICLE_CONFIG.standardCount)
  })

  it('renders boss overload shudder and stronger shatter camera shake before dispersing into particles', () => {
    const view = new PhaserRoomView()
    const { mockScene, images, graphics, shakeCalls } = createMockScene()
    const state = createInitialWorldState([
      { id: 'player', role: 'player', x: 250, y: 420, displayWidth: 94, displayHeight: 94, maxHealth: 100 },
      { id: 'warden', role: 'enemy', kind: 'boss', x: 1000, y: 420, displayWidth: 264, displayHeight: 264, maxHealth: 300 },
    ])
    view.mount(mockScene, state)

    const boss = state.worldObjects.find(o => o.id === 'warden') as BasicWorldObject
    const bossImage = images[state.worldObjects.indexOf(boss)]
    const combatParticles = graphics[1]

    applyDamage(boss, 500, { fromX: 900, fromY: 420 })
    state.simulationTick += 1
    view.update(state)
    expect(shakeCalls).toHaveLength(1)
    expect(shakeCalls[0].intensity).toBe(DEATH_CAMERA_SHAKE_CONFIG.bossKillHit.intensity)

    const overloadTicks = Math.ceil((ENEMY_DEATH_TIMING_CONFIG.bossKnockbackMs + ENEMY_DEATH_TIMING_CONFIG.bossShudderMs / 2) / SIMULATION_TICK_MS)
    state.simulationTick += overloadTicks
    view.update(state)
    expect(bossImage.visible).toBe(true)
    expect(bossImage.tint).toBeDefined()

    const finishTicks = Math.ceil(ENEMY_DEATH_TIMING_CONFIG.bossShudderMs / SIMULATION_TICK_MS) + 2
    state.simulationTick += finishTicks
    view.update(state)
    expect(bossImage.visible).toBe(false)
    expect(combatParticles.fillRectCalls.length).toBeGreaterThanOrEqual(ENEMY_DEATH_PARTICLE_CONFIG.bossCount)
    expect(shakeCalls.some(c => c.intensity === DEATH_CAMERA_SHAKE_CONFIG.bossShatter.intensity)).toBe(true)
  })

  it('triggers world camera shake when the player is hit, and not on non-lethal enemy hits', () => {
    const view = new PhaserRoomView()
    const { mockScene, shakeCalls } = createMockScene()
    const state = createInitialWorldState()
    view.mount(mockScene, state)

    const player = state.worldObjects.find((o) => o.id === 'player')!
    const guard = state.worldObjects.find((o) => o.id === 'guard_a')!

    applyDamage(guard, 1, { fromX: 0, fromY: 0 })
    state.simulationTick += 1
    view.update(state)
    expect(shakeCalls).toHaveLength(0)

    applyDamage(player, 1, { fromX: 500, fromY: 0 })
    state.simulationTick += 1
    view.update(state)
    expect(shakeCalls).toHaveLength(1)
    expect(shakeCalls[0]).toEqual({
      durationMs: HIT_CAMERA_SHAKE_CONFIG.playerHit.durationMs,
      intensity: HIT_CAMERA_SHAKE_CONFIG.playerHit.intensity,
      force: true,
    })
  })
})
