import { BasicWorldObject } from '../domain/BasicWorldObject.ts'
import type { Room } from '../domain/Room.ts'
import { assertValidRoom } from '../domain/Room.ts'
import type { WorldObject } from '../domain/WorldObject.ts'
import type { WorldState } from '../domain/WorldState.ts'
import { defaultColliderTags } from '../domain/ColliderTag.ts'
import { defaultMvLimit } from '../domain/MvLimit.ts'
import { weaponIdForKind } from '../domain/WeaponDefinition.ts'
import { PHYSICS_ATTR_KEYS, type PhysicsAttrOverride } from '../domain/PhysicsAttr.ts'
import { ALWAYS_ACTIVE_BEHAVIOR } from '../processes/BehaviorRule.ts'
import {
  ROOM_IDS,
  ROOM_NAMES,
  PROCESS_IDS,
  ROOM_LAYOUT,
  CHARACTER_SIZE,
  CHARACTER_BASE_SIZE,
  DAGGER_SIZE,
  BOULDER_SIZE,
  BOULDER_BASE_SIZE,
  MAX_HEALTH,
  GAME_WEAPON_CONFIG,
} from './roomConstants.ts'
import { ROOM_OBJECTS, type RoomObjectConfig, type WorldObjectRole } from './room.ts'
import { ARCHER_CONFIG, arrowIdsFor, arrowNamesFor } from './archerConstants.ts'
import { BOSS_CONFIG, bladeIdsFor } from './bossConstants.ts'

const ROOM_BOUNDS = {
  left: ROOM_LAYOUT.left,
  top: ROOM_LAYOUT.top,
  right: ROOM_LAYOUT.right,
  bottom: ROOM_LAYOUT.bottom,
}

const alwaysActiveRule = (processDefinitionId: string) => ({
  condition: ALWAYS_ACTIVE_BEHAVIOR,
  processDefinitionId,
})

function createRoomWorldObject(
  roomId: string,
  id: string,
  metadata: WorldObject['metadata'],
  behaviorRules: WorldObject['behaviorRules'],
  state: WorldObject['state'],
): WorldObject {
  return new BasicWorldObject(id, roomId, metadata, behaviorRules, state)
}

function physicsAttrState(obj: RoomObjectConfig): PhysicsAttrOverride {
  const attrs: PhysicsAttrOverride = {}
  for (const key of PHYSICS_ATTR_KEYS) {
    const value = obj[key]
    if (typeof value === 'number') {
      attrs[key] = value
    }
  }
  return attrs
}

export function resolveScale(
  obj: RoomObjectConfig,
  baseDisplayWidth: number,
  baseDisplayHeight: number,
): { scaleX: number; scaleY: number } {
  const scaleX =
    obj.scaleX ?? (typeof obj.displayWidth === 'number' ? obj.displayWidth / baseDisplayWidth : 1)
  const scaleY =
    obj.scaleY ?? (typeof obj.displayHeight === 'number' ? obj.displayHeight / baseDisplayHeight : 1)
  return { scaleX, scaleY }
}

export function computeCollisionSize(
  role: WorldObjectRole,
  scaleX: number,
  scaleY: number,
  explicitWidth?: number,
  explicitHeight?: number,
): { width: number; height: number } {
  const minSize = role === 'weapon' ? 12 : 16

  if (typeof explicitWidth === 'number' && typeof explicitHeight === 'number') {
    return {
      width: Math.max(minSize, Math.round(explicitWidth)),
      height: Math.max(minSize, Math.round(explicitHeight)),
    }
  }

  if (role === 'weapon') {
    return {
      width: Math.max(minSize, Math.round(DAGGER_SIZE.width * scaleX)),
      height: Math.max(minSize, Math.round(DAGGER_SIZE.height * scaleY)),
    }
  }

  if (role === 'object') {
    return {
      width: Math.max(16, Math.round(BOULDER_SIZE.width * scaleX)),
      height: Math.max(16, Math.round(BOULDER_SIZE.height * scaleY)),
    }
  }

  return {
    width: Math.max(16, Math.round(CHARACTER_SIZE.width * scaleX)),
    height: Math.max(16, Math.round(CHARACTER_SIZE.height * scaleY)),
  }
}

/**
 * The collider size an object gets in the world. A circle uses `colliderWidth` as its diameter, so its
 * box is square; everything else is `computeCollisionSize`.
 */
export function computeColliderSize(
  role: WorldObjectRole,
  scaleX: number,
  scaleY: number,
  obj: Pick<RoomObjectConfig, 'colliderShape' | 'colliderWidth' | 'colliderHeight'>,
): { width: number; height: number } {
  const size = computeCollisionSize(role, scaleX, scaleY, obj.colliderWidth, obj.colliderHeight)
  return obj.colliderShape === 'circle' ? { width: size.width, height: size.width } : size
}

/** State fields for a collider; `shape` is only stored for non-box shapes so box objects keep their saved form. */
function colliderState(obj: RoomObjectConfig, width: number, height: number) {
  return {
    width,
    height,
    ...(obj.colliderShape === 'circle' ? { shape: 'circle' as const } : {}),
    collisionBox: { width, height },
    colliderWidth: obj.colliderWidth ?? width,
    colliderHeight: obj.colliderShape === 'circle' ? (obj.colliderWidth ?? width) : (obj.colliderHeight ?? height),
  }
}

/** The fields every placed World Object shares: position, physics attributes, collider and display size. */
function placedBodyState(obj: RoomObjectConfig, width: number, height: number, scaleX: number, scaleY: number) {
  return {
    x: obj.x,
    y: obj.y,
    ...physicsAttrState(obj),
    ...colliderState(obj, width, height),
    displayWidth: obj.displayWidth,
    displayHeight: obj.displayHeight,
    scaleX,
    scaleY,
    mvLimit: obj.mvLimit ?? defaultMvLimit(obj.role),
  }
}

/**
 * The arrows an archer shoots. They wait Destroyed (out of sight and unnamed) until fired; a flying arrow is named
 * (`arrow1`…) and listable, so `acc` can send it somewhere else.
 */
function createArrows(archer: RoomObjectConfig, roomId: string): WorldObject[] {
  const { width, height } = ARCHER_CONFIG.arrowSize
  const names = arrowNamesFor(archer.id)
  return arrowIdsFor(archer.id).map((id, index) =>
    createRoomWorldObject(
      roomId,
      id,
      // No collider tags: nothing collides with an arrow. `ArrowFlightProcess` flies it, or the Throw once `acc`-ed.
      { name: names[index], role: 'object', kind: 'arrow', discoverable: true, colliderTags: [] },
      [alwaysActiveRule(PROCESS_IDS.arrow)],
      {
        x: archer.x,
        y: archer.y,
        width,
        height,
        displayWidth: 64,
        displayHeight: 64,
        alive: false,
        destroyed: true,
        flightVx: 0,
        flightVy: 0,
        angle: 0,
        travelled: 0,
        shooterId: archer.id,
      },
    ),
  )
}

/**
 * The Blades a Boss launches: listable, nameable Weapon-tagged objects (so `acc` can send them back and they hurt
 * by Impact Damage), but not Weapons the player can pick up. They wait Destroyed in the pool, named only once
 * launched, and are reused after they end.
 */
function createBlades(boss: RoomObjectConfig, roomId: string): WorldObject[] {
  const { width, height } = BOSS_CONFIG.bladeSize
  return bladeIdsFor(boss.id).map((id) =>
    createRoomWorldObject(
      roomId,
      id,
      {
        name: id,
        role: 'object',
        kind: 'blade',
        discoverable: true,
        colliderTags: [
          {
            class: 'weapon',
            impactDamage: BOSS_CONFIG.bladeImpactDamage,
            returnedImpactDamage: BOSS_CONFIG.returnedBladeImpactDamage,
          },
        ],
      },
      [alwaysActiveRule(PROCESS_IDS.blade)],
      {
        x: boss.x,
        y: boss.y,
        width,
        height,
        collisionBox: { width, height },
        colliderWidth: width,
        colliderHeight: height,
        displayWidth: BOSS_CONFIG.bladeDisplaySize,
        displayHeight: BOSS_CONFIG.bladeDisplaySize,
        // Its speed comes from the Boss's launch, a Throw with its own `speed` (`BossProcess.launchBlade`).
        mass: 1,
        vx: 0,
        vy: 0,
        mvLimit: 1,
        alive: false,
        destroyed: true,
        discovered: true,
        thrown: null,
        angle: 0,
        immuneId: boss.id,
      },
    ),
  )
}

/** The rule and state an Ambusher starts with: dormant until its ambush springs. Empty for any other object. */
const ambushRules = (obj: RoomObjectConfig) => (obj.ambush ? [alwaysActiveRule(PROCESS_IDS.ambush)] : [])
const ambushState = (obj: RoomObjectConfig): Record<string, WorldObject['state']> =>
  obj.ambush ? { ambush: { ...obj.ambush }, dormant: true } : {}

/** A Target Dummy: Collides like a Character and has Health like one, but no behavior of its own. */
function createTargetDummy(obj: RoomObjectConfig, roomId: string): WorldObject {
  const { scaleX, scaleY } = resolveScale(obj, CHARACTER_BASE_SIZE.width, CHARACTER_BASE_SIZE.height)
  const { width, height } = computeColliderSize('enemy', scaleX, scaleY, obj)
  const maxHealth = obj.maxHealth ?? MAX_HEALTH
  return createRoomWorldObject(
    roomId,
    obj.id,
    { name: obj.name ?? obj.id, role: 'object', kind: 'dummy', discoverable: true, colliderTags: [{ class: 'character' }] },
    ambushRules(obj),
    {
      ...placedBodyState(obj, width, height, scaleX, scaleY),
      ...ambushState(obj),
      ...(obj.meleeImmune ? { meleeImmune: true } : {}),
      health: maxHealth,
      maxHealth,
      alive: true,
      discovered: true,
    },
  )
}

/** What the Boss's attack state machine needs from the start. */
function bossStartState(bossId: string) {
  return {
    bladeIds: bladeIdsFor(bossId),
    strikeReach: BOSS_CONFIG.strikeReach as number,
    bossMode: 'chase',
    bossModeElapsedMs: 0,
    /** The Boss stands still this long once it comes into play. */
    spawnHoldMs: BOSS_CONFIG.spawnHoldMs as number,
    /** Rolled on the Boss's first chasing tick. */
    chaseRemainingMs: null as number | null,
    phaseDiff: 0,
    wavesFired: 0,
    volleyRules: [] as string[],
    dashDirX: 1,
    dashDirY: 0,
    dashCrashSequence: 0,
    vx: 0,
    vy: 0,
  }
}

function enemyProcessId(obj: RoomObjectConfig): string {
  if (obj.kind === 'archer') {
    return PROCESS_IDS.archer
  }
  if (obj.kind === 'rat') {
    return PROCESS_IDS.rat
  }
  return obj.kind === 'boss' ? PROCESS_IDS.boss : PROCESS_IDS.guard
}

/** Builds the World Objects described by `objects`, all placed in `roomId`; archers bring their arrows. */
export function createRoomObjects(objects: readonly RoomObjectConfig[], roomId: string): WorldObject[] {
  return objects.flatMap((obj) => {
    if (obj.kind === 'archer') {
      return [createRoomObject(obj, roomId), ...createArrows(obj, roomId)]
    }
    return obj.kind === 'boss' ? [createRoomObject(obj, roomId), ...createBlades(obj, roomId)] : [createRoomObject(obj, roomId)]
  })
}

function createRoomObject(obj: RoomObjectConfig, roomId: string): WorldObject {
  if (obj.role === 'player') {
    const { scaleX, scaleY } = resolveScale(obj, CHARACTER_BASE_SIZE.width, CHARACTER_BASE_SIZE.height)
    const { width, height } = computeColliderSize('player', scaleX, scaleY, obj)
    return createRoomWorldObject(
      roomId,
      obj.id,
      { name: 'hacker', role: 'player', discoverable: false, colliderTags: defaultColliderTags('player') },
      [alwaysActiveRule(PROCESS_IDS.player)],
      {
        ...placedBodyState(obj, width, height, scaleX, scaleY),
        speed: typeof obj.speed === 'object' && obj.speed !== null
          ? {
            acceleration: obj.speed.acceleration,
            frictionAcceleration: obj.speed.frictionAcceleration ?? 1200,
            turnaroundAcceleration: obj.speed.turnaroundAcceleration,
            maxSpeed: obj.speed.maxSpeed,
            ...(obj.speed.movementMode !== undefined ? { movementMode: obj.speed.movementMode } : {}),
          }
          : obj.speed !== undefined
            ? obj.speed
            : {
              acceleration: 800,
              frictionAcceleration: 1200,
              turnaroundAcceleration: 1600,
              maxSpeed: 240,
            },
        maxSpeed: typeof obj.speed === 'object' && obj.speed !== null
          ? obj.speed.maxSpeed
          : (typeof obj.speed === 'number' ? obj.speed : 240),
        acceleration: typeof obj.speed === 'object' && obj.speed !== null ? obj.speed.acceleration : 800,
        frictionAcceleration: typeof obj.speed === 'object' && obj.speed !== null
          ? (obj.speed.frictionAcceleration ?? 1200)
          : 1200,
        turnaroundAcceleration: typeof obj.speed === 'object' && obj.speed !== null ? obj.speed.turnaroundAcceleration : 1600,
        vx: 0,
        vy: 0,
        health: obj.maxHealth ?? MAX_HEALTH,
        maxHealth: obj.maxHealth ?? MAX_HEALTH,
        alive: true,
        discovered: true,
        weaponId: null,
        attackCooldownMs: 0,
        moveX: 0,
        moveY: 0,
        facing: 'right',
      },
    )
  }

  if (obj.role === 'weapon') {
    const { scaleX, scaleY } = resolveScale(obj, DAGGER_SIZE.width, DAGGER_SIZE.height)
    const { width, height } = computeCollisionSize('weapon', scaleX, scaleY, obj.colliderWidth, obj.colliderHeight)
    return createRoomWorldObject(
      roomId,
      obj.id,
      {
        name: obj.name ?? obj.id,
        role: 'weapon',
        weaponId: weaponIdForKind(obj.kind),
        ...(obj.kind ? { kind: obj.kind } : {}),
        discoverable: true,
        colliderTags: defaultColliderTags('weapon'),
      },
      [alwaysActiveRule(PROCESS_IDS.dagger)],
      {
        ...placedBodyState(obj, width, height, scaleX, scaleY),
        discovered: true,
        equippedBy: null,
        attackDurationMs: 0,
        attackElapsedMs: 0,
        attackOffsetX: 0,
        weaponAttackDistance: obj.attackDistance ?? GAME_WEAPON_CONFIG.attackDistance,
        weaponAttackDurationMs: obj.attackDurationMs ?? GAME_WEAPON_CONFIG.attackDurationMs,
        holdOffsetX: obj.holdOffsetX ?? GAME_WEAPON_CONFIG.holdOffsetX,
        holdOffsetY: obj.holdOffsetY ?? GAME_WEAPON_CONFIG.holdOffsetY,
        ...(obj.strikeDamage !== undefined ? { weaponStrikeDamage: obj.strikeDamage } : {}),
      },
    )
  }

  if (obj.kind === 'dummy') {
    return createTargetDummy(obj, roomId)
  }

  if (obj.role === 'object') {
    const { scaleX, scaleY } = resolveScale(obj, BOULDER_BASE_SIZE.width, BOULDER_BASE_SIZE.height)
    const { width, height } = computeColliderSize('object', scaleX, scaleY, obj)
    return createRoomWorldObject(
      roomId,
      obj.id,
      {
        name: obj.name ?? obj.id,
        role: 'object',
        discoverable: true,
        ...(obj.kind ? { kind: obj.kind } : {}),
        // A pressure plate lies flat: everything passes over it.
        colliderTags: obj.kind === 'plate' ? [{ class: 'floor' }] : defaultColliderTags('object'),
      },
      obj.kind === 'plate' ? [] : [alwaysActiveRule(PROCESS_IDS.boulder)],
      {
        ...placedBodyState(obj, width, height, scaleX, scaleY),
        discovered: true,
        alive: true,
      },
    )
  }

  // Default to enemy/guard
  const { scaleX, scaleY } = resolveScale(obj, CHARACTER_BASE_SIZE.width, CHARACTER_BASE_SIZE.height)
  const resolvedRole = obj.role === 'guard' ? 'enemy' : (obj.role ?? 'enemy')
  const { width, height } = computeColliderSize(resolvedRole, scaleX, scaleY, obj)
  return createRoomWorldObject(
    roomId,
    obj.id,
    {
      name: obj.name ?? obj.id,
      role: resolvedRole,
      discoverable: true,
      ...(obj.kind ? { kind: obj.kind } : {}),
      colliderTags: defaultColliderTags('enemy'),
    },
    [...ambushRules(obj), alwaysActiveRule(enemyProcessId(obj))],
    {
      ...placedBodyState(obj, width, height, scaleX, scaleY),
      speed: typeof obj.speed === 'number' ? obj.speed : 210,
      health: obj.maxHealth ?? MAX_HEALTH,
      maxHealth: obj.maxHealth ?? MAX_HEALTH,
      alive: true,
      discovered: true,
      weaponId: 'guard-strike',
      ...(obj.strikeDamage !== undefined ? { strikeDamage: obj.strikeDamage } : {}),
      ...(obj.chaseStartX !== undefined ? { chaseStartX: obj.chaseStartX } : {}),
      attackCooldownMs: 0,
      alerted: false,
      chasing: false,
      attacking: false,
      facing: 'right',
      ...(obj.passive ? { passive: true } : {}),
      ...ambushState(obj),
      ...(obj.kind === 'archer' ? { arrowIds: arrowIdsFor(obj.id) } : {}),
      ...(obj.kind === 'boss' ? { ...bossStartState(obj.id) } : {}),
    },
  )
}


export function createInitialWorldState(objects: RoomObjectConfig[] = ROOM_OBJECTS): WorldState {
  const worldObjects = createRoomObjects(objects, ROOM_IDS.main)

  const firstRoom: Room = {
    id: ROOM_IDS.main,
    objectIds: worldObjects.map((o) => o.id),
    exits: [{ targetRoomId: ROOM_IDS.end, label: 'next', ...ROOM_LAYOUT.exit, endsGame: true }],
    state: { name: ROOM_NAMES[ROOM_IDS.main], width: ROOM_LAYOUT.width, height: ROOM_LAYOUT.height },
    bounds: ROOM_BOUNDS,
  }

  const secondRoom: Room = {
    id: ROOM_IDS.end,
    objectIds: [],
    exits: [],
    state: { name: ROOM_NAMES[ROOM_IDS.end], width: ROOM_LAYOUT.width, height: ROOM_LAYOUT.height },
    bounds: ROOM_BOUNDS,
  }

  assertValidRoom(firstRoom)
  assertValidRoom(secondRoom)

  return {
    rooms: [firstRoom, secondRoom],
    worldObjects,
    processInstances: [],
    currentRoomId: ROOM_IDS.main,
    commandHistory: [],
    simulationTick: 0,
    outcome: 'playing',
  }
}

