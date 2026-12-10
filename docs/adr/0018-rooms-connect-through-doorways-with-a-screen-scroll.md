---
status: accepted
---

# Rooms connect through doorways, and crossing one scrolls the screen

Going through an Exit used to cut straight to the next room and put the player at its fixed entry point, standing still, so every room felt like a separate level. We want the rooms to read as one connected place, the way Metroid's screens do.

An Exit is now drawn as a doorway cut through the room's wall (barred while locked), and every room that an Exit leads into shows an open doorway on the opposite wall at the same place. Going through an Exit puts the player just inside that opposite wall, at the same height (for a side wall), with their velocity kept, so whoever walks out on the right keeps walking in on the left (`edgeEntryOf`, `exitSideOf` in `domain/RoomTravel.ts`). Where that spot is inside one of the new room's walls, the player comes in at the room's entry point instead. The held Weapon is still dropped in the room being left (ADR 0016).

`GameScene` then plays a screen scroll (`presentation/RoomScrollTransition.ts`): the game stands still while a second camera draws the room being left and both cameras scroll by one room, floor plus both masonry rims, so the two doorways meet. The player is carried from the doorway they left through to where they came in. Loads, resets and starting the game keep the instant cut, because only a change of room that an Exit of the old room explains starts a scroll.

Rooms keep their own coordinates; the scroll is presentation only. A single world map with every room placed on a grid would let the camera move freely and show neighbouring rooms, but every room, editor, save and test assumes per-room coordinates, so it would be a refactor rather than a feature. Exits are all on the right wall today; the side is worked out from the Exit's position, so top, bottom and left Exits already pick the right edge and scroll direction once rooms use them, but the room sequence editor cannot place them yet.
