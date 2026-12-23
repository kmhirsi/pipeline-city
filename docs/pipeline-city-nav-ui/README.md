# Navigation rework: proposal

Status: shell A with skin 2 is implemented (see "What was built" at the end). The mocks below are the design record.

This folder holds mocks for a new navigation and UI shell. Look at `mocks/00-before-after.jpg` first. Then choose a shell (A, B or C) and answer the open decisions below.

## What is wrong now

- The HUD has no structure. Small flat tabs sit at the edges. No zone tells the player what it is for.
- The dock has eight equal buttons. Three are destinations, three are overlays and two are reports.
- Panels have no common frame. Each one has its own place, size, header and close control.
- The Shop, the Inventory shelf and the part card can cover each other.
- Menus and panels carry code-like text that a new player cannot read: stage tags (`IF`, `ID`, `EX`), opcode tags and mono status lines.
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
| Pause, Tools: Levels                   | Click the Level tab                       |
| Pause, Tools: Zoom slow                | Settings, Interface                       |
| Keys F, G, B, R                        | Same keys. The View ladder shows them.    |
| Toasts above the dock                  | Top centre, below the Level tab           |
| Tutorial card                          | Compact Guide card below the Stats tab    |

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

Three rules, in order of weight:

1. Readability and ease of use come before style. If an ornament makes a label harder to read, remove the ornament.
2. Icons and plain words. No code-like text: no stage tags, no opcode tags, no part references, no mono status lines. Mono is for numbers and units only.
3. The tech look comes from shape, line and light, not from text.

The parts:

- **Surfaces**: flat dark plates (`#080a0f` at 90% for HUD tabs, 96% for panels). No blur, no round corner, no drop shadow. A 1 px frame line.
- **Cut corners**: each plate has 45 degree cuts (14 px on tabs and drawers, 22 px on centre windows). A HUD tab touches a screen edge and its free corners are cut. A button and a tile have one cut corner, bottom right.
- **Lit state**: the panel in focus and the selected item get a cyan frame line and a weak inner glow. Only one panel is lit at a time.
- **Traces**: a 2 px line with 45 degree bends. A lit trace joins a dock button to the panel it opened, the Guide card to the button it talks about, and a menu title to the row in focus. A screen has one lit trace.
- **Brackets**: four corner marks around the thing that is picked in the scene, and around a part picture.
- **Small ornament**: slanted progress cells and bar segments, a dotted rule after a section label, hatch end caps on the dock, the strip of five cells after a menu title. All are drawn. None is text.
- **Type**: IBM Plex stays. Condensed 600 for titles, labels (caps) and values. Sans for body text. Mono for small numbers and units only.
- **Colour**: cyan `#3be3ff` is interaction (focus, selection, primary button). Violet `#a68bff` is progression (level badge, goal cells). Gold is reputation. Green, amber and red are state only. The solid cyan fill is for the primary button, the active view step and the menu row in focus.
- **Icons**: one set, 24 grid, 1.75 stroke. Each destination, category, stat and menu row has an icon.
- **Kit**: edge tab, panel frame, button (primary, plain, icon), segmented control, toggle, slider, chip, badge, keycap, LED, progress cells, list row, tile, trace, brackets.

Against the current identity (`docs/pipeline-city-menu-ui/SPEC.md`):

- Kept: the tokens, the title strip, the trace with 45 degree bends, the chamfer, the brackets, edge tabs in the game.
- Dropped: stage tags, opcode tags, silkscreen references, the test point, mono meta lines.
- Changed: the SPEC rules "No boxes" and "No glass" forbid frame lines and glow. This skin uses both. It uses no blur.

The first pass of these mocks had a clean skin (blur, round corners, soft shadow). The owner rejected it as too minimal for this game. It is in commit `51aa3c8b`.

The source of each value is `mock-sources/sys.css`. The mock uses px at 1920 x 1080. The game must use rem (`src/core/ui/scaling.test.ts`).

## Three shells

The menus (01 to 04) are the same for the three shells. The shells differ in the game screen.

| Shell | Mock | Idea | Good | Bad |
| ----- | ---- | ---- | ---- | --- |
| A. Edge tabs and dock | 05 to 08 | Small tabs sit on the screen edges. The scene fills the screen. | Most scene in view. Nearest to the game today, thus the smallest change. Works on a small screen. | The tabs lie above the scene, thus they cover its edges. |
| B. Workstation | 09 | A solid top bar, a left rail, a sidebar and a status bar. | Very clear structure. Much room for lists. | The scene loses about 30% of the screen. Looks like a tool, not a game. |
| C. Console | 10 | One full-width console at the bottom. Machine vitals are always in view. | Strong game feel. The vitals need no panel. | The bottom fifth of the screen is always covered. The parts shelf must sit above it. |

Recommendation: shell A. The player builds the scene, thus the scene must have the most room. Shell A also keeps the current layout tests and the tutorial anchors near their places.

## Decisions for the owner

1. **Shell**: A, B or C.
2. **ADR 0001** (`docs/adr/0001-neutral-edge-tabs-in-game.md`) asks for flat neutral edge tabs in the game, and no glass. This proposal keeps the edge tabs and uses no blur. It adds three things: a frame line, light on the lit path, and centre windows that do not touch a screen edge. The ADR and the SPEC rules "No boxes" and "No glass" need an update if you agree.
3. **Part card**: a right drawer (mock 06) or a small popup near the part, as today.
4. **Shop and time**: mock 07 pauses the game while the Shop is open. Today the game runs.
5. **Keys 1 to 5** for the dock. `HudKeys.ts`, `world/keys.ts` and `buildkeys.ts` have no digit key today.
6. **Code-like text**: the stage tags, the opcode tags, the test point and the mono meta lines go away. Icons and plain words replace them. The title strip, the lit trace, the chamfer and the brackets stay.
7. **Settings**: the mock adds the categories Sound and Controls, and a search field. Sound has only Mute today.

## Sample content that the game does not have

The mocks show the layout. These items are ideas, not a part of the rework unless you ask for them:

- Shop: search, the Show filters, the compare table, the quantity control, the chips "New" and "$260 short".
- Part card: Upgrade, Remove and Sell buttons, the Noise value, the "Connected to" list.
- Main menu: the save picture and "Saved 2 hours ago".
- Pause: the stats strip with "Time played", and the Controls list in the menu.
- Machine: the alert with the Shop button, and the Report button.
- Settings: search, Sound and Controls.

All numbers, names of clients and job texts in the mocks are sample data.

## Implementation phases

Each phase is one commit or more, with a screenshot check (`npm run shot`).

1. **Kit**: new tokens in `tokens.css`, and the shared parts (edge tab, panel frame, button, segmented control, toggle, slider, chip, keycap, list row, trace layer, brackets). No screen changes.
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
| `mock-sources/trace.js` | Draws the traces of a page in one SVG layer. |
| `mock-sources/img/` | Clean game frames for the backgrounds. |
| `mock-sources/render.mjs` | Renders the pages to `mocks/`. |

The pages load the fonts from `src/core/ui/fonts/` and the part pictures from `public/stills/`. Open a page in a browser at 1920 x 1080, or render them all:

```sh
node docs/pipeline-city-nav-ui/mock-sources/render.mjs            # all pages
node docs/pipeline-city-nav-ui/mock-sources/render.mjs 06-a-build # one page
```

The mock code is throwaway. Do not import it into `src`.

## What was built

Shell A with skin 2 is in the game. The code is the source of truth. These points differ from the proposal or add to it.

- Kit: `src/core/ui/shell.css` (classes with the `k-` prefix), tokens `--k-*` in `tokens.css`, and the panel frame `kit/Panel.tsx` (`PanelHead`, `PanelTabs`). Old hook class names stay. `shell.css` overrides old `ui.css` rules.
- HUD: Stats tab (top left), Level tab or sandbox tools (top centre), Clock tab with pause, speeds and menu (top right). Dock (bottom centre): Parts, Shop, Jobs, Machine, Almanac, keys 1 to 5, with badges. View ladder Room > Case > Board > Chip (bottom left). Overlays Power, Airflow and Network (bottom right).
- Panel slots: the right drawer holds Machine (tabs Overview, Power, Network, Trace; it opens the OS window). The bottom shelf holds Parts. The centre window holds Shop, Jobs, Almanac, OS and Levels. Only one centre window is open at a time (`shop/windowSlot.ts`). The part card stays a popup. The Shop does not pause the game.
- Menus: the main menu is one column of rows with icons. New game is one window with two mode cards, one option and one Start (Enter starts). Settings is one window with a list of groups, uniform rows and the footer Hold to peek, Reset, Done.
- The "Zoom slow motion" switch moved from the HUD to Settings > Interface.
- The pause menu is: Resume, Save now, Files (Export game, Import game, New game), Settings, Help (Controls, Replay tutorial, Skip tutorial, Show hints again), Main menu. The old Tools list is gone.

Not built (sample content of the mocks only):

- Shop: search, filters, compare, quantity.
- Part card: Upgrade, Remove, Sell.
- Main menu: the save picture.
- Pause: the stats strip.
- Machine: the alert and the Report button.
- Settings: search, and the Sound and Controls categories.
