import { BLADE_NAME_RULES, BLADES_PER_WAVE, BOSS_CONFIG } from '../../content/bossConstants.ts'
import { isDormant } from '../../domain/Dormant.ts'
import { ENEMY_PRE_ATTACK_CONFIG, resolvePreAttackMs } from '../../content/enemyAttackConstants.ts'
import { PROCESS_IDS, WORLD_OBJECT_IDS } from '../../content/roomConstants.ts'
import type { CharacterCombatState } from '../../domain/CharacterState.ts'
import { ShapeCollisionWorld, boxFromState, contactOf } from '../../domain/CollisionWorld.ts'
import { CombatService } from '../../domain/CombatService.ts'
import { applyDamage } from '../../domain/Damage.ts'
import { destroyWorldObject } from '../../domain/MvLimit.ts'
import { applyPlayerDefeat } from '../../domain/PlayerDefeat.ts'
import type { Room } from '../../domain/Room.ts'
import { reachOf } from '../../domain/WeaponDefinition.ts'
import type { WorldObject } from '../../domain/WorldObject.ts'
import { getMutableWorldObjectState } from '../../domain/WorldObjectState.ts'
import { GUARD_ACCELERATION, accelerateToward, brake, steerToward } from '../Drive.ts'
import type { ProcessTickContext, WorldObjectProcess } from '../TickSimulationEngine.ts'
import { resetMeleePreAttack, stepMeleePreAttack } from './MeleePreAttack.ts'

const collision = new ShapeCollisionWorld()
const combat = new CombatService(collision)

/** A Blade flies towards a point this far away, so it never "arrives" by itself. */
const BLADE_TARGET_DISTANCE = 100_000
/** A Blade this far outside the room's bounds is gone. */
const BLADE_ROOM_MARGIN = 200
/** How far ahead (px) a dash looks for a wall it is pressed against. */
const DASH_WALL_PROBE = 1
/** Running into a wall by less than this (px) is rounding error: the dash runs parallel to it. */
const DASH_WALL_EPSILON = 1e-6

export type BossMode = 'chase' | 'volley' | 'retreat' | 'dash' | 'recover'

type BossState = CharacterCombatState & {
  speed: number
  bladeIds: string[]
  bossMode: BossMode
  /** Game time spent in the current mode. */
  bossModeElapsedMs: number
  /** Game time left standing still after coming into play; re-armed while out of play (saves may lack it). */
  spawnHoldMs?: number
  /** Chase time left before the next attack; unset until rolled on the first chasing tick (saves may lack it). */
  chaseRemainingMs?: number | null
  /** Retreat-and-dash starts minus volley starts, kept within ±`BOSS_CONFIG.maxPhaseDiff`. */
  phaseDiff?: number
  wavesFired: number
  /** The naming rule of each wave of the current volley. */
  volleyRules: string[]
  dashDirX: number
  dashDirY: number
  /** How many dashes have crashed into a wall; the view shakes the camera when it goes up (saves may lack it). */
  dashCrashSequence?: number
  vx: number
  vy: number
  /** The physics step's cap on driven speed, raised for the dash. */
  max_velocity?: number
}

interface BladeState {
  x: number
  y: number
  vx: number
  vy: number
  alive: boolean
  destroyed: boolean
  thrown: { targetX: number; targetY: number; targetObjectId: string | null; speed?: number } | null
  mvLimit: number
  immuneId: string
  angle: number
}

function stateOf<T>(worldObject: WorldObject): T {
  return getMutableWorldObjectState(worldObject) as unknown as T
}

function findObject(context: ProcessTickContext, id: string): WorldObject | undefined {
  return context.state.worldObjects.find((worldObject) => worldObject.id === id)
}

function currentRoomOf(context: ProcessTickContext): Room | undefined {
  return context.state.rooms.find((room) => room.id === context.state.currentRoomId)
}

/** `count` distinct entries of the Blade naming rules, in random order. */
function pickRules(random: () => number, count: number): string[] {
  const rules = [...BLADE_NAME_RULES]
  for (let index = rules.length - 1; index > 0; index -= 1) {
    const other = Math.floor(random() * (index + 1))
    ;[rules[index], rules[other]] = [rules[other], rules[index]]
  }
  return rules.slice(0, count)
}

/**
 * Which attack ends a chase: the volley or the retreat and dash, at even odds, except that once the retreat-and-dash
 * starts lead the volley starts by `maxPhaseDiff` (or trail by it) the other attack is forced.
 */
export function pickNextAttack(phaseDiff: number, random: () => number, maxPhaseDiff: number): 'volley' | 'retreat' {
  if (phaseDiff >= maxPhaseDiff) {
    return 'volley'
  }
  if (phaseDiff <= -maxPhaseDiff) {
    return 'retreat'
  }
  return random() < 0.5 ? 'volley' : 'retreat'
}

/**
 * The Boss alternates between three attacks. It chases and strikes; each chase lasts a random `chaseMinMs` to
 * `chaseMaxMs` (not counting strike wind-ups), then it starts a volley (stand still, then fan out Blades) or a retreat
 * followed by a straight dash. Each ends by itself and returns it to the chase; a dash, which ends by hitting the
 * player, a wall or an Obstacle, leaves it stunned for a moment first.
 */
export class BossProcess implements WorldObjectProcess {
  readonly id = PROCESS_IDS.boss
  readonly definitionId = PROCESS_IDS.boss
  private readonly random: () => number

  constructor(random: () => number = () => Math.random()) {
    this.random = random
  }

  tick(context: ProcessTickContext): void {
    if (context.state.outcome !== 'playing') {
      return
    }
    const boss = stateOf<BossState>(context.worldObject)
    if (context.worldObject.roomId !== context.state.currentRoomId || isDormant(context.worldObject)) {
      // Out of play (another room, or dormant before its Boss Intro): it will stand still again on coming in.
      boss.spawnHoldMs = BOSS_CONFIG.spawnHoldMs
      return
    }
    const playerObject = findObject(context, WORLD_OBJECT_IDS.player)
    const player = playerObject ? stateOf<CharacterCombatState>(playerObject) : undefined
    if (!boss.alive || !player?.alive || (boss.knockbackMs ?? 0) > 0) {
      resetMeleePreAttack(boss)
      return
    }
    boss.facing = player.x < boss.x ? 'left' : 'right'
    if (this.holdsStill(context, boss)) {
      return
    }
    boss.bossModeElapsedMs += context.tickDurationMs
    switch (boss.bossMode) {
      case 'chase':
        return this.chase(context, boss, player)
      case 'volley':
        return this.volley(context, boss, player)
      case 'retreat':
        return this.retreat(context, boss, player)
      case 'dash':
        return this.dash(context, boss, player)
      case 'recover':
        return this.recover(context, boss)
    }
  }

  /** Counts down the stand-still after coming into play, braking meanwhile; true while it lasts. */
  private holdsStill(context: ProcessTickContext, boss: BossState): boolean {
    if ((boss.spawnHoldMs ?? 0) <= 0) {
      return false
    }
    boss.spawnHoldMs = (boss.spawnHoldMs ?? 0) - context.tickDurationMs
    resetMeleePreAttack(boss)
    brake(context.worldObject, boss.speed, GUARD_ACCELERATION, context.tickDurationMs)
    return true
  }

  private enter(boss: BossState, mode: BossMode): void {
    boss.bossMode = mode
    boss.bossModeElapsedMs = 0
    if (mode === 'chase') {
      boss.chaseRemainingMs = null
    }
    resetMeleePreAttack(boss)
  }

  /** Counts the chase down; once it has run out, starts the next attack and returns true. */
  private chaseRunsOut(boss: BossState, tickDurationMs: number): boolean {
    if (boss.chaseRemainingMs == null) {
      const { chaseMinMs, chaseMaxMs } = BOSS_CONFIG
      boss.chaseRemainingMs = chaseMinMs + this.random() * (chaseMaxMs - chaseMinMs)
    }
    boss.chaseRemainingMs -= tickDurationMs
    if (boss.chaseRemainingMs > 0) {
      return false
    }
    const phaseDiff = boss.phaseDiff ?? 0
    if (pickNextAttack(phaseDiff, this.random, BOSS_CONFIG.maxPhaseDiff) === 'volley') {
      boss.phaseDiff = phaseDiff - 1
      boss.wavesFired = 0
      boss.volleyRules = pickRules(this.random, BOSS_CONFIG.waves)
      this.enter(boss, 'volley')
    } else {
      boss.phaseDiff = phaseDiff + 1
      this.enter(boss, 'retreat')
    }
    return true
  }

  private chase(context: ProcessTickContext, boss: BossState, player: CharacterCombatState): void {
    if (!boss.preAttacking && this.chaseRunsOut(boss, context.tickDurationMs)) {
      return
    }

    const reach = boss.strikeReach ?? reachOf(boss.weaponId)
    const gap = collision.gap(boxFromState(boss), boxFromState(player))
    const stepResult = stepMeleePreAttack(context, combat, boss, player, {
      reach,
      gap,
      windUpMs: resolvePreAttackMs(ENEMY_PRE_ATTACK_CONFIG.bossMeleeMs),
      speed: boss.speed,
    })
    if (stepResult !== 'idle') {
      return
    }
    if (gap > reach) {
      const stopDistance = Math.hypot(player.x - boss.x, player.y - boss.y) - (gap - reach)
      steerToward(context.worldObject, player, boss.speed, GUARD_ACCELERATION, context.tickDurationMs, stopDistance)
    } else {
      brake(context.worldObject, boss.speed, GUARD_ACCELERATION, context.tickDurationMs)
    }
  }

  private volley(context: ProcessTickContext, boss: BossState, player: CharacterCombatState): void {
    brake(context.worldObject, boss.speed, GUARD_ACCELERATION, context.tickDurationMs)
    const fired = boss.wavesFired
    const windUpMs = resolvePreAttackMs(ENEMY_PRE_ATTACK_CONFIG.bossVolleyMs)
    const dueAtMs = windUpMs + fired * BOSS_CONFIG.waveIntervalMs
    if (boss.bossModeElapsedMs < dueAtMs) {
      boss.preAttacking = fired === 0
      return
    }
    boss.preAttacking = false
    boss.attackSequence = (boss.attackSequence ?? 0) + 1
    this.fireWave(context, boss, player, boss.volleyRules[fired] ?? BLADE_NAME_RULES[0])
    boss.wavesFired = fired + 1
    if (boss.wavesFired >= BOSS_CONFIG.waves) {
      this.enter(boss, 'chase')
    }
  }

  /** One Blade per fan step, aimed around the line to the player as it is now. */
  private fireWave(context: ProcessTickContext, boss: BossState, player: CharacterCombatState, rule: string): void {
    const centre = Math.atan2(player.y - boss.y, player.x - boss.x)
    for (let index = 0; index < BLADES_PER_WAVE; index += 1) {
      const offsetDeg = -BOSS_CONFIG.fanHalfAngleDeg + index * BOSS_CONFIG.fanStepDeg
      this.launchBlade(context, boss, centre + (offsetDeg * Math.PI) / 180, `${rule}${index + 1}`)
    }
  }

  /** Reuses the first Blade of the pool that is not in flight; with none free the shot is skipped. */
  private launchBlade(context: ProcessTickContext, boss: BossState, angle: number, name: string): void {
    const blade = boss.bladeIds
      .map((id) => findObject(context, id))
      .find((candidate) => candidate && stateOf<BladeState>(candidate).destroyed)
    if (!blade) {
      return
    }
    const dirX = Math.cos(angle)
    const dirY = Math.sin(angle)
    const state = stateOf<BladeState>(blade)
    state.x = boss.x + dirX * BOSS_CONFIG.bladeSpawnDistance
    state.y = boss.y + dirY * BOSS_CONFIG.bladeSpawnDistance
    state.vx = dirX * BOSS_CONFIG.bladeSpeed
    state.vy = dirY * BOSS_CONFIG.bladeSpeed
    state.angle = (angle * 180) / Math.PI
    state.destroyed = false
    state.alive = true
    state.mvLimit = 1
    state.immuneId = context.worldObject.id
    // A Throw at the Blade's own speed, not `mv_speed`; the player's `acc` replaces it with an ordinary Throw.
    state.thrown = {
      targetX: state.x + dirX * BLADE_TARGET_DISTANCE,
      targetY: state.y + dirY * BLADE_TARGET_DISTANCE,
      targetObjectId: null,
      speed: BOSS_CONFIG.bladeSpeed,
    }
    blade.rename(name)
  }

  private retreat(context: ProcessTickContext, boss: BossState, player: CharacterCombatState): void {
    const retreatMs = resolvePreAttackMs(ENEMY_PRE_ATTACK_CONFIG.bossDashMs)
    boss.preAttacking = retreatMs > 0
    const away = unitVector(boss.x - player.x, boss.y - player.y)
    accelerateToward(
      context.worldObject,
      away.x * BOSS_CONFIG.retreatSpeed,
      away.y * BOSS_CONFIG.retreatSpeed,
      GUARD_ACCELERATION,
      context.tickDurationMs,
      BOSS_CONFIG.retreatSpeed,
    )
    if (boss.bossModeElapsedMs >= retreatMs) {
      // The dash goes in a straight line to where the player is now, or as near as the Boss's body fits in the room:
      // aimed at the centre of a player hugging a wall, the far bigger Boss would hit that wall before reaching them.
      const bounds = currentRoomOf(context)?.bounds
      const aim = bounds ? collision.clampToBounds({ ...boxFromState(boss), x: player.x, y: player.y }, bounds) : player
      const towards = unitVector(aim.x - boss.x, aim.y - boss.y)
      boss.dashDirX = towards.x
      boss.dashDirY = towards.y
      boss.attackSequence = (boss.attackSequence ?? 0) + 1
      this.enter(boss, 'dash')
    }
  }

  private dash(context: ProcessTickContext, boss: BossState, player: CharacterCombatState): void {
    boss.preAttacking = false
    // Under the global `max_velocity` the dash would stay too slow and be judged stalled in the open.
    boss.max_velocity = BOSS_CONFIG.dashSpeed
    const playerObject = findObject(context, WORLD_OBJECT_IDS.player)
    if (playerObject && collision.gap(boxFromState(boss), boxFromState(player)) <= BOSS_CONFIG.dashTouchGap) {
      applyDamage(playerObject, BOSS_CONFIG.dashDamage, { fromX: boss.x, fromY: boss.y })
      applyPlayerDefeat(context.state)
      this.enter(boss, 'recover')
      return
    }
    if (this.dashMeetsWall(context, boss)) {
      // The wall only took the speed into it, and braking does not act above walking speed: stop the rest here,
      // or the Boss would slide on along the wall.
      boss.vx = 0
      boss.vy = 0
      boss.dashCrashSequence = (boss.dashCrashSequence ?? 0) + 1
      this.enter(boss, 'recover')
      return
    }
    const speed = Math.hypot(boss.vx, boss.vy)
    if (
      boss.bossModeElapsedMs > BOSS_CONFIG.dashGraceMs &&
      speed < BOSS_CONFIG.dashSpeed * BOSS_CONFIG.dashStalledShare
    ) {
      this.enter(boss, 'recover')
      return
    }
    accelerateToward(
      context.worldObject,
      boss.dashDirX * BOSS_CONFIG.dashSpeed,
      boss.dashDirY * BOSS_CONFIG.dashSpeed,
      BOSS_CONFIG.dashAcceleration,
      context.tickDurationMs,
    )
  }

  /** Whether the Boss is up against a wall or the room's edge that its dash direction leads into, at any angle. */
  private dashMeetsWall(context: ProcessTickContext, boss: BossState): boolean {
    const room = currentRoomOf(context)
    const ahead = {
      ...boxFromState(boss),
      x: boss.x + boss.dashDirX * DASH_WALL_PROBE,
      y: boss.y + boss.dashDirY * DASH_WALL_PROBE,
    }
    const inside = room?.bounds ? collision.clampToBounds(ahead, room.bounds) : ahead
    return (
      Math.hypot(inside.x - ahead.x, inside.y - ahead.y) > DASH_WALL_EPSILON ||
      (room?.walls ?? []).some((wall) => contactOf(ahead, wall).distance < -DASH_WALL_EPSILON)
    )
  }

  private recover(context: ProcessTickContext, boss: BossState): void {
    brake(context.worldObject, boss.speed, GUARD_ACCELERATION, context.tickDurationMs)
    if (boss.bossModeElapsedMs >= BOSS_CONFIG.recoverMs) {
      this.enter(boss, 'chase')
    }
  }
}

function unitVector(x: number, y: number): { x: number; y: number } {
  const length = Math.hypot(x, y)
  return length === 0 ? { x: 1, y: 0 } : { x: x / length, y: y / length }
}

/**
 * A Blade in flight is a Thrown Weapon-tagged object, so the physics step moves it and Impact Damage hurts. This
 * process only ends it: once its Throw has ended (a wall or an Obstacle stopped it) or it has left the room, it
 * is Destroyed and goes back to the Boss's pool. A Blade the player threw ends the same way.
 */
export class BladeProcess implements WorldObjectProcess {
  readonly id = PROCESS_IDS.blade
  readonly definitionId = PROCESS_IDS.blade

  tick(context: ProcessTickContext): void {
    if (context.worldObject.roomId !== context.state.currentRoomId || context.state.outcome !== 'playing') {
      return
    }
    const blade = stateOf<BladeState>(context.worldObject)
    if (!blade.alive) {
      return
    }
    const bounds = currentRoomOf(context)?.bounds
    const outside =
      bounds !== undefined &&
      (blade.x < bounds.left - BLADE_ROOM_MARGIN ||
        blade.x > bounds.right + BLADE_ROOM_MARGIN ||
        blade.y < bounds.top - BLADE_ROOM_MARGIN ||
        blade.y > bounds.bottom + BLADE_ROOM_MARGIN)
    if (!blade.thrown || outside) {
      destroyWorldObject(context.state, context.worldObject)
    }
  }
}
