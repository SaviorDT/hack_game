---
status: accepted
---

# Input mode sets the simulation Time Scale

The game has two input states: Movement Mode, where keys move the Player Character, and Command Mode, where the Command Input accepts text and the Player Character cannot act. Enter switches between them, and a submitted command returns to Movement Mode unless the command says otherwise. The world never pauses: Command Mode scales simulation time to 0.25 through the simulation clock, so typing a command costs the player time pressure instead of freezing the guard. This replaces the 100 ms tick of ADR 0004 with fixed `1000 / 60` ms ticks, so continuous WASD movement is smooth. Ticks stay fixed in game time and rendering interpolates between the last two ticks, so a slowed world keeps the full frame rate instead of stepping once every few frames.

## Considered Options

- Pause the world in Command Mode: rejected because it removes the tension the mode switch is meant to create.
- Extrapolate positions instead of interpolating: rejected because walls and a guard stopping in reach would make drawn objects overshoot and snap back.
- Shorten each tick by the Time Scale: rejected because it makes tick length vary by mode and does nothing for high-refresh displays.
- Keep the 100 ms tick: rejected because continuous movement would step visibly.

## Consequences

Visual effects and animations must read the current Time Scale, or they will keep playing at full speed while the world is slowed.

Update (2026-12-14): the default Command Mode Time Scale is now 0.05 and can be tuned in the editor; the decision to slow the world rather than pause it is unchanged.
