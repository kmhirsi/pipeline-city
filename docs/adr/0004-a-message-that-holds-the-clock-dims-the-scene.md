---
status: accepted
---

# A message that holds the clock takes the centre and dims the scene

ADR 0001 made the level-up card an edge tab, and the tutorial cards that hold the clock sat at the side too. The scene stayed lit, and the only sign of the pause was a small "HELD" on the speed rail. A player could miss the message and think that the game was stuck.

A message that holds the clock now stands in the middle of attention over a dim scene. Its first line says "Game paused until ...", and one main button goes on. A step that explains a readout stands next to that readout, which stays lit and can be pressed. A message that does not hold the clock, and a tutorial step that asks for an action, stay at the side and never dim the scene. The rule by kind is in `docs/UI.md`, "What pauses the game".

## Consequences

The level-up card is no longer an edge tab: this replaces that part of ADR 0001. The dim layer is a flat shade with a hole for the lit target. There is no blur over the 3D view, because a blur costs frame time. The rail says "Paused" for a hold too; "Hold" stays a word of the code.

## Considered options

- Keep the cards at the side and make the "HELD" word larger. Rejected: the sign stays far from the message, and "held" does not say what to do.
- Dim the scene for every tutorial step. Rejected: the player must see and reach the parts to do the step.
