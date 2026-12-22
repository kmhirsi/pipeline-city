# Navigation rework: proposal

Status: proposal. Nothing is implemented. No game source file is changed.

This folder holds mocks for a new navigation and UI shell. Look at `mocks/00-before-after.jpg` first. Then choose a shell (A, B or C) and answer the open decisions below.

## What is wrong now

- The HUD has no structure. Small flat tabs sit at the edges. No zone tells the player what it is for.
- The dock has eight equal buttons. Three are destinations, three are overlays and two are reports.
- Panels have no common frame. Each one has its own place, size, header and close control.
- The Shop, the Inventory shelf and the part card can cover each other.
- Menu rows carry decoration that is not information: stage tags (`IF`, `ID`, `EX`), a trace line and a test point.
- New game is two words in a row. Settings is a small form at the top left of a dark screen.
- The pause menu hides game tools (Stats, Trace, Levels, Power bill).

## The model

### HUD: five zones, one job each

| Zone          | Place         | Content                                                     |
| ------------- | ------------- | ----------------------------------------------------------- |
| Stats         | top left      | Cash, reputation, power (W and $/day), machine state        |
| Level         | top centre    | Level number, level name, goal progress                     |
| Clock         | top right     | Day and time, pause, speed (1x to 12x), menu                |
| Dock          | bottom centre | Parts, Shop, Jobs, Machine, Almanac                         |
| View, Overlay | bottom corners | Left: Room, Case, Board, Chip. Right: Power, Airflow, Network |

The View ladder shows where the camera is and moves it. The Overlay group changes what the scene shows. They are not destinations, thus they are not in the dock.

### Where each thing goes

| Today                                  | Proposed                                  |
| -------------------------------------- | ----------------------------------------- |
| Dock: Inventory                        | Dock: Parts (bottom shelf)                |
| Dock: Shop                             | Dock: Shop (centre window)                |
| Dock: Log                              | Dock: Jobs (right drawer)                 |
| Dock: OS                               | Dock: Machine, tab OS                     |
| Dock: Almanac                          | Dock: Almanac (centre window)             |
| Dock: Power, Airflow, Network          | Overlay group, keys P, A, N               |
| Pause, Tools: Stats, Machine           | Machine, tab Overview                     |
| Pause, Tools: Power bill               | Machine, tab Power                        |
| Pause, Tools: Network, OS, Trace       | Machine, tabs Network, OS, Trace          |
| Pause, Tools: Levels                   | Click the Level island                    |
| Pause, Tools: Zoom slow                | Settings, Interface                       |
| Keys F, G, B, R                        | Same keys. The View ladder shows them.    |
| Toasts above the dock                  | Top centre, below the Level island        |
| Tutorial card                          | Compact Guide card below the Stats island |

### Panels: three slots, one panel each

| Slot          | Use                                        | Panels                              |
| ------------- | ------------------------------------------ | ----------------------------------- |
| Right drawer  | Look at one thing while the scene is in view | Part card, Machine, Jobs          |
| Bottom shelf  | Pick a part and put it on the board        | Parts                               |
| Centre window | A task that needs full attention           | Shop, Almanac, New game, Settings   |

A slot holds one panel. A new panel in a slot replaces the old one. Slots do not overlap. The centre window dims the scene. The drawer and the shelf do not.

All panels use one frame: icon, title, one line of context, optional tabs, a close button with the `Esc` keycap, and a footer with key hints.

### Menus

- The main menu and the pause menu use the same left column and the same row style.
- The main menu shows the last save as one card with one Play button.
- New game is one window. Each mode shows what it gives. There is one Start button.
- Settings is one window with a category list. Every option uses the same row: label, one line of help, control.
- The pause menu has menu items only: Resume, Save now, Files, Settings, Help, Main menu.

## Visual system

- Surfaces: dark graphite with blur. HUD islands at 86% opacity, panels at 96%. A 1 px light hairline, a 14 to 16 px radius and a soft shadow.
- Type: IBM Plex stays. Sans for text, Mono for numbers, Condensed for titles. Three sizes do most of the work: small caps label, body, value.
- Colour: one accent (cyan `#3be3ff`). Green, amber and red are for state only. Gold is for cash and reputation.
- Parts of the kit: island, panel frame, button (primary, plain, icon), segmented control, toggle, slider, chip, badge, keycap, LED, progress pips, list row, tile.
- The chamfer stays as a brand mark only (logo, level badge, panel icon). It is not a frame style.
- Icons: one set, 24 grid, 1.75 stroke.

The source of each value is `mock-sources/sys.css`. The mock uses px at 1920 x 1080. The game must use rem (`src/core/ui/scaling.test.ts`).

## Three shells

The menus (01 to 04) are the same for the three shells. The shells differ in the game screen.

| Shell | Mock | Idea | Good | Bad |
| ----- | ---- | ---- | ---- | --- |
| A. Islands and dock | 05 to 08 | Small islands float at the edges. The scene fills the screen. | Most scene in view. Nearest to the game today, thus the smallest change. Works on a small screen. | Islands float above the scene, thus a bright scene shows behind them. |
| B. Workstation | 09 | A solid top bar, a left rail, a sidebar and a status bar. | Very clear structure. Much room for lists. | The scene loses about 30% of the screen. Looks like a tool, not a game. |
| C. Console | 10 | One full-width console at the bottom. Machine vitals are always in view. | Strong game feel. The vitals need no panel. | The bottom fifth of the screen is always covered. The parts shelf must sit above it. |

Recommendation: shell A. The player builds the scene, thus the scene must have the most room. Shell A also keeps the current layout tests and the tutorial anchors near their places.

## Decisions for the owner

1. **Shell**: A, B or C.
2. **ADR 0001** (`docs/adr/0001-neutral-edge-tabs-in-game.md`) rejects glass in the game because glass panels cover the scene. This proposal keeps that aim with slots that cannot overlap and islands that are small. But the surfaces are translucent. A new ADR must replace 0001 if you agree.
3. **Part card**: a right drawer (mock 06) or a small popup near the part, as today.
4. **Shop and time**: mock 07 pauses the game while the Shop is open. Today the game runs.
5. **Keys 1 to 5** for the dock. `HudKeys.ts`, `world/keys.ts` and `buildkeys.ts` have no digit key today.
6. **Menu decoration**: the stage tags, the trace line and the test point go away. The chamfer and the cyan accent stay.
7. **Settings**: the mock adds the categories Sound and Controls, and a search field. Sound has only Mute today.

## Sample content that the game does not have

The mocks show the layout. These items are ideas, not a part of the rework unless you ask for them:

- Shop: search, the Show filters, the compare table, the quantity control, the chips "New" and "$260 short".
- Part card: Upgrade, Remove and Sell buttons, the Noise value, the "Connected to" list.
- Main menu: the save picture and "Saved 2 hours ago".
- Pause: the stats strip with "Time played", and the Controls list in the menu.
- Machine: the alert with "See in Shop" and "Full report".
- Settings: search, Sound and Controls.

All numbers, names of clients and job texts in the mocks are sample data.

## Implementation phases

Each phase is one commit or more, with a screenshot check (`npm run shot`).

1. **Kit**: new tokens in `tokens.css`, and the shared parts (island, panel frame, button, segmented control, toggle, slider, chip, keycap, list row). No screen changes.
2. **HUD**: the five zones. The dock goes from eight buttons to five. The View ladder and the Overlay group.
3. **Panel slots**: the drawer, the shelf and the centre window. Move each panel into the shared frame. Machine gets its tabs.
4. **Menus**: main menu, New game, Settings, pause.
5. **Clean**: remove the dead CSS and the old tabs. Update `docs/UI.md`, the ADR, the tutorial anchors and the browser layout tests.

## Files

| Path | Content |
| ---- | ------- |
| `mocks/*.jpg` | The rendered mocks, 1920 x 1080. `00` is the before and after sheet. |
| `before/*.jpg` | The game today, same size. |
| `mock-sources/*.html` | One page for each mock. Static HTML. |
| `mock-sources/sys.css` | The mock style sheet: tokens and parts. |
| `mock-sources/icons.js`, `hud.js` | The icon set, and the shell A HUD built from one data object. |
| `mock-sources/img/` | Clean game frames for the backgrounds. |
| `mock-sources/render.mjs` | Renders the pages to `mocks/`. |

The pages load the fonts from `src/core/ui/fonts/` and the part pictures from `public/stills/`. Open a page in a browser at 1920 x 1080, or render them all:

```sh
node docs/pipeline-city-nav-ui/mock-sources/render.mjs            # all pages
node docs/pipeline-city-nav-ui/mock-sources/render.mjs 06-a-build # one page
```

The mock code is throwaway. Do not import it into `src`.
