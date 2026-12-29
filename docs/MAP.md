# Codebase map

Pipeline City is an incremental game about building computing hardware. Words: [GLOSSARY.md](../GLOSSARY.md). Decisions: [docs/adr/](adr/). Read this first, then go to one feature folder (`src/features/CLAUDE.md`).

To find code, use the `cocoindex-code` MCP search before Grep or Glob. Ask in plain words, start with a limit of 5, and use Grep for an exact symbol such as a `Game` method.

Layers: the main thread runs `ui` (Preact) and `render` (Three.js); the web worker runs `sim` (pure TypeScript, no DOM). `src/worker/protocol.ts` is the only code that both sides share. `src/architecture.test.ts` checks this.

Jobs are real programs: `jobs` builds assembly from a seed, a job key carries it, the machine runs it, and `economy` pays. `Game` methods are functions in `src/features/*/sim` that take `this: Game`.

Known debt: `src/core/` imports `src/features/` in about 80 places; `src/core/render/live/`, `src/core/sim/machine.ts` and `src/core/ui/Hud.tsx` are composition roots. The test lets the count only fall.

## App shell and menus

What the player sees around the machine: the page, the HUD, the menus, saves and graphics settings. The page and the sim worker talk only through messages.

Surface: the game page (index.html)
Tier: front

- **Start and main menu**: Loads the page and offers a new game or a saved one. Surface: the main menu. `src/app/main.tsx` `src/app/boot.ts` `index.html` `src/app/menu/` `src/core/ui/panels/MainMenu.tsx` `src/core/ui/panels/mainMenu*` `src/core/ui/panels/NewGame.tsx` `src/core/ui/panels/newGame*` `src/core/ui/panels/LoadConfirm.tsx` `src/core/ui/panels/load*` `src/core/ui/panels/menu*` `src/core/ui/panels/MenuLayer.tsx` `src/core/ui/menu*` `src/core/ui/bootLine.ts` `src/core/ui/build.ts` `src/core/ui/build-env.d.ts`
- **Pause and settings**: Holds the game, and changes speed, graphics, sound and controls. Surface: the Paused and Settings screens. `src/core/ui/panels/Settings.tsx` `src/core/ui/panels/settings*` `src/core/ui/panels/Paused.ts` `src/core/ui/panels/paused*` `src/core/ui/panels/Controls.tsx` `src/core/ui/panels/graphicsui.ts` `src/core/ui/panels/underScreen*`
- **HUD**: Shows money, speed, notes and the dock over the running game. Surface: the HUD. `src/core/ui/Hud.tsx` `src/core/ui/Hud*` `src/core/ui/*.ts` `src/core/ui/*.tsx` `src/core/ui/*.css` `src/core/ui/panels/`
- **Shared widgets**: Icons, meters, panels and the other pieces every screen uses. `src/core/ui/kit/` `src/core/ui/fonts/`
- **Saved games and the worker line**: The page store: starts the sim worker, keeps its snapshots in signals and saves the game. `src/app/store.ts` `src/app/simRun.ts` `src/app/simLink.ts` `src/app/commands.ts` `src/app/savedGames.ts` `src/app/saveFiles.ts` `src/app/viewReader.ts` `src/app/machinesView.ts` `src/app/gameSignals.ts` `src/app/firstSnapshot.ts`
- **Graphics quality**: Picks and watches the graphics level for the computer the game runs on. `src/app/graphics.ts` `src/app/graphics*`
- **Input and page state**: Hover, placement by hand, scrub and the other state shared by the 3D view and the panels. `src/app/interaction.ts` `src/app/*.ts`
- **Debug overlay**: Developer controls that show with ?debug. `src/app/debug/`

## Audio

The sounds and the music of the game, driven by snapshots and log notes.

Interface: `src/app/audio/index.ts`, `src/app/audio/engine.ts`, `src/app/audio/uiCues.ts`, `src/app/audio/mix.ts`, `src/app/audio/mixTokens.ts`, `src/app/audio/studio.ts`, `src/app/audio/contacts.ts`, `src/app/audio/ears.ts`
Tier: front

- **Audio director**: Reads the game state and decides which sounds and music play. `src/app/audio/index.ts` `src/app/audio/*.ts` `src/app/audio/AUDIO.md`
- **Sound tables**: Generated cue and note tables that the director reads. `src/app/audio/tokens/`

## Board and hardware

The computer the player builds: parts, cables, power, heat, and the 3D views of all of them.

Surface: the board in the room, and Build my PC mode
Tier: front

- **Build my PC mode**: Assembles a machine part by part in a free build space. Surface: Build my PC mode. `src/features/board/ui/BuildMode.tsx` `src/features/board/ui/Build*` `src/features/board/ui/build*` `src/features/board/ui/savedbuilds.ts` `src/features/board/render/three/buildstage/` `src/features/board/render/three/buildmode3d.ts` `src/features/board/render/three/build*`
- **Machine drawer and HUD**: Shows the fitted parts, their state, heat, speed and power, and names what is wrong. Surface: the Machine drawer and the badges on the board. `src/features/board/ui/MachineDrawer.tsx` `src/features/board/ui/` `src/features/board/BOARD.md` `src/features/board/VRM.md`
- **Install and cable by hand**: Drags parts into slots and pulls cables to their ports. Surface: the parts and cables on the board. `src/features/board/render/three/drag3d.ts` `src/features/board/render/three/drag/` `src/features/board/render/three/drag*` `src/features/board/render/three/plug*` `src/features/board/render/three/cable*` `src/features/board/render/three/seatbox*` `src/features/board/render/three/presslift*` `src/features/board/render/three/dropmarker*` `src/features/board/render/three/partlatch*` `src/features/board/render/three/partmotion*` `src/features/board/render/three/motion/` `src/features/board/render/three/rj45*` `src/features/board/render/three/swiss*` `src/features/board/render/three/qsfp*` `src/features/board/render/three/hdmiplug3d.ts`
- **Server rack view**: Draws the rack, its servers and its network gear. Surface: the rack at the back wall. `src/features/board/render/three/rack/`
- **Parts and rules**: Every part, what fits where, how the board boots, and what it draws and heats. `src/features/board/sim/apply.ts` `src/features/board/sim/`
- **Board drawing**: Lays out the board and paints its art and thumbnails. `src/features/board/render/board.ts` `src/features/board/render/*.ts` `src/features/board/render/layout/`
- **Traffic on the wires**: Shows the live data that moves on the buses of the board. `src/features/board/render/wiring/` `src/features/board/render/perf/` `src/features/board/render/three/tracelight/`
- **Card models**: 3D models of the graphics, accelerator and network cards. `src/features/board/render/three/card3d.ts` `src/features/board/render/three/card*` `src/features/board/render/three/gpu*` `src/features/board/render/three/npu*` `src/features/board/render/three/nic*` `src/features/board/render/three/tpm*` `src/features/board/render/three/wingcooler3d.ts` `src/features/board/render/three/passivecard3d.ts`
- **Board and chip models**: 3D models of the motherboard, its chips, sockets and copper. `src/features/board/render/three/board3d.ts` `src/features/board/render/three/board*` `src/features/board/render/three/boardHw/` `src/features/board/render/three/boardModel/` `src/features/board/render/three/chip*` `src/features/board/render/three/cpu*` `src/features/board/render/three/die3d.ts` `src/features/board/render/three/pcb*` `src/features/board/render/three/phychip3d.ts` `src/features/board/render/three/slots3d.ts` `src/features/board/render/three/sockets3d.ts` `src/features/board/render/three/solids3d.ts` `src/features/board/render/three/helper*` `src/features/board/render/three/printkit3d.ts` `src/features/board/render/three/accel*` `src/features/board/render/three/pcie.ts`
- **Memory and drive models**: 3D models of RAM sticks and drives. `src/features/board/render/three/ram3d.ts` `src/features/board/render/three/ram*` `src/features/board/render/three/nvme*` `src/features/board/render/three/ssd*` `src/features/board/render/three/hdd*` `src/features/board/render/three/drive*`
- **Case, cooling and power models**: 3D models of the case, coolers, fans, power supply and router. `src/features/board/render/three/case3d.ts` `src/features/board/render/three/case*` `src/features/board/render/three/caseModel/` `src/features/board/render/three/casedetail/` `src/features/board/render/three/casekit/` `src/features/board/render/three/casetray/` `src/features/board/render/three/cooler3d.ts` `src/features/board/render/three/cooler/` `src/features/board/render/three/sink*` `src/features/board/render/three/fan*` `src/features/board/render/three/psu*` `src/features/board/render/three/power/` `src/features/board/render/three/air/` `src/features/board/render/three/router*` `src/features/board/render/three/switchbox3d.ts`
- **Scene and level of detail**: Puts the machines in the world and keeps the far ones cheap. `src/features/board/render/three/machine3d.ts` `src/features/board/render/three/machine/` `src/features/board/render/three/world/` `src/features/board/render/three/far/` `src/features/board/render/three/showcase/` `src/features/board/render/three/showcase.ts` `src/features/board/render/three/studiowall/` `src/features/board/render/three/`

## Shop, money and levels

What the player buys and earns: clients, job keys, orders, the bill, the shop and the level path.

Surface: the Shop, Parts and Levels panels
Tier: front

- **Shop and parts shelf**: Buys new and used parts and keeps the spare ones. Surface: the Shop window and the Parts shelf. `src/features/economy/ui/shop/Shop.tsx` `src/features/economy/ui/shop/`
- **Levels, deals and bill**: Shows the level path, offers, orders and the power bill. Surface: the Levels window. `src/features/economy/ui/progress/Levels.tsx` `src/features/economy/ui/progress/`
- **Copy and sell machines**: Copies a whole machine or sells it. Surface: the Copy and Sell windows. `src/features/economy/ui/copy/CopyWindow.tsx` `src/features/economy/ui/copy/` `src/features/economy/ui/whole/` `src/features/economy/ui/reputation.ts`
- **New PC**: The player chooses the parts of one more PC and buys it built. Surface: the New PC window. `src/features/economy/ui/newPc/NewPcWindow.tsx` `src/features/economy/ui/newPc/` `src/features/economy/sim/newPc/`
- **Money rules**: Clients, job keys, orders, pay, contracts and level needs in the sim. `src/features/economy/sim/economy.ts` `src/features/economy/sim/` `src/features/economy/GAME.md` `src/features/economy/PROGRESSION.md` `src/features/economy/TECHTREE.md`

## Jobs

The work of the clients: real programs built from a seed, the job log and the almanac.

Surface: the Jobs window and the Almanac
Tier: front

- **Jobs window and almanac**: Lists the jobs now and past, and explains every job kind. Surface: the Jobs window and the Almanac. `src/features/jobs/ui/Jobs.tsx` `src/features/jobs/ui/` `src/features/jobs/JOBS.md`
- **Job generator**: Builds the assembly of each job from a seed and checks its answer. `src/features/jobs/sim/gen/index.ts` `src/features/jobs/sim/gen/` `src/features/jobs/sim/code/` `src/features/jobs/GEN.md`
- **Job log and dex**: Keeps what each job did and what the player has seen. `src/features/jobs/sim/joblog.ts` `src/features/jobs/sim/`

## Business laptop

The marketing side: the market by client type, prices, campaigns, rivals, accounts and servers.

Surface: the Laptop window
Tier: front

- **Laptop screens**: Sets prices, buys campaigns, reads the accounts and runs the servers. Surface: the Laptop window. `src/features/business/ui/Laptop.tsx` `src/features/business/ui/` `src/features/business/BUSINESS.md`
- **Market rules**: Demand, shares, campaigns, news and the ledger in the sim. `src/features/business/sim/market.ts` `src/features/business/sim/`

## Room

The room the machines stand in: desk, monitor, furniture, walls and the city outside.

Surface: the room around the machine
Tier: front

- **Placing PCs and racks**: Puts a PC or a rack wherever it fits. Surface: the place bar. `src/features/room/ui/place/PlaceBar.tsx` `src/features/room/ui/place/`
- **Room scene**: Builds the walls, light and furniture in 3D. `src/features/room/render/three/room3d/` `src/features/room/render/three/backwall/` `src/features/room/render/three/furniture/` `src/features/room/render/three/shade/` `src/features/room/render/three/*.ts` `src/features/room/room.md` `src/features/room/shell.md` `src/features/room/light.md`
- **Outside the window**: The city, the sky, cars and trees outside. `src/features/room/render/three/outside/`
- **Desk, monitor and laptop**: The desk things, the screen picture of the machine and the job key. `src/features/room/render/desk/monitor.ts` `src/features/room/render/desk/` `src/features/room/render/three/laptop/` `src/features/room/render/three/usbkey/`
- **Room shell**: The flat outline of the room and its exterior. `src/features/room/render/shell/room.ts` `src/features/room/render/shell/`

## Room power and air

The circuits, breakers, battery and air conditioner of the room, and the ending of the game.

Surface: the Room power window
Tier: front

- **Room power window**: Shows the circuits, the heat and the air, and changes them. Surface: the Room power window. `src/features/site/ui/RoomPower.tsx` `src/features/site/ui/` `src/features/site/SITE.md`
- **Power and climate rules**: Circuits, breakers, loads and room temperature in the sim. `src/features/site/sim/power.ts` `src/features/site/sim/`
- **Air conditioner model**: The 3D air conditioner and its air. `src/features/site/render/three/aircon/aircon.ts` `src/features/site/render/`

## Processor

The toy instruction set, its assembler, the timed engines and the die view.

Surface: the die view of the CPU
Tier: front

- **Die view**: Shows the inside of the chip while it runs. Surface: the die view. `src/features/cpu/render/die/dieview.ts` `src/features/cpu/render/die/` `src/features/cpu/render/core/`
- **Trace panel**: Steps through the cycles of a paused program. Surface: the Trace panel. `src/features/cpu/ui/TracePanel.tsx` `src/features/cpu/ui/`
- **Instruction set and assembler**: Turns job source into machine words. `src/features/cpu/sim/asm/assemble.ts` `src/features/cpu/sim/asm/` `src/features/cpu/sim/isa/` `src/features/cpu/sim/ref/` `src/features/cpu/ISA.md` `src/features/cpu/ASSEMBLY.md`
- **Timed engines**: The in-order, pipelined and out-of-order cores, caches and threads. `src/features/cpu/sim/core.ts` `src/features/cpu/sim/` `src/features/cpu/CPU.md` `src/features/cpu/DIE.md` `src/features/cpu/ENGINES.md` `src/features/cpu/MULTICORE.md` `src/features/cpu/SOCKETS.md`

## Accelerator chips

The graphics card, the NPU, the TPM and the helper slot beside the CPU.

Surface: the card views
Tier: front

- **Graphics card**: SIMD and warp engine, its kernels and its card view. Surface: the GPU card view. `src/features/gpu/sim/engine/engine.ts` `src/features/gpu/`
- **NPU**: The matrix chip, its kernels and its card view. Surface: the NPU card view. `src/features/npu/sim/npucore.ts` `src/features/npu/`
- **TPM**: The security chip and its module view. Surface: the TPM module view. `src/features/tpm/sim/tpm.ts` `src/features/tpm/`
- **Helper slot**: The cache module or maths coprocessor beside the CPU. Surface: the helper module view. `src/features/helper/sim/fpu.ts` `src/features/helper/`

## Memory and storage

RAM with its timing and paging, drives, and the file system.

Surface: the RAM and drive views
Tier: front

- **Memory**: DRAM timing, MMU, paging, bit flips and the RAM view. Surface: the RAM view. `src/features/memory/sim/memory.ts` `src/features/memory/`
- **Storage**: Drives, drive sets, the file system and the disk views. Surface: the drive view. `src/features/storage/sim/storage.ts` `src/features/storage/`

## Network

Network cards, links, the router, switches, the load balancer and their views.

Surface: the Network panel
Tier: front

- **Network panel**: Shows ports and flows, and groups and balances them. Surface: the Network panel. `src/features/network/ui/NetPanel.tsx` `src/features/network/ui/` `src/features/network/NETWORK.md`
- **Network rules**: Transfers, ports, switches, uplinks and the balancer in the sim. `src/features/network/sim/network.ts` `src/features/network/sim/` `src/features/network/NETSTACK.md`
- **Network views**: Draws the card, the router and the traffic. `src/features/network/render/net.ts` `src/features/network/render/`

## Operating system

The kernel in toy assembly, its job table and spool, and the OS screen.

Surface: the OS window
Tier: front

- **OS window**: Shows the job table, the drives and the apps of the installed system. Surface: the OS window. `src/features/os/ui/OsPanel.tsx` `src/features/os/ui/`
- **Kernel and drivers**: The kernel source, the spool and the NIC driver. `src/features/os/sim/os.ts` `src/features/os/sim/` `src/features/os/OS.md`

## Tutorial

The cards and pointers that teach the game step by step.

Surface: the tutorial cards
Interface: `src/features/tutorial/ui/TutorialLayer.tsx`, `src/features/tutorial/ui/shownStep.ts`, `src/features/tutorial/ui/tutorial.ts`, `src/features/tutorial/ui/tutorialQueries.ts`, `src/features/tutorial/ui/stepMoves.ts`, `src/features/tutorial/ui/anchor.ts`, `src/features/tutorial/ui/highlight.ts`
Tier: front

- **Tutorial steps**: Picks the step, shows its card and points at the thing to use. Surface: the tutorial cards. `src/features/tutorial/ui/TutorialLayer.tsx` `src/features/tutorial/`

## Sandbox and benchmarks

Free play tools, challenges and the speed and PC benchmarks.

Surface: the sandbox bar
Tier: front

- **Sandbox tools**: Spawns jobs, breaks parts and sets the level. Surface: the sandbox bar. `src/features/sandbox/ui/SandboxBar.tsx` `src/features/sandbox/ui/` `src/features/sandbox/SANDBOX.md`
- **Benchmarks and challenges**: Measures a machine and checks a challenge. `src/features/sandbox/sim/pcbench.ts` `src/features/sandbox/sim/`

## Renderer

The Three.js renderer and the drawing helpers that all 3D views share.

Tier: middle

- **Viewer and frame**: The camera, the frame loop, shadows and post effects. `src/core/render/three/viewer.ts` `src/core/render/three/`
- **Live state for views**: Turns a snapshot into what each view draws. `src/core/render/live/index.ts` `src/core/render/live/`
- **Drawing helpers**: Ink, shapes, camera, theme, brands and level of detail. `src/core/render/ink.ts` `src/core/render/`

## Simulation worker

The web worker that owns the game state, runs the ticks and sends what changed.

Tier: middle
Contract: files on disk, src/worker/SAVE.md, for App shell and menus

- **Message loop**: Takes the commands of the page and sends snapshots and crash reports. `src/worker/worker.ts` `src/worker/host.ts` `src/worker/protocol.ts` `src/worker/viewSender.ts` `src/worker/crash.ts` `src/worker/crashTypes.ts` `src/worker/dump.ts` `src/worker/CLAUDE.md`
- **Game state and saves**: Holds the machines and the business, builds snapshots, and writes and reads saves. `src/worker/game/game.ts` `src/worker/`

## Machine model

The simulated computer under the game: memory map, bus, devices, interrupts and clock.

Tier: back

- **Machine and devices**: Steps the hardware that the CPU engines run on. `src/core/sim/machine.ts` `src/core/sim/` `src/core/MACHINE.md`

## Game assets

Pictures, sounds, baked lighting and models that ship with the game.

Tier: assets

- **Sounds and music**: The audio files the game plays. `public/audio/`
- **Stills and menu pictures**: Pre-rendered pictures for the shop and the menus. `public/stills/` `public/menu/` `public/icon.svg`
- **Baked models and textures**: Light bakes, textures and models for the 3D views. `public/`

## Developer tools

Scripts a developer runs to look at, measure and build the game.

Surface: npm run shot, bench, bake and check
Tier: support

- **Screenshots and checks**: Drives headless Chrome to shoot and check the views. Surface: npm run shot. `tools/shot.mjs` `tools/shot*` `tools/*check*` `tools/jobsheet*` `tools/brandsheet.mjs` `tools/brands/` `tools/stills*` `tools/buildstills*` `tools/menu-stills*` `tools/menu-matrix*` `tools/build-*` `tools/e2e3d*` `tools/scene-coverage*` `tools/hud-coverage.mjs` `tools/png-decode.mjs` `tools/flicker*` `tools/paused-parts.mjs` `tools/lum.mjs` `tools/loop-seams.mjs` `tools/leak3d.mjs` `tools/gallery.acceptance.test.ts`
- **Benchmarks and profiles**: Measures frame time, start time, memory and speed. Surface: npm run bench:3d and flame. `tools/bench3d.mjs` `tools/bench*` `tools/flame*`
- **Asset bake**: Bakes light, textures, models and cloth with Blender and Chrome. Surface: npm run bake. `tools/bake/bake.mjs` `tools/bake/` `tools/bake-cloth.mjs`
- **End-to-end runs**: Plays the game in Chrome: the tutorial, the errors and the HUD. Surface: npm run e2e:tutorial. `e2e/tutorial.e2e.mjs` `e2e/`
- **Tool settings**: Shared types and the list of slow tests. `tools/heavy-tests.ts` `tools/devhooks.d.ts` `tools/tsconfig.json` `src/architecture.test.ts`

## Build, container and gates

The build, the container that serves it, the CI run and the code gates.

Surface: npm run dev, build and prod; docker compose up
Tier: support

- **Build and serve**: Vite builds the game, and Caddy serves it from a container. Surface: npm run build. `vite.config.ts` `package.json` `package-lock.json` `tsconfig.json` `Dockerfile` `compose.yaml` `.dockerignore`
- **Gates and hooks**: Lint, format, spelling and dead-code settings, git hooks and CI. `lefthook.yml` `.oxlintrc.json` `.prettierrc.json` `.prettierignore` `.stylelintrc.json` `.markdownlint-cli2.jsonc` `.editorconfig` `.editorconfig-checker.json` `cspell.json` `project-words.txt` `knip.json` `commitlint.config.mjs` `pyproject.toml` `uv.lock` `.github/` `.gitignore` `.gitattributes` `.git-blame-ignore-revs`

## Docs and agents

Documents for people and agents, and the vendored Delamain files.

Tier: support

- **Project docs**: Architecture, rendering, design and decision records. `CLAUDE.md` `docs/` `GLOSSARY.md` `LICENSE` `.mcp.json` `src/features/CLAUDE.md` `src/core/render/CLAUDE.md` `src/core/ui/CLAUDE.md`
- **Vendored agent files**: Copies of the skills and agents of the delamain package. `.claude/`

## Outside

- **Web browser**: it runs the page and the worker and keeps the saves in its storage. Used by: App shell and menus.
- **Three.js**: draws the 3D world on WebGL. Packages: `three`.
- **PixiJS**: draws the flat art of the chips and cards. Packages: `pixi.js`.
- **Preact**: draws the panels and keeps the page state in signals. Packages: `preact`, `@preact/signals`, `@preact/signals-core`.
- **Chrome**: the tools and end-to-end runs drive it. Packages: `playwright-core`.
- **Blender**: bakes light and models for the game. Used by: Developer tools.
- **git**: gives the build its short hash. Used by: Build, container and gates. Reads: `rev-parse`.
