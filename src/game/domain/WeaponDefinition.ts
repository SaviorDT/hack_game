export type AttackShape = 'single'

export class WeaponDefinition {
  readonly id: string
  readonly damage: number
  readonly cooldownMs: number
  readonly reach: number
  readonly attackShape: AttackShape

  constructor(id: string, damage: number, cooldownMs: number, reach: number, attackShape: AttackShape = 'single') {
    this.id = id
    this.damage = damage
    this.cooldownMs = cooldownMs
    this.reach = reach
    this.attackShape = attackShape
  }
}

/** Strike Damage of every held Weapon, whatever it is; a Throw hurts more (`WEAPON_IMPACT_DAMAGE`). */
export const HELD_WEAPON_STRIKE_DAMAGE = 1

/** A bare-handed hit: half a held Weapon's. */
export const UNARMED = new WeaponDefinition('unarmed', 0.5, 500, 5)
export const DAGGER = new WeaponDefinition('dagger', HELD_WEAPON_STRIKE_DAMAGE, 500, 10)
/** Reaches past an 80 px crate to the Character behind it, but strikes more slowly than a dagger. */
export const SPEAR = new WeaponDefinition('spear', HELD_WEAPON_STRIKE_DAMAGE, 600, 120)
export const GUARD_STRIKE = new WeaponDefinition('guard-strike', 2.5, 1000, 35)

const WEAPONS_BY_ID: ReadonlyMap<string, WeaponDefinition> = new Map(
  [UNARMED, DAGGER, SPEAR, GUARD_STRIKE].map((weapon) => [weapon.id, weapon]),
)

/** The Weapon a weapon-role World Object gives its holder: a `spear` kind is a spear, anything else a dagger. */
export function weaponIdForKind(kind: string | undefined): string {
  return kind === 'spear' ? SPEAR.id : DAGGER.id
}

export function weaponFor(weaponId: string | null): WeaponDefinition {
  if (weaponId === null) {
    return UNARMED
  }

  const weapon = WEAPONS_BY_ID.get(weaponId)
  if (!weapon) {
    throw new Error(`Unknown weapon "${weaponId}".`)
  }

  return weapon
}
