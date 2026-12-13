---
status: accepted
---

# Box pairs push along the face they meet on

Two boxes used to exchange motion along the line between their centres (ADR 0010, kept by ADR 0011). A box hit off centre was therefore deflected diagonally although a flat face struck it. Against a long Wall, whose centre can be far from the point of contact, that line leaned far from the face and could take away speed that ran along the Wall.

The Collision normal of two boxes is now the normal of the face they meet on: the axis that separates them, or the shallower one if they overlap. Boxes that meet only corner to corner share no face and keep the line between the centres. Walls use the same rule. Circle pairs are unchanged.

The trade-off is that a box can no longer be nudged diagonally by hitting it off centre: a hit on a face moves it along one axis only.
