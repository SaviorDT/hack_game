---
status: accepted
---

# Archers aim ahead of a walking player, and their arrows pass through Hostiles

The room that teaches throwing yourself (tutorial5) needs a reason to cross a gap quickly: a line of archers. But an archer aimed at where the player is when it shoots, and an arrow from more than about 60 px away reaches that point after a walking player has left it, so a player walking across an archer's line of fire was never hit. We made archers lead their target: they aim where a walking player will be when the arrow arrives (the player's velocity times the flight time, worked out twice). A player in a Throw is aimed at where they are, so a self-throw outruns the shot. This is one rule for every archer (`ARCHER_CONFIG.leadsWalkingTarget`), not a per-room setting, because a setting on the room object would be dropped by the Level Editor's save. It makes walking in the open more dangerous in yard, lane and gate too, which fits their cover-based layouts.

A line of archers also shot each other in the back. Arrows hurt any Character they hit, Hostiles included. We changed that: until the player throws it, an archer's arrow passes through every Hostile, as a Hostile already never attacks another in melee. An arrow the player has thrown with `acc` (ADR 0019) hurts any Character but the player, so the reflect room still works. The alternative was laying archers out so no shot crosses another archer, which still left missed arrows flying on into the archers across the gap.
