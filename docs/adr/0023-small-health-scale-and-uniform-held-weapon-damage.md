---
status: accepted, supersedes the damage and Health figures of 0022 (35 Impact Damage, 8.5 per Blade) and of the rooms that set their own
---

# Health uses a small scale, every held Weapon strikes alike, and rooms take their numbers from the prefabs

Health and damage had grown room by room: the hacker had 100, a guard 200 (60 or 30 in some rooms), an archer 100, a rat 30, a Target Dummy 1000 (30 or 200 in some rooms) and the Boss 4000; a dagger struck for 35, a spear for 20, tutorial2's dagger for 20 and `excalibur` for 400; a guard struck for 40 (50 or 100 in some rooms). It was hard to say at a glance how many hits anything took.

The whole system is remade on a small scale, with the numbers in the prefabs and the tuning constants instead of in each room:

| | Health | Deals |
|---|:---:|---|
| hacker (Player Character) | 5 | — |
| guard | 2.5 | 2.5 per strike (`GUARD_STRIKE`) |
| Target Dummy | 2 | — |
| rat | 1 | 1 per bite (`RAT_CONFIG.strikeDamage`) |
| archer | 3 | 2 per arrow (`ARCHER_CONFIG.arrowDamage`) |
| warden (Boss) | 15 | 2 per melee strike, 1 per thrown knife (Blade; later 0.25 for one the player sends back with `acc`), 5 per dash |

- **Held Weapons.** Every held Weapon strikes for `HELD_WEAPON_STRIKE_DAMAGE` (1); dagger and spear differ only in reach and cooldown. No room sets a weapon's `strikeDamage`, so tutorial2's dagger and the arena's `excalibur` strike like any other. There is no bare-handed attack.
- **Thrown Weapons.** `WEAPON_IMPACT_DAMAGE` is 2.5, still fixed whatever the speed (ADR 0022). One Throw defeats a guard, a rat or a dummy; a held stab does not defeat a guard, which keeps tutorial2's lesson.
- **Rooms.** Guards in tutorial1, tutorial2, tutorial3 and gate no longer set their own Health or strike; the editor snapshot (`roomSequence.ts`) holds the same values as the prefabs. `MAX_HEALTH`, the fallback for a config without Health, is the hacker's 5.
- **Saves.** Saved World State holds Health and Weapon tags in the old scale, so `SAVE_SCHEMA_VERSION` is raised to 6 and older saves read as absent.

Consequences: the Boss's dash still defeats the hacker outright (5 of 5). No guard is now a one-hit guard (`isOneHitGuard`), since 2.5 is below the hacker's 5. A dummy that was meant to take several passes (wheel, unused) now falls to one Throw. Behavior-tree heal amounts and the AI editor's DMG/HEAL buttons are scaled down to 1 to match.
