---
status: accepted
---

# A flying arrow can be thrown with acc

Before the arena the player had no safe way to practise sending projectiles back with a Wildcard, which is the main use of `*` against the warden's Blades (ADR 0017). Arrows were hidden, unnamed objects that `ArrowFlightProcess` flew outside the physics step. We made a flying arrow a named, listable World Object (`arrow1`, `arrow2`, … per archer) that can be the source of `acc`, so a room of archers (`reflect`) teaches `acc arrow* archer1` with the same command shape the arena needs (`acc dagger* warden`). A landed or unfired arrow is Destroyed, so its name is only offered while it is in the air.

An arrow is not turned into a Blade. It keeps its own rules: it stops at the first Character or Obstacle it reaches and deals the archer's fixed arrow damage, not Impact Damage by speed. Once `acc` sets its Throw, the Throw flies it (`MvDrive` and the physics step, from the speed it already had) instead of its own straight flight, while `ArrowFlightProcess` keeps checking its tip for hits; the player replaces the archer as the one it passes through, so a returned arrow can hit its own archer and never its thrower. When the Throw ends without a hit, the arrow lands.

Alternatives were a trainer Boss that only fires Blades (rejected: the warden should be the only Boss), and making arrows Weapon-tagged like Blades (it would change how every archer room plays, letting arrows pass through Characters and scale with speed).
