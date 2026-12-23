---
status: accepted
---

# The shell has edge tabs, a dock and three panel slots

ADR 0001 made the in-game UI neutral edge tabs, but each panel kept its own place, size, header and close control. The Shop, the Parts shelf and the part card could cover each other. The dock had eight equal buttons.

The shell now has three edge tabs at the top (Stats, Level, Clock), a five-button dock (Parts, Shop, Jobs, Machine, Almanac), a view ladder and an overlay group. Every panel goes into one of three slots with one frame (`kit/Panel.tsx`): the right drawer (Machine), the bottom shelf (Parts) and the centre window (Shop, Jobs, Almanac, OS, Levels). Only one centre window is open at a time. The look is "skin 2": flat dark plates, a 1 px frame, 45 degree cut corners, cyan for interaction. The design is in `docs/pipeline-city-nav-ui/README.md`.

## Consequences

The pills and glass that ADR 0001 left on the dock and the shelf are gone. `shell.css` holds the kit and overrides old `ui.css` rules, so old class names stay. The player-facing name of the spare parts is "Parts"; the code and the domain still say inventory. The Shop does not pause the game. Mock-only ideas (Shop search, compare, part card Sell, Settings search) are not built.

## Considered options

- Keep eight dock buttons and let each panel place itself. Rejected: panels cover each other and the dock mixes places, overlays and reports.
- Shells B and C of the mocks. Rejected by the owner in favour of shell A.
