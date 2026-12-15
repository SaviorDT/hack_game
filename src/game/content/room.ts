import {
  DEFAULT_PREFABS,
  applyPrefabToObject,
  inferPrefabId,
} from '../domain/Prefab.ts'

export type PlayerMovementMode = 'acceleration' | 'constant'

export interface PlayerSpeedConfig {
  acceleration: number
  frictionAcceleration: number
  turnaroundAcceleration: number
  maxSpeed: number
  movementMode?: PlayerMovementMode
}

/** Per-object physics values; unset fields fall back to the global defaults. */
export interface PhysicsAttrConfig {
  drag?: number
  mass?: number
  max_velocity?: number
  restitution?: number
  friction?: number
}

export type WorldObjectRole = 'player' | 'enemy' | 'weapon' | 'object' | 'guard'

export interface RoomObjectConfig extends PhysicsAttrConfig {
  id: string
  role: WorldObjectRole
  x: number
  y: number
  displayWidth: number
  displayHeight: number
  scaleX?: number
  scaleY?: number
  speed?: number | PlayerSpeedConfig
  maxHealth?: number
  attackDistance?: number
  attackDurationMs?: number
  holdOffsetX?: number
  holdOffsetY?: number
  colliderWidth?: number
  colliderHeight?: number
  /** Outline of the collider; a `circle` uses `colliderWidth` as its diameter. Defaults to `box`. */
  colliderShape?: 'box' | 'circle'
  /** Shown and typed name when it differs from `id` (ids are unique across all rooms). */
  name?: string
  /** An enemy that never moves or attacks, such as a training dummy. */
  passive?: boolean
  /** How many more times it can be the source of an `acc` Throw; `-1` is unlimited. Defaults: 1 for a Weapon, else -1. */
  mvLimit?: number
  /** Health a guard's melee hit takes from its target; defaults to the guard-strike weapon's damage. */
  strikeDamage?: number
  /** A Target Dummy that held-weapon attacks cannot hurt; a Weapon in flight still does. */
  meleeImmune?: boolean
  /** A plain guard chases once the player's x reaches this; defaults to `ROOM_LAYOUT.guardChaseStartX`. */
  chaseStartX?: number
  /** A special object: a pushable `crate`, a pressure `plate`, an `archer` or `rat` enemy, a Target `dummy`, or a `boss`. */
  kind?: 'crate' | 'plate' | 'archer' | 'dummy' | 'boss' | 'spear' | 'rat'
  /** An Ambusher: dormant until a Weapon is thrown at `triggerId`, then appears on its turn (`order`, from 0): at `wall` near the player, `behindPlayer`, or else where it is placed; with `afterCatch`, only once it is caught. */
  ambush?: { wall?: 'top' | 'left' | 'bottom' | 'right'; behindPlayer?: boolean; afterCatch?: boolean; order: number; triggerId: string }
  /** The prefab template ID this object was instantiated from. */
  prefabId?: string
}

export const ROOM_OBJECTS: RoomObjectConfig[] = ([
  {
    id: "player",
    role: "player",
    x: 250,
    y: 420,
    displayWidth: 94,
    displayHeight: 94,
    scaleX: 0.53,
    scaleY: 0.53,
    speed: {
      acceleration: 40000,
      frictionAcceleration: 6000,
      turnaroundAcceleration: 6000,
      maxSpeed: 500,
    },
    maxHealth: 4.5,
    colliderWidth: 50,
    colliderHeight: 71,
    name: "hacker",
  },
  {
    id: "boulder",
    role: "object",
    x: 800,
    y: 280,
    displayWidth: 154,
    displayHeight: 154,
    scaleX: 1.28,
    scaleY: 1.28,
    colliderWidth: 128,
    colliderHeight: 128,
    name: "boulder",
    colliderShape: "circle",
    mass: 100,
  },
  {
    id: "dagger",
    role: "weapon",
    x: 614,
    y: 611,
    displayWidth: 49,
    displayHeight: 49,
    scaleX: 0.68,
    scaleY: 0.68,
    attackDurationMs: 200,
    holdOffsetX: 20,
    holdOffsetY: 26,
    name: "dagger",
  },
  {
    id: "guard_a",
    role: "enemy",
    x: 1558,
    y: 422,
    displayWidth: 176,
    displayHeight: 176,
    scaleX: 1,
    scaleY: 1,
    speed: 210,
    maxHealth: 2.5,
    colliderWidth: 110,
    colliderHeight: 160,
    name: "guard_a",
    strikeDamage: 2.5,
  },
  {
    id: "guard_b",
    role: "enemy",
    x: 1277,
    y: 205,
    displayWidth: 176,
    displayHeight: 176,
    scaleX: 1,
    scaleY: 1,
    speed: 210,
    maxHealth: 2.5,
    colliderWidth: 110,
    colliderHeight: 160,
    name: "guard_b",
    strikeDamage: 2.5,
  },
  {
    id: "guard_c",
    role: "enemy",
    x: 1221,
    y: 563,
    displayWidth: 176,
    displayHeight: 176,
    scaleX: 1,
    scaleY: 1,
    speed: 210,
    maxHealth: 2.5,
    colliderWidth: 110,
    colliderHeight: 160,
    name: "guard_c",
    strikeDamage: 2.5,
  },
] as RoomObjectConfig[]).map((obj) => {
  const prefab = DEFAULT_PREFABS.find((p) => p.id === inferPrefabId(obj))
  return prefab ? applyPrefabToObject(obj, prefab) : obj
})
