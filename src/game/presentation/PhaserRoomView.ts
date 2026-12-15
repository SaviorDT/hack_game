import { ARCHER_SHOT_TEXTURE_URLS, archerTexture } from './archerLook.ts'
import { isDormant } from '../domain/Dormant.ts'
import { BOSS_TEXTURE_KEY, BOSS_TEXTURE_URLS, bossTexture, isBossAsleep } from './bossLook.ts'
import { RAT_TEXTURE_KEY, RAT_TEXTURE_URLS, ratTexture } from './ratLook.ts'
import guardAttack from '../../assets/game/characters/guard/attack.png'
import guardPreAttack from '../../assets/game/characters/guard/pre-attack.png'
import guardRecover from '../../assets/game/characters/guard/recover.png'
import {
  CombatFeedback,
  ATTACK_ANIMATION_DURATION_MS,
  BLOOD_BURST_DURATION_MS,
  DAMAGE_FLASH_DURATION_MS,
  DAMAGE_FLICKER_ALPHA,
  DAMAGE_FLICKER_INTERVAL_MS,
  DAMAGE_RED_DURATION_MS,
  DAMAGE_TINT,
  PLAYER_DEAD_TEXTURE_KEY,
  PLAYER_DEATH_DURATION_MS,
  ENEMY_DEATH_PARTICLE_CONFIG,
  ENEMY_DEATH_TIMING_CONFIG,
  DEATH_CAMERA_SHAKE_CONFIG,
  HIT_CAMERA_SHAKE_CONFIG,
} from './CombatFeedback.ts'
import playerStepA from '../../assets/game/characters/player/step-a.png'
import playerStepB from '../../assets/game/characters/player/step-b.png'
import playerDeadImageUrl from '../../assets/game/characters/player/dead.png'
import playerCommandPoseStartUrl from '../../assets/game/characters/player/command-pose-start.png'
import playerCommandPoseUrl from '../../assets/game/characters/player/command-pose.png'
import playerCommandPoseChargedUrl from '../../assets/game/characters/player/command-pose-charged.png'
import {
  PLAYER_COMMAND_POSE_CHARGED_TEXTURE_KEY,
  PLAYER_COMMAND_POSE_START_TEXTURE_KEY,
  PLAYER_COMMAND_POSE_TEXTURE_KEY,
  commandPoseTextureKey,
} from './CommandPose.ts'
import playerExecutePoseUrl from '../../assets/game/characters/player/execute-pose.png'
import playerAttackPoseUrl from '../../assets/game/characters/player/attack-pose.png'
import { PLAYER_ATTACK_POSE_TEXTURE_KEY, isSwingingEquippedWeapon } from './AttackPose.ts'
import { ExecutePose } from './ExecutePose.ts'
import { EMPTY_ACC_PREVIEW, type AccPreview } from '../commands/accPreview.ts'
import guardStepA from '../../assets/game/characters/guard/step-a.png'
import guardStepB from '../../assets/game/characters/guard/step-b.png'
import { drawRoomBackdrop } from './drawRoomBackdrop.ts'
import { drawDoorway } from './drawDoorway.ts'
import type Phaser from 'phaser'
import guardImageUrl from '../../assets/game/characters/guard/idle-retro.png'
import archerImageUrl from '../../assets/game/characters/archer/idle.png'
import archerPreAttack from '../../assets/game/characters/archer/pre-attack.png'
import arrowImageUrl from '../../assets/game/items/arrow.png'
import crateImageUrl from '../../assets/game/objects/crate.png'
import plateImageUrl from '../../assets/game/objects/plate.png'
import platePressedImageUrl from '../../assets/game/objects/plate-pressed.png'
import playerImageUrl from '../../assets/game/characters/player/idle-retro.png'
import daggerImageUrl from '../../assets/game/items/weapons/dagger-horizontal.png'
import spearImageUrl from '../../assets/game/items/weapons/spear-horizontal.png'
import boulderImageUrl from '../../assets/game/objects/boulder-retro.png'
import dummyImageUrl from '../../assets/game/objects/dummy.png'
import {
  DUMMY_TEXTURE_KEY,
  MELEE_IMMUNE_TINT,
  ONE_HIT_GUARD_TINT,
  isMeleeImmune,
  isOneHitGuard,
  isPassiveGuard,
  looksLikeDummy,
} from './enemyLook.ts'
import type { WorldObject } from '../domain/WorldObject.ts'
import type { WorldState } from '../domain/WorldState.ts'
import type { InputMode } from '../application/InputModeController.ts'
import { WORLD_OBJECT_IDS, ROOM_LAYOUT, ROOM_NAMES } from '../content/roomConstants.ts'
import { exitSideOf, isExitOpen, oppositeSide, type ExitSide } from '../domain/RoomTravel.ts'
import { isPlatePressed } from '../domain/PressurePlate.ts'
import { WorldObjectViewRegistry } from './WorldObjectViewRegistry.ts'
import { TEXT_COLOR, nameTagColorForHealth } from './uiTheme.ts'
import { SIMULATION_TICK_MS } from '../simulation/tickConstants.ts'

export {
  ATTACK_ANIMATION_DURATION_MS,
  BLOOD_BURST_DURATION_MS,
  DAMAGE_FLASH_DURATION_MS,
  DAMAGE_FLICKER_ALPHA,
  DAMAGE_FLICKER_INTERVAL_MS,
  DAMAGE_RED_DURATION_MS,
  DAMAGE_TINT,
  PLAYER_DEAD_TEXTURE_KEY,
  PLAYER_DEATH_DURATION_MS,
  ENEMY_DEATH_PARTICLE_CONFIG,
  ENEMY_DEATH_TIMING_CONFIG,
  DEATH_CAMERA_SHAKE_CONFIG,
  HIT_CAMERA_SHAKE_CONFIG,
}

export const PLAYER_TEXTURE_KEY = 'player-idle'
/** The hacker strikes these poses while the command prompt is open; see `CommandPose.ts`. */
export {
  PLAYER_COMMAND_POSE_CHARGED_TEXTURE_KEY,
  PLAYER_COMMAND_POSE_START_TEXTURE_KEY,
  PLAYER_COMMAND_POSE_TEXTURE_KEY,
}
/** The hacker swings the hand down into this pose after a command runs. */
export const PLAYER_EXECUTE_POSE_TEXTURE_KEY = 'player-execute-pose'
export { PLAYER_ATTACK_POSE_TEXTURE_KEY }
export const GUARD_TEXTURE_KEY = 'guard-idle'
export const DAGGER_TEXTURE_KEY = 'dagger'
export const BOULDER_TEXTURE_KEY = 'boulder'

export {
  WEAPON_HOLD_OFFSET,
  DAGGER_ATTACK_DISTANCE,
  DAGGER_ATTACK_DURATION_MS,
  computeDaggerAttackTranslation,
  GAME_WEAPON_CONFIG,
} from '../content/weaponConstants.ts'
import {
  computeDaggerAttackTranslation,
  computeSpearThrustTranslation,
  computeThrownWeaponAngle,
  GAME_WEAPON_CONFIG,
} from '../content/weaponConstants.ts'

export const WORLD_OBJECT_TEXTURE_URLS = {
  ...ARCHER_SHOT_TEXTURE_URLS,
  ...BOSS_TEXTURE_URLS,
  ...RAT_TEXTURE_URLS,
  'guard-attack': guardAttack,
  'guard-pre-attack': guardPreAttack,
  'guard-recover': guardRecover,
  'player-step-a': playerStepA,
  'player-step-b': playerStepB,
  [PLAYER_DEAD_TEXTURE_KEY]: playerDeadImageUrl,
  [PLAYER_COMMAND_POSE_START_TEXTURE_KEY]: playerCommandPoseStartUrl,
  [PLAYER_COMMAND_POSE_TEXTURE_KEY]: playerCommandPoseUrl,
  [PLAYER_COMMAND_POSE_CHARGED_TEXTURE_KEY]: playerCommandPoseChargedUrl,
  [PLAYER_EXECUTE_POSE_TEXTURE_KEY]: playerExecutePoseUrl,
  [PLAYER_ATTACK_POSE_TEXTURE_KEY]: playerAttackPoseUrl,
  'guard-step-a': guardStepA,
  'guard-step-b': guardStepB,
  [PLAYER_TEXTURE_KEY]: playerImageUrl,
  [GUARD_TEXTURE_KEY]: guardImageUrl,
  [DAGGER_TEXTURE_KEY]: daggerImageUrl,
  spear: spearImageUrl,
  [BOULDER_TEXTURE_KEY]: boulderImageUrl,
  [DUMMY_TEXTURE_KEY]: dummyImageUrl,
  archer: archerImageUrl,
  'archer-pre-attack': archerPreAttack,
  arrow: arrowImageUrl,
  crate: crateImageUrl,
  plate: plateImageUrl,
  'plate-pressed': platePressedImageUrl,
} as const

/** Objects with a `kind` draw with its own texture and no walking animation. */
const KIND_TEXTURES: Readonly<Record<string, string>> = {
  archer: 'archer',
  arrow: 'arrow',
  crate: 'crate',
  plate: 'plate',
  dummy: DUMMY_TEXTURE_KEY,
  boss: BOSS_TEXTURE_KEY,
  rat: RAT_TEXTURE_KEY,
  blade: DAGGER_TEXTURE_KEY,
  spear: 'spear',
}

interface DisplayState {
  x?: unknown
  y?: unknown
  vx?: unknown
  vy?: unknown
  discovered?: unknown
  alive?: unknown
  equippedBy?: unknown
  weaponId?: unknown
  thrown?: unknown
  width?: unknown
  height?: unknown
  displayWidth?: unknown
  displayHeight?: unknown
  health?: unknown
  maxHealth?: unknown
  facing?: unknown
  flipX?: unknown
  attackOffsetX?: unknown
  attackElapsedMs?: unknown
  attackDurationMs?: unknown
  holdOffsetX?: unknown
  holdOffsetY?: unknown
  weaponAttackDistance?: unknown
  angle?: unknown
  bossMode?: unknown
  spawnHoldMs?: unknown
  dazedRemainingMs?: unknown
  lastShotTick?: unknown
  preAttacking?: unknown
}

function displayState(worldObject: WorldObject): DisplayState {
  const state = worldObject.state
  if (typeof state !== 'object' || state === null || Array.isArray(state)) {
    return {}
  }

  return state
}

export class PhaserRoomView {
  private readonly objectViews = new WorldObjectViewRegistry()
  private readonly spriteById = new Map<string, Phaser.GameObjects.Image>()
  private readonly labelById = new Map<string, Phaser.GameObjects.Text>()
  /** Added to the y of labels drawn on the UI camera, so they follow a shifted world camera. */
  private overlayOffsetY = 0
  private readonly lastPositionById = new Map<string, { x: number; y: number }>()
  private roomTitle: Phaser.GameObjects.Text | undefined
  private roomFrame: Phaser.GameObjects.Graphics | undefined
  private doorFrame: Phaser.GameObjects.Graphics | undefined
  private readonly doorLabels: Phaser.GameObjects.Text[] = []
  /** What the doors were last drawn for: the room, its exits and whether each is open. */
  private doorKey = ''
  private wallGraphics: Phaser.GameObjects.Graphics | undefined
  /** The room whose walls are drawn. */
  private backdropRoomId: string | null | undefined
  private wallRoomId: string | null | undefined
  private scene: Phaser.Scene | undefined
  private readonly combatFeedback = new CombatFeedback()
  private readonly executePose = new ExecutePose()
  private combatParticles: Phaser.GameObjects.Graphics | undefined

  mount(scene: Phaser.Scene, state: WorldState, showRoomTitle = (scene.scene?.key === 'game')): void {
    this.destroy()

    this.roomFrame = scene.add.graphics().setDepth(0)
    this.combatParticles = scene.add.graphics().setDepth(5)
    this.backdropRoomId = undefined

    this.scene = scene
    this.doorFrame = scene.add.graphics().setDepth(1)
    this.doorKey = ''
    this.wallGraphics = scene.add.graphics().setDepth(1)
    this.wallRoomId = undefined

    if (showRoomTitle) {
      this.roomTitle = scene.add
        .text(ROOM_LAYOUT.left + 8, ROOM_LAYOUT.top - 38, '', {
          fontFamily: '"Press Start 2P", monospace',
          fontSize: 24,
          color: TEXT_COLOR,
        })
        .setOrigin(0, 0.5)
        .setDepth(2)
    }

    for (const worldObject of state.worldObjects) {
      const textureKey = this.textureKeyFor(worldObject)
      if (!textureKey) {
        continue
      }

      // Pressure plates lie on the floor, under everything that stands on them.
      const sprite = scene.add.image(0, 0, textureKey).setDepth(worldObject.metadata.kind === 'plate' ? 2 : 3)
      const objState = displayState(worldObject)
      const isWeapon = worldObject.metadata.role === 'weapon' || worldObject.id === WORLD_OBJECT_IDS.dagger
      const dw = typeof objState.displayWidth === 'number' ? objState.displayWidth : (isWeapon ? 72 : 176)
      const dh = typeof objState.displayHeight === 'number' ? objState.displayHeight : (isWeapon ? 72 : 176)
      sprite.setDisplaySize(dw, dh)

      this.objectViews.bind(worldObject.id, sprite)
      this.spriteById.set(worldObject.id, sprite)

      const label = scene.add
        .text(0, 0, '', {
          fontFamily: '"Press Start 2P", monospace',
          fontSize: '14px',
          color: TEXT_COLOR,
          stroke: '#000000',
          strokeThickness: 3,
        })
        .setOrigin(0.5, 1)
        .setDepth(4)
      this.labelById.set(worldObject.id, label)
    }

    this.update(state)
  }

  /** Shows the execute pose after a command runs; `cancelExecutePose` ends it early. */
  playExecutePose(): void {
    this.executePose.play()
  }

  cancelExecutePose(): void {
    this.executePose.cancel()
  }

  isGameOverReady(state: WorldState): boolean {
    return this.combatFeedback.isGameOverReady(state)
  }

  update(
    state: WorldState,
    positionOf: (objectId: string) => { x: number; y: number } | undefined = () => undefined,
    endedDeltaMs = 0,
    inputMode: InputMode = 'movement',
    accPreview: AccPreview = EMPTY_ACC_PREVIEW,
  ): void {
    this.combatFeedback.update(state, endedDeltaMs)
    this.executePose.update(endedDeltaMs)
    const playerDeathView = this.combatFeedback.getPlayerDeathView()
    for (const shake of this.combatFeedback.consumeCameraShakes()) {
      if (shake.roomId === state.currentRoomId) {
        this.scene?.cameras?.main?.shake?.(shake.durationMs, shake.intensity, true)
      }
    }
    this.combatParticles?.clear()
    for (const burst of this.combatFeedback.bursts) {
      if (burst.roomId !== state.currentRoomId) continue
      const t = burst.ageMs / 360
      for (let i = 0; i < 9; i++) {
        const vx = burst.direction * (20 + (i * 17) % 65)
        const vy = -45 + (i * 19) % 60
        const x = Math.round((burst.x + vx * t) / 3) * 3
        const y = Math.round((burst.y + vy * t + 55 * t * t) / 3) * 3
        this.combatParticles?.fillStyle(i % 2 ? 0xa82f40 : 0xe3595b, 1 - t)
          .fillRect(x, y, i % 3 === 0 ? 6 : 3, i % 3 === 0 ? 6 : 3)
      }
    }
    const snap = ENEMY_DEATH_PARTICLE_CONFIG.gridSnapPx
    for (const particle of this.combatFeedback.shatterParticles) {
      if (particle.roomId !== state.currentRoomId) continue
      const t = Math.min(1, particle.ageMs / particle.durationMs)
      const px = Math.round((particle.x - particle.size / 2) / snap) * snap
      const py = Math.round((particle.y - particle.size / 2) / snap) * snap
      this.combatParticles?.fillStyle(particle.color, 1 - t).fillRect(px, py, particle.size, particle.size)
    }
    this.drawThrownWeaponTrails(state, positionOf)
    if (this.roomFrame && this.backdropRoomId !== state.currentRoomId) {
      this.roomFrame.clear()
      drawRoomBackdrop(this.roomFrame, state.currentRoomId)
      this.backdropRoomId = state.currentRoomId
    }
    const currentRoom = state.rooms.find((room) => room.id === state.currentRoomId)
    this.roomTitle?.setText(currentRoom ? ROOM_NAMES[currentRoom.id] ?? currentRoom.id : 'NO ROOM')
    this.drawDoors(state)
    this.drawWalls(state)

    for (const worldObject of state.worldObjects) {
      const registeredView = this.objectViews.get(worldObject.id)
      if (!registeredView) {
        continue
      }

      const sprite = registeredView as Phaser.GameObjects.Image
      const label = this.labelById.get(worldObject.id)

      const objectState = displayState(worldObject)
      // A dormant object (a Boss before its intro, an Ambusher before its turn) is not drawn.
      const inCurrentRoom = worldObject.roomId === state.currentRoomId && !isDormant(worldObject)
      const alive = objectState.alive !== false
      const equipped =
        objectState.equippedBy !== null &&
        objectState.equippedBy !== undefined &&
        !objectState.thrown
      const rendered = positionOf(worldObject.id)
      const x = rendered?.x ?? (typeof objectState.x === 'number' ? objectState.x : 0)
      const y = rendered?.y ?? (typeof objectState.y === 'number' ? objectState.y : 0)

      let renderX = x
      let renderY = y
      let shouldFlip = objectState.flipX === true || objectState.facing === 'left'
      let holderAlive = true
      const isDefeatedPlayer = worldObject.metadata.role === 'player' && !alive && playerDeathView !== undefined
      const enemyDeathView = !alive ? this.combatFeedback.getEnemyDeathView(worldObject.id) : undefined
      const isDyingEnemy = enemyDeathView !== undefined
      if (isDefeatedPlayer) {
        renderX = playerDeathView.x
        renderY = playerDeathView.y
      } else if (isDyingEnemy) {
        renderX = enemyDeathView.x + enemyDeathView.jitterX
        renderY = enemyDeathView.y + enemyDeathView.jitterY
      }

      if (equipped && typeof objectState.equippedBy === 'string') {
        const holderObj = state.worldObjects.find((o) => o.id === objectState.equippedBy)
        if (holderObj) {
          const holderState = displayState(holderObj)
          holderAlive = holderState.alive !== false
          const holderRendered = positionOf(holderObj.id)
          const holderX = holderRendered?.x ?? (typeof holderState.x === 'number' ? holderState.x : x)
          const holderY = holderRendered?.y ?? (typeof holderState.y === 'number' ? holderState.y : y)
          const isHolderFacingLeft = holderState.facing === 'left'

          let attackOffsetX = 0
          if (typeof objectState.attackOffsetX === 'number') {
            attackOffsetX = objectState.attackOffsetX
          } else if (
            typeof objectState.attackElapsedMs === 'number' &&
            typeof objectState.attackDurationMs === 'number' &&
            objectState.attackDurationMs > 0
          ) {
            const maxDist =
              typeof objectState.weaponAttackDistance === 'number'
                ? objectState.weaponAttackDistance
                : GAME_WEAPON_CONFIG.attackDistance
            const translation =
              worldObject.metadata.kind === 'spear'
                ? computeSpearThrustTranslation(
                    objectState.attackElapsedMs,
                    objectState.attackDurationMs,
                    maxDist,
                  )
                : computeDaggerAttackTranslation(
                    objectState.attackElapsedMs,
                    objectState.attackDurationMs,
                    maxDist,
                  )
            attackOffsetX = isHolderFacingLeft ? -translation : translation
          }

          const holdX = typeof objectState.holdOffsetX === 'number' ? objectState.holdOffsetX : GAME_WEAPON_CONFIG.holdOffsetX
          const holdY = typeof objectState.holdOffsetY === 'number' ? objectState.holdOffsetY : GAME_WEAPON_CONFIG.holdOffsetY

          renderX = holderX + (isHolderFacingLeft ? -holdX : holdX) + attackOffsetX
          renderY = holderY + holdY
          shouldFlip = isHolderFacingLeft
        }
      }

      const role = worldObject.metadata.role === 'enemy' ? 'guard' : worldObject.metadata.role
      const kind = typeof worldObject.metadata.kind === 'string' ? worldObject.metadata.kind : undefined
      if (kind === 'plate') {
        this.setTexturePreservingSize(sprite, isPlatePressed(state, worldObject) ? 'plate-pressed' : 'plate')
      }
      const damageAge =
        this.combatFeedback.damage.get(worldObject.id) ??
        (equipped && typeof objectState.equippedBy === 'string'
          ? this.combatFeedback.damage.get(objectState.equippedBy)
          : undefined)
      const spriteExt = sprite as Phaser.GameObjects.Image & {
        setTint?: (color: number) => void
        clearTint?: () => void
        setAlpha?: (alpha: number) => void
      }
      if (enemyDeathView?.isOverloading) {
        spriteExt.setTint?.(Math.floor(state.simulationTick / 2) % 2 === 0 ? 0xffffff : DAMAGE_TINT)
      } else if (damageAge !== undefined && damageAge < DAMAGE_RED_DURATION_MS) {
        spriteExt.setTint?.(DAMAGE_TINT)
      } else if (isOneHitGuard(worldObject, state)) {
        spriteExt.setTint?.(ONE_HIT_GUARD_TINT)
      } else if (isMeleeImmune(worldObject)) {
        spriteExt.setTint?.(MELEE_IMMUNE_TINT)
      } else {
        spriteExt.clearTint?.()
      }
      if ((kind === 'arrow' || kind === 'blade') && typeof sprite.setAngle === 'function') {
        sprite.setAngle(typeof objectState.angle === 'number' ? objectState.angle : 0)
      }
      if (kind === 'archer') {
        this.setTexturePreservingSize(sprite, archerTexture(objectState, state.simulationTick, isDyingEnemy))
      } else if (kind === 'rat') {
        this.setTexturePreservingSize(sprite, ratTexture({
          moving: !isDyingEnemy && this.hasMovedSinceLastFrame(worldObject.id, x, y),
          tick: state.simulationTick,
          attackAge: this.combatFeedback.attacks.get(worldObject.id),
          dazed: typeof objectState.dazedRemainingMs === 'number' && objectState.dazedRemainingMs > 0,
          dying: isDyingEnemy,
        }))
        this.lastPositionById.set(worldObject.id, { x, y })
      } else if (((role === 'player' || role === 'guard') && kind === undefined && !isPassiveGuard(worldObject)) || kind === 'boss') {
        const moving = !isDefeatedPlayer && !isDyingEnemy && this.hasMovedSinceLastFrame(worldObject.id, x, y)
        const step = moving ? [0, 1, 0, 2][Math.floor(state.simulationTick / 7) % 4] : 0
        const attackAge = this.combatFeedback.attacks.get(worldObject.id)
        const isGuardOrBoss = role === 'guard' || kind === 'boss'
        const texture = isDefeatedPlayer
          ? (playerDeathView.textureKey ?? PLAYER_TEXTURE_KEY)
          : isDyingEnemy
            ? GUARD_TEXTURE_KEY
            : role === 'player' && inputMode === 'command'
              ? commandPoseTextureKey(accPreview)
            : role === 'player' && isSwingingEquippedWeapon(state, worldObject.id)
              ? PLAYER_ATTACK_POSE_TEXTURE_KEY
            : role === 'player' && this.executePose.active
              ? PLAYER_EXECUTE_POSE_TEXTURE_KEY
            : isGuardOrBoss && objectState.preAttacking === true
              ? 'guard-pre-attack'
              : isGuardOrBoss && attackAge !== undefined
                ? (attackAge < 110 ? 'guard-attack' : 'guard-recover')
                : step === 0 ? (role === 'player' ? PLAYER_TEXTURE_KEY : GUARD_TEXTURE_KEY)
                : `${role}-step-${step === 1 ? 'a' : 'b'}`
        this.setTexturePreservingSize(sprite, kind === 'boss'
          ? bossTexture(
              texture,
              objectState.preAttacking ? 'retreat' : objectState.bossMode,
              isDyingEnemy,
              isBossAsleep(objectState.spawnHoldMs),
            )
          : texture)
        this.lastPositionById.set(worldObject.id, { x, y })
      }
      // Anchor the horizontal texture at its grip, mirroring the grip with facing.
      const isThrownWeapon = worldObject.metadata.role === 'weapon' && !equipped && Boolean(objectState.thrown)
      if (typeof sprite.setAngle === 'function' && worldObject.metadata.role === 'weapon') {
        const vx = typeof objectState.vx === 'number' ? objectState.vx : 0
        const vy = typeof objectState.vy === 'number' ? objectState.vy : 0
        const angle = isThrownWeapon
          ? computeThrownWeaponAngle(
              kind,
              vx,
              vy,
              x,
              y,
              objectState.thrown as { targetX?: number; targetY?: number },
              state.simulationTick,
              SIMULATION_TICK_MS,
            )
          : 0
        sprite.setAngle(angle)
        sprite.setOrigin(equipped ? (shouldFlip ? 0.75 : 0.25) : 0.5, 0.5)
      }
      sprite.setPosition(renderX, renderY)
      const visible = inCurrentRoom && alive && (!equipped || holderAlive)
      const spriteVisible = inCurrentRoom && (alive || isDefeatedPlayer || isDyingEnemy) && (!equipped || holderAlive)
      sprite.setVisible(spriteVisible)
      const flickerAge = damageAge ?? (enemyDeathView?.isOverloading ? state.simulationTick * SIMULATION_TICK_MS : undefined)
      if (spriteVisible && flickerAge !== undefined && inputMode !== 'command') {
        const flickerOff = Math.floor(flickerAge / DAMAGE_FLICKER_INTERVAL_MS) % 2 === 1
        spriteExt.setAlpha?.(flickerOff ? DAMAGE_FLICKER_ALPHA : 1)
      } else {
        spriteExt.setAlpha?.(1)
      }

      if (typeof sprite.setFlipX === 'function') {
        sprite.setFlipX(kind === 'arrow' || kind === 'blade' || isThrownWeapon ? false : shouldFlip)
      }

      const isWeapon = worldObject.metadata.role === 'weapon' || worldObject.id === WORLD_OBJECT_IDS.dagger
      const dw = typeof objectState.displayWidth === 'number' ? objectState.displayWidth : (isWeapon ? 72 : 176)
      const dh = typeof objectState.displayHeight === 'number' ? objectState.displayHeight : (isWeapon ? 72 : 176)
      const effectiveDh = isWeapon && equipped ? Math.round(dh * 0.8) : dh

      if (isWeapon && equipped) {
        sprite.setDisplaySize(Math.round(dw * 0.8), effectiveDh)
      } else if (isWeapon) {
        sprite.setDisplaySize(dw, dh)
      }

      const labelOffsetY = effectiveDh / 2 + 4

      if (label) {
        const objectName = typeof worldObject.metadata.name === 'string'
          ? worldObject.metadata.name
          : worldObject.id
        const isItem = isWeapon || worldObject.metadata.role === 'item'

        if (isItem && equipped) {
          const holderObj = state.worldObjects.find((o) => o.id === objectState.equippedBy)
          if (holderObj) {
            const holderState = displayState(holderObj)
            const holderRendered = positionOf(holderObj.id)
            const holderX = holderRendered?.x ?? (typeof holderState.x === 'number' ? holderState.x : x)
            const holderY = holderRendered?.y ?? (typeof holderState.y === 'number' ? holderState.y : y)
            const holderName = typeof holderObj.metadata.name === 'string'
              ? holderObj.metadata.name
              : holderObj.id
            const holderLabel = this.labelById.get(holderObj.id)
            const holderDisplayHeight =
              typeof holderState.displayHeight === 'number'
                ? holderState.displayHeight
                : holderObj.metadata.role === 'weapon' ? 72 : 176
            const holderOffsetY = holderDisplayHeight / 2 + 4

            if (holderLabel) {
              holderLabel
                .setText(holderName)
                .setOrigin(0.5, 1)
                .setPosition(holderX, this.overlayOffsetY + holderY - holderOffsetY)
                .setScale(1)
                .setAlpha(1)
                .setColor(nameTagColorForHealth(holderState.health, holderState.maxHealth))
            }

            label
              .setText(`,${objectName}`)
              .setOrigin(0, 1)
              .setPosition(
                holderX + (holderLabel?.width ?? 0) / 2,
                this.overlayOffsetY + holderY - holderOffsetY,
              )
              .setScale(1)
              .setAlpha(1)
              .setColor(TEXT_COLOR)
              .setVisible(visible && worldObject.metadata.hidden !== true)
            continue
          }
        }

        label
          .setText(objectName)
          .setOrigin(0.5, 1)
          .setPosition(renderX, this.overlayOffsetY + renderY - labelOffsetY)
          .setScale(1)
          .setAlpha(1)
          .setColor(nameTagColorForHealth(objectState.health, objectState.maxHealth))
          .setVisible(visible && worldObject.metadata.hidden !== true)
      }
    }
  }

  setOverlayOffsetY(offsetY: number): void {
    this.overlayOffsetY = offsetY
  }

  /** The sprite and name label drawn for a World Object, if it has any. */
  getObjectDisplay(id: string): { sprite?: Phaser.GameObjects.Image; label?: Phaser.GameObjects.Text } {
    return { sprite: this.spriteById.get(id), label: this.labelById.get(id) }
  }

  getOverlayElements(): readonly Phaser.GameObjects.GameObject[] {
    const elements: Phaser.GameObjects.GameObject[] = []
    if (this.roomTitle) elements.push(this.roomTitle)
    for (const label of this.labelById.values()) {
      elements.push(label)
    }
    for (const doorLabel of this.doorLabels) {
      if (doorLabel) elements.push(doorLabel)
    }
    return elements
  }

  destroy(): void {
    for (const sprite of this.spriteById.values()) {
      sprite.destroy()
    }
    for (const label of this.labelById.values()) {
      label.destroy()
    }

    this.combatFeedback.clear()
    this.combatParticles?.destroy()
    this.combatParticles = undefined
    this.lastPositionById.clear()
    this.spriteById.clear()
    this.labelById.clear()
    this.objectViews.clear()
    this.roomTitle?.destroy()
    this.roomFrame?.destroy()
    this.doorFrame?.destroy()
    for (const label of this.doorLabels) {
      label.destroy()
    }
    this.doorLabels.length = 0
    this.doorKey = ''
    this.wallGraphics?.destroy()
    this.wallGraphics = undefined
    this.wallRoomId = undefined
    this.scene = undefined
    this.roomTitle = undefined
    this.roomFrame = undefined
    this.doorFrame = undefined
  }

  private drawThrownWeaponTrails(
    state: WorldState,
    positionOf: (objectId: string) => { x: number; y: number } | undefined,
  ): void {
    if (!this.combatParticles) return
    for (const object of state.worldObjects) {
      if (object.metadata.role !== 'weapon' || object.roomId !== state.currentRoomId) continue
      const objState = displayState(object)
      if (objState.alive === false || !objState.thrown) continue
      const vx = typeof objState.vx === 'number' ? objState.vx : 0
      const vy = typeof objState.vy === 'number' ? objState.vy : 0
      const speed = Math.hypot(vx, vy)
      if (speed <= 10) continue
      const pos = positionOf(object.id)
      const x = pos?.x ?? (typeof objState.x === 'number' ? objState.x : 0)
      const y = pos?.y ?? (typeof objState.y === 'number' ? objState.y : 0)
      const nx = vx / speed
      const ny = vy / speed
      for (let i = 1; i <= 3; i++) {
        const tx = Math.round((x - nx * i * 14) / 3) * 3
        const ty = Math.round((y - ny * i * 14) / 3) * 3
        const size = i === 1 ? 6 : 4
        this.combatParticles.fillStyle(0xd6d6d6, 0.7 - i * 0.18).fillRect(tx, ty, size, size)
      }
    }
  }

  private setTexturePreservingSize(sprite: Phaser.GameObjects.Image, texture: string): void {
    if (typeof sprite.setTexture === 'function' && sprite.texture.key !== texture) {
      const w = sprite.displayWidth
      const h = sprite.displayHeight
      sprite.setTexture(texture).setDisplaySize(w, h)
    }
  }

  /** Draws the current room's walls as stone blocks with a lit top edge and mortar lines, once per room. */
  private drawWalls(state: WorldState): void {
    if (!this.wallGraphics || this.wallRoomId === state.currentRoomId) {
      return
    }
    this.wallRoomId = state.currentRoomId
    const graphics = this.wallGraphics.clear()
    const room = state.rooms.find((candidate) => candidate.id === state.currentRoomId)
    for (const wall of room?.walls ?? []) {
      const left = wall.x - wall.width / 2
      const top = wall.y - wall.height / 2
      graphics.fillStyle(0x1b2529, 1).fillRect(left - 3, top - 3, wall.width + 6, wall.height + 6)
      graphics.fillStyle(0x3a4c53, 1).fillRect(left, top, wall.width, wall.height)
      graphics.fillStyle(0x56707a, 1).fillRect(left, top, wall.width, Math.min(8, wall.height))
      graphics.fillStyle(0x2b3a40, 1)
      for (let row = top + 24; row < top + wall.height - 4; row += 24) {
        graphics.fillRect(left, row, wall.width, 3)
        const offset = ((row - top) / 24) % 2 === 0 ? 0 : 24
        for (let column = left + 24 + offset; column < left + wall.width - 4; column += 48) {
          graphics.fillRect(column, row - 21, 3, 21)
        }
      }
    }
  }

  /**
   * Draws a doorway through the wall for each Exit of the current room (barred while locked), and an open doorway on
   * the wall the player came in through for each Exit elsewhere that leads here, so neighbouring rooms line up.
   */
  private drawDoors(state: WorldState): void {
    const room = state.rooms.find((candidate) => candidate.id === state.currentRoomId)
    const exits = room?.exits ?? []
    const open = exits.map((exit) => (room ? isExitOpen(state, room, exit) : true))
    const entrances = room ? entrancesOf(state, room.id) : []
    const key = `${room?.id}|${exits.map((exit, i) => `${exit.label}@${exit.x},${exit.y}:${open[i]}`).join(';')}|${entrances
      .map((entrance) => `${entrance.side}@${entrance.along}`)
      .join(';')}`
    if (key === this.doorKey || !this.doorFrame) {
      return
    }
    this.doorKey = key

    const frame = this.doorFrame.clear()
    for (const entrance of entrances) {
      drawDoorway(frame, entrance.side, entrance.along, 'entrance')
    }
    exits.forEach((exit, index) => {
      const { x, y } = exit
      const isOpen = open[index]
      const side = room ? exitSideOf(room, exit) : 'right'
      drawDoorway(frame, side, side === 'left' || side === 'right' ? y : x, isOpen ? 'open' : 'locked')

      let label = this.doorLabels[index]
      if (!label && this.scene) {
        label = this.scene.add
          .text(x, y + 100, '', {
            fontFamily: '"Press Start 2P", monospace',
            fontSize: 16,
            color: TEXT_COLOR,
            align: 'center',
            stroke: '#000000',
            strokeThickness: 3,
          })
          .setOrigin(0.5, 0)
          .setDepth(2)
        this.doorLabels[index] = label
      }
      if (label) {
        label.setText(isOpen ? exit.label : `${exit.label}\nLOCKED`).setVisible(true)
        // Keep long room names inside the room's right wall.
        const centreX = Math.min(x, ROOM_LAYOUT.right - label.width / 2)
        label.setPosition(centreX, this.overlayOffsetY + y + 92)
      }
    })
    for (const label of this.doorLabels.slice(exits.length)) {
      label.setVisible(false)
    }
  }

  /** Whether the object is drawn somewhere else than in the last frame, which picks a walking frame. */
  private hasMovedSinceLastFrame(objectId: string, x: number, y: number): boolean {
    const previous = this.lastPositionById.get(objectId)
    return previous !== undefined && Math.hypot(x - previous.x, y - previous.y) > 0.01
  }

  private textureKeyFor(worldObject: WorldObject): string | undefined {
    if (looksLikeDummy(worldObject)) {
      return DUMMY_TEXTURE_KEY
    }
    const kind = worldObject.metadata.kind
    if (typeof kind === 'string' && KIND_TEXTURES[kind]) {
      return KIND_TEXTURES[kind]
    }
    if (worldObject.id === WORLD_OBJECT_IDS.boulder || worldObject.id === 'boulder') {
      return BOULDER_TEXTURE_KEY
    }
    switch (worldObject.metadata.role) {
      case 'player':
        return PLAYER_TEXTURE_KEY
      case 'enemy':
      case 'guard':
        return GUARD_TEXTURE_KEY
      case 'weapon':
        return DAGGER_TEXTURE_KEY
      case 'object':
        return BOULDER_TEXTURE_KEY
      default:
        return undefined
    }
  }
}

/** Where Exits in other rooms that lead into `roomId` come in: the opposite wall, at the same place along it. */
function entrancesOf(state: WorldState, roomId: string): { side: ExitSide; along: number }[] {
  const entrances: { side: ExitSide; along: number }[] = []
  for (const other of state.rooms) {
    if (other.id === roomId) continue
    for (const exit of other.exits) {
      if (exit.targetRoomId !== roomId || exit.endsGame) continue
      const side = oppositeSide(exitSideOf(other, exit))
      entrances.push({ side, along: side === 'left' || side === 'right' ? exit.y : exit.x })
    }
  }
  return entrances
}
