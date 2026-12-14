---
status: accepted, supersedes the shared per-target cooldown of 0015
---

# The Impact Cooldown is kept per source object

ADR 0015 gave each target one Impact Cooldown, so after any hit it was spared from every Weapon for 500 ms. A wave of Blades sent back at the warden with a Wildcard, the main use of `*` in the arena, then counted as a single hit. We now keep the cooldown per pair of target and source object (`lastImpactTicks` on the target, keyed by the source's id): the same object is still held back for 500 ms, and other objects are not.

The rule applies to every target, the Player Character included. Several Blades of one fan that overlap the player now each hurt, which makes standing close to the warden more dangerous; this is accepted in exchange for one rule with no special case. Reflecting whole volleys can also defeat the warden at once, which is accepted as a reward for doing it.

Alternatives were removing the cooldown for the warden (contacts are tested every tick, so one Weapon passing through would hit on each tick and defeat it at once), and sparing only the player with the old shared cooldown (two rules for the same touch).
