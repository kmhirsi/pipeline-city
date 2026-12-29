# User stories

The stories of Pipeline City, one group for each surface of [the map](MAP.md).

## The game page

Part: App shell and menus.

### Start a new game

The player opens the page and starts a game.

1. The player opens the page and sees the loading picture. `src/app/boot.ts` Frame: The loading picture
2. The page mounts the app and the main menu. `src/app/main.tsx` Frame: The main menu
3. The player picks New game and its options. `src/core/ui/panels/NewGame.tsx` Frame: The new game screen
4. The store starts the sim worker and sends the start message. `src/app/simRun.ts`
5. The worker makes the game and runs its ticks. `src/worker/host.ts`
6. The first snapshot shows the room and the HUD. `src/core/ui/Hud.tsx` Frame: The room with the HUD

### Continue a saved game

The player saves a game and takes it up again later.

1. The store asks the worker for a save and keeps it in the browser. `src/app/store.ts`
2. The worker writes the save of the machines and the business. `src/worker/game/persist.ts`
3. The player opens the load screen and picks a game. `src/core/ui/panels/loadgame.ts` Frame: The list of saved games
4. The worker checks the save and restores it. `src/worker/game/persistRestore.ts`

### Pause and change the settings

The player holds the game and tunes graphics, sound and controls.

1. The player opens the Paused screen. `src/core/ui/panels/Paused.ts` Frame: The Paused screen
2. The player changes a setting. `src/core/ui/panels/Settings.tsx` Frame: The Settings screen
3. The graphics level applies to the 3D view. `src/app/graphics.ts`

## The tutorial cards

Part: Tutorial.

### Learn the first steps

Cards and a pointer lead the new player through the first jobs.

1. A card names the next thing to do. `src/features/tutorial/ui/TutorialLayer.tsx` Frame: A card and a pointer
2. The steps follow what the player did. `src/features/tutorial/ui/tutorial.ts`

## The board in the room, and Build my PC mode

Part: Board and hardware.

### Add a part to the machine

The player puts a part in its slot and cables it.

1. The player takes a part from the Parts shelf. `src/features/economy/ui/shop/PartShelf.tsx` Frame: The Parts shelf
2. The player drags it to a slot on the board. `src/features/board/render/three/drag3d.ts` Frame: The part over its slot
3. The sim installs the part. `src/features/board/sim/game/partsInstall.ts`
4. The player pulls the cable to its port. `src/features/board/render/three/cablerig3d.ts` Frame: The cable in the hand
5. The sim wires the board into the machine. `src/features/board/sim/apply.ts`

### Power on the machine

The player presses the power button and the machine boots or says why not.

1. The player presses the power button. `src/app/commands.ts` Frame: The case
2. The sim checks the parts, the cables and the supply. `src/features/board/sim/bootcheck.ts`
3. The machine boots and the monitor shows it. `src/features/board/sim/game/machineBoot.ts` Frame: The screen on the desk

### Build a PC in Build my PC mode

The player assembles a machine part by part and keeps the build.

1. The player enters Build my PC mode. `src/features/board/ui/BuildMode.tsx` Frame: The build space
2. The player picks parts and sees if they fit. `src/features/board/ui/BuildShelf.tsx` Frame: The shelf of parts
3. The sim holds the build session and its rules. `src/features/board/sim/buildsession.ts`
4. The player saves the build. `src/features/board/ui/savedbuilds.ts` Frame: The saved builds

### Find and fix a heat problem

The player sees what runs hot and fixes it.

1. A badge names the hot part. `src/features/board/ui/alerts/AlertBadges.tsx` Frame: A badge on the board
2. The heat card shows the cause and a fix. `src/features/board/ui/heat/HeatCard.tsx` Frame: The heat card
3. The sim steps the temperatures. `src/features/board/sim/thermal.ts`

## The Shop, Parts and Levels panels

Part: Shop, money and levels.

### Buy a part

The player compares parts and buys one.

1. The player opens the Shop. `src/features/economy/ui/shop/Shop.tsx` Frame: The Shop window
2. The player opens a kind of part and compares. `src/features/economy/ui/shop/picker.ts` Frame: The part list
3. The sim takes the money and adds the part. `src/features/economy/sim/shop.ts`

### Reach the next level

The player meets the goals of a level and opens new things.

1. The player reads the goals. `src/features/economy/ui/progress/Levels.tsx` Frame: The Levels window
2. The sim counts the progress. `src/features/economy/sim/levelsProgress.ts`
3. A popup shows what opened. `src/features/economy/ui/progress/LevelUp.tsx` Frame: The level-up popup

### Copy or sell a machine

The player makes a second machine from one or sells it.

1. The player opens the copy window. `src/features/economy/ui/copy/CopyWindow.tsx` Frame: The Copy window
2. The sim copies the machine. `src/features/economy/sim/copyMachine.ts`
3. The player sells a whole machine. `src/features/economy/ui/whole/SellWindow.tsx` Frame: The Sell window

## The Jobs window and the Almanac

Part: Jobs.

### Do a job for a client

The player plugs in a job key, the machine runs the program and the client pays.

1. A client job key waits on the desk. `src/features/jobs/ui/KeyList.tsx` Frame: The job keys
2. The generator builds the program of the job. `src/features/jobs/sim/gen/build.ts`
3. The player plugs the key in. `src/features/economy/sim/keysPlug.ts` Frame: The key in the machine
4. The machine runs the program. `src/core/sim/machine.ts`
5. The sim checks the result and pays. `src/features/economy/sim/economyPay.ts`
6. The job log shows the run. `src/features/jobs/ui/window/Past.tsx` Frame: The past jobs

### Read about a job kind

The player looks up what a job does.

1. The player opens the Almanac. `src/features/jobs/ui/AlmanacPanel.tsx` Frame: The Almanac
2. The page shows the code and the numbers. `src/features/jobs/ui/AlmanacPage.tsx` Frame: A job page

## The Laptop window

Part: Business laptop.

### Set prices and buy a campaign

The player changes a price or pays to bring more requests.

1. The player opens the laptop. `src/features/business/ui/Laptop.tsx` Frame: The laptop
2. The player reads the market by client type. `src/features/business/ui/Market.tsx` Frame: The Market screen
3. The player starts a campaign. `src/features/business/ui/Marketing.tsx` Frame: The Marketing screen
4. The sim applies the price and the campaign to the demand. `src/features/business/sim/market.ts`
5. The accounts show the result. `src/features/business/ui/Accounts.tsx` Frame: The Accounts screen

### Run servers in a rack

The player watches and works the servers.

1. The player opens the Servers screen. `src/features/business/ui/servers/ServersPage.tsx` Frame: The Servers screen
2. The sim runs the rack and its servers. `src/worker/game/site/rackGame.ts`

## The room around the machine

Part: Room.

### Buy a new PC

The player chooses the parts of one more PC, and it works at the place that he gives it.

1. The player opens the sheet from the shop or from the next step. `src/features/economy/ui/newPc/NewPcWindow.tsx` Frame: The sheet of a new PC
2. A good build is filled in, and he can change each part. `src/features/economy/ui/newPc/pcRows.ts`
3. The sim takes one price and builds the PC. `src/features/economy/sim/newPc/newPc.ts`
4. At its place the PC takes its cords and starts. `src/features/economy/sim/newPc/settlePc.ts`

### Place a second PC or a rack

The player puts a machine where it fits in the room.

1. The player takes a PC or a rack in the hand. `src/app/placeHand.ts` Frame: The place bar
2. The bar shows where it fits. `src/features/room/ui/place/PlaceBar.tsx` Frame: The free places
3. The sim puts it in its place. `src/worker/game/site/placeGame.ts`

## The Room power window

Part: Room power and air.

### Power and cool the room

The player keeps the circuits and the air within their limits.

1. The player opens Room power. `src/features/site/ui/RoomPower.tsx` Frame: The Room power window
2. The player changes a breaker or the air conditioner. `src/features/site/sim/siteCommands.ts`
3. The sim steps the loads, breakers and temperature. `src/features/site/sim/siteTick.ts`
4. At the last goal the ending plays. `src/features/site/ui/finale/RoomFull.tsx` Frame: The ending

## The die view of the CPU

Part: Processor.

### Watch a program inside the chip

The player opens the die and steps through cycles.

1. The player looks at the CPU. `src/features/cpu/render/die/dieview.ts` Frame: The die view
2. The player pauses and opens the trace. `src/features/cpu/ui/TracePanel.tsx` Frame: The Trace panel
3. The die shows the chosen cycle. `src/app/scrub.ts`

## The card views

Part: Accelerator chips.

### Watch a card work

The player opens an add-in card and sees it run a kernel.

1. The sim runs the kernel on the card. `src/features/gpu/sim/engine/engine.ts`
2. The player sees the lanes and memory of the card. `src/features/gpu/render/gpuview.ts` Frame: The GPU card view

## The RAM and drive views

Part: Memory and storage.

### Look inside memory and drives

The player sees what a job reads and writes.

1. The player opens a RAM stick. `src/features/memory/render/ramview.ts` Frame: The RAM view
2. The player opens a drive. `src/features/storage/render/diskview.ts` Frame: The drive view

## The Network panel

Part: Network.

### Share traffic between machines

The player wires ports and balances the load.

1. The player opens the Network panel. `src/features/network/ui/NetPanel.tsx` Frame: The Network panel
2. The player sets a port group or a balancer. `src/features/network/ui/BalancerStrip.tsx` Frame: The balancer strip
3. The sim shares the requests. `src/features/network/sim/balancerTick.ts`

## The OS window

Part: Operating system.

### Install a system and watch its jobs

The player puts an operating system on a drive and reads its job table.

1. The player installs an OS from the Shop. `src/features/economy/ui/shop/PickerOs.tsx` Frame: The OS choice
2. The kernel boots and takes jobs. `src/features/os/sim/os.ts`
3. The player reads the job table and the spool. `src/features/os/ui/OsPanel.tsx` Frame: The OS window

### Change a part with no lost job

The player empties a machine before he switches it off.

1. The player opens the Apps tab and presses Take no clients. `src/features/os/ui/apps/DrainCard.tsx` Frame: The Apps tab
2. The waiting jobs go to the other machines, and the ones that run end. `src/features/network/sim/drain.ts`
3. The machine says that it is safe to switch off. After its next start it takes clients again. `src/features/board/sim/game/machineBoot.ts`

## The sandbox bar

Part: Sandbox and benchmarks.

### Test a machine freely

The player spawns jobs, breaks parts and runs a benchmark.

1. The player uses the sandbox tools. `src/features/sandbox/ui/SandboxTools.tsx` Frame: The sandbox bar
2. The sim does the sandbox command. `src/features/sandbox/sim/sandbox.ts`
3. The benchmark measures the PC. `src/features/sandbox/sim/pcbench.ts` Frame: The benchmark result

## The developer commands

Part: Developer tools.

### Look at a change

The developer takes a screenshot of the game.

1. The developer runs npm run shot. `tools/shot.mjs`
2. The script drives the page to the view and saves the picture. `tools/shot-page.mjs` Frame: A png file

### Measure the frame time

The developer runs the 3D benchmark.

1. The developer runs npm run bench:3d. `tools/bench3d.mjs`
2. The script runs each scene. `tools/bench3d-run.mjs`
3. It prints the report. `tools/bench3d-report.mjs` Frame: A table of frame times

### Bake the assets again

The developer bakes light and textures.

1. The developer runs npm run bake. `tools/bake/bake.mjs`
2. Blender bakes the scene. `tools/bake/bake.py`
3. The pictures are packed for the game. `tools/bake/ktx2.mjs`

### Run the game end to end

The developer checks the tutorial in a real browser.

1. The developer runs npm run e2e:tutorial. `e2e/tutorial.e2e.mjs`
2. The player script does each step. `e2e/tutorial/player.mjs`

## The build and the container

Part: Build, container and gates.

### Build and serve the game

The developer builds the game and runs it from a container.

1. The developer runs npm run build. `package.json`
2. Vite makes the files in dist. `vite.config.ts`
3. The container builds the game and Caddy serves it. `Dockerfile`
4. Compose starts it on port 8301. `compose.yaml` Frame: The game in the browser
