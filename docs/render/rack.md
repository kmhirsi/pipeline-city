# The server rack (the model)

Code: `src/features/board/render/three/rack/`. The game does not build it yet: only two dev files import it (`rack/devonly.test.ts`).

## What it is

- **The rack** (`frame.ts`): an open frame of four posts with square holes at the 19 inch standard, a beam ring at the foot and at the head, levelling feet. `RACKS` in `plan.ts` has the two: the half rack (9 units, 487 mm deep) and the full rack (700 mm deep).
- **Two servers** of 2 units, at the units 4 and 6 (`server.ts`). One class. The depth is a number: `CHASSIS.short` (400 mm, one short card) or `CHASSIS.deep` (610 mm, a riser for three cards).
- **One patch panel** of 1 unit, 24 jacks, at the unit 9 (`patchpanel.ts`).
- The maker's mark is the invented brand `hako`.

## Scale and place

- One scale for all hardware: 23 units a mm (`MM`), as the PC. A stick or a fan is the same model in both. All measures are in mm in `plan.ts`.
- The server's frame: x across from its middle, y up from its floor, z 0 at the back of its ears, its rear at `-d`. `serverplan.ts` has the places of the parts, `ports.ts` the mouths of the jacks and the inlets.
- The room's scale is 18.7 units a mm, so `RACK_SPOT` holds a rack of **9 units** at the hardware's.
- `RACK_SPOT` is under the desk's **east** end. The drawer unit and the backpack must go, and two legs must hold the desk there.
- Behind the half rack there are about 75 mm to the wall. The folded cable arm stays in 80 mm. A supply needs more (about 330 mm for all its way), so the rack must roll out for that work.

## Inside a server

| Part                                      | File                                            | From the PC                                  |
| ----------------------------------------- | ----------------------------------------------- | -------------------------------------------- |
| the board, its copper                     | `mainboard.ts`, `boardcopper.ts`                | its slab, its mask, its packages             |
| the memory                                | `memory.ts`                                     | the sockets, the sticks, their motion        |
| the cards                                 | `cardspot.ts`, `riser.ts`                       | the cards, their brackets, their motion      |
| the fans                                  | `fanwall.ts`                                    | the fan; the carrier with its handle is new  |
| the drives                                | `caddy.ts`, `cage.ts`                           | the drive; the caddy, the backplane are new  |
| the heatsinks                             | `heatsink.ts`                                   | the fins, the pipes, the screws              |
| the socket, its load plate, the processor | `socket.ts`                                     | new: larger, with a rail frame and a carrier |
| the supplies                              | `supply.ts`, `supplytail.ts`, `supplyinside.ts` | the fan, the label; the rest is new          |
| the lid, the air guide, the cable arm     | `lid.ts`, `guide.ts`, `arm.ts`                  | new                                          |

The copper is not routed: each bus is laid where it goes. The PC cards' router took over a second on a board this large.

## The tiers

`tiers.ts` gives each part of the ladder its form by the part's `visual` key. `ServerFit.parts` (`ServerParts`) says which part stands in each place. A place with no key keeps the first model.

| Part            | The first                          | The second                      | The third                                                       |
| --------------- | ---------------------------------- | ------------------------------- | --------------------------------------------------------------- |
| heatsink        | thick fins, wide gaps, no pipe     | thin fins, four pipes           | closer fins, six pipes, a copper chamber, a dark cover          |
| fan module      | seven blades                       | nine blades, a wire guard       | two rotors that turn against each other, a collar between them  |
| supply          | wire guard, plain lid              | 1000 W label, a vent in the lid | a honeycomb over the fan, a bronze latch                        |
| memory          | DDR4: bare, green, a register chip | DDR5: coils and a power chip    | a data buffer under each data chip, a thin plate over the chips |
| board           | green, a chipset with fins         | black, no chipset, lane sockets |                                                                 |
| network card    | two SFP+ cages                     | two SFP28 cages, a higher sink  | two QSFP28 cages, the highest sink                              |
| drive           | disk: platters                     | SATA: a flat drive              | NVMe: an orange tab, a metal tray with ribs                     |
| card, no fan    | a dark duct, pipes                 | a brushed duct, a chamber       |                                                                 |
| card's own kind | graphics: long beads               | neural: a grid of 64 fields     |                                                                 |

- The cards without a fan are `../passivecard3d.ts` (`cardform.ts` says which cards). The second board's parts are `board2.ts`. The sticks are rungs of the PC's ladder (`ramspec3d.ts`), the cages are in [`net.md`](net.md).
- A shut server has no cards inside. `slotback.ts` stands the ports of a network card in its bracket, and a dark sheet behind it.
- `showcase/server.ts` builds each part alone, for the shop's tile and the Gallery. A server's sticks and cards show there with their cover on, because the cover is what differs. It is a chunk of its own: `loadServerParts()` (`showcase.ts`) loads it, and `buildShowcaseModel` gives null for these parts before.
- The three processors have one package, as the models of one family do. The etching on the lid names the model and its cores.

## The poses

- `server.pose({ lid: 1, heatsink: [1, 0] })` moves the parts it names and leaves the rest. `ServerPose` (`poses.ts`) lists them all. 0 is shut or in its place, 1 is open or out. A part that is carried away is not there at 1.
- A pose is a pure function: the same pose gives the same picture, forward and back.
- `rack.pose(k, pose)` does it for the server `k` and keeps the stand-ins right. Use it, not the server's own.

## The order

- `STEPS` (`poses.ts`) is the table: what must be done before each step, and whether the step can be done while the server runs. It is pure data, for the simulator too.
- `stepsBefore(step, chassis)`: all the steps before one. `inTheWay(pose, step, { k, chassis })`: those not done yet. `heldOpen(pose, step, chassis)`: what must go back first.
- The two chassis differ in two steps. In the short one the riser comes out before the air guide, and a supply comes out past the cable arm. In the deep one the arm must go aside first.
- The heatsink's screws come out 4, 3, 2, 1, as their printed numbers say (`SINK_UNDO`).

## The movements

`moves.ts` has the keys of each movement in seconds and mm: the screws one by one, the twist that breaks the paste, the latch before the pull. `moveAt(MOVE, u)` reads them at 0 to 1. The sticks and the cards take the PC's own motion (`buildmotion.ts`). A server comes out 420 mm (short) or 630 mm (deep), clear of what is over it, so that its lid can lift.

A group that moves must be in its part's `anchors`: the stand-ins of small parts hang there. `rack.test.ts` finds a part that does not.

## The cable arm

- `gear/arm.ts` gives the two links and the way of a lead for a server that is `out` mm. The model (`arm.ts`) and the cables read the same numbers.
- `armaside.ts` (`swung`) turns the arm about its pivot on the rack when the pose `arm` lets it go. A lead must take the same turn.

## The state

`server.show(state)` (`state.ts`): the mains, the fans' speeds, the work of each part, its heat, what failed, the find light, the overlay. `rack.frame(dt)` lets time go by: the fans change speed slowly and the lights flicker. `runningState(work)` makes a state for the views. `drawOf(state)` gives the power that each part takes.

## The lights

`serverlights.ts` draws all of a server's lamps in one draw. A drive has two (state, work), a supply one, the front has power, health and find. A drive or a supply that failed goes red. With `fault` the health light blinks amber. A fan has no lamp of its own: it stands still, so set `fault` with it.

## The overlays

- `state.overlay`: `power`, `heat`, `air`, `activity`. They draw over a server whose lid is off. The air guide goes while one shows.
- `runs.ts` (pure) has the ways of the power and of the data over the board, `airlanes.ts` (pure) the lanes of the air. `overlay.ts` draws them with the PC's own flows, ribbons and glow.
- The dark veil belongs to who shows the overlay, as on the PC. The server does not draw it.
- A fan that failed has no air behind it.

## From near

- With `ServerFit.near` (`{ art, T }`, an `ArtSet` and the theme) the sticks, the cards and the drives show their dies from near, by the PC's own reveals (`showcase/closeup.ts`). Use one `ArtSet` for a rack: run its `frame` or `look`, and drop it with the rack.
- A supply's cover goes from near too. Its inside is built at that time.
- `rack.see(camera, H)` must run each frame.

## The die

Each processor has an empty group `server cpu die 0` (or `1`) on its substrate, with its room in units in `userData.size`. The live die goes there. Its lid is the group `server cpu lid`, a material set that can fade.

## The gear

Code: `rack/gear/`. `RackGear` (`gear.ts`) is all of a rack that is not a server: the switch, the patch panel, the battery supply, the power strips, the blanking panels, the cable bar, and every lead. It knows nothing of the game.

- **The plan** (`layout.ts`): `GearPlan` lists the devices by unit, and says where the leads go (`ways`: circuit A, circuit B, the network). `HALF_PLAN` and `FULL_PLAN` are the two racks. The half rack in the room takes its ways from `roomWays` (`roomways.ts`): the free mains socket and the router's third jack.
- **Use**: add `root` to the rack. Then `pose(p, dt)` (0 to 1 for out, open, cover, trays, blanks, each server), `show(state)` (`state.ts`), `run(t)`, `see(camera, H)`, `overlay(name)`, `dispose()`.
- **The numbers** for the simulator: `network/sim/rackswitch.ts` (ports, speeds, watts) and `board/sim/rackbattery.ts` (watts, watt-hours, efficiency, minutes at a load).
- **The strips**: the half rack has one of 1 unit at its rear (unit 3), which the battery supply feeds. The full rack has two upright ones beside the west rear post: A on the battery supply, B on a circuit of its own.
- **The leads** are data first (`leadsOf`): a way of corners in mm for a pose, and two plugs. No lead goes through another (`leads.test.ts`). All leads of a rack are one mesh (`loom.ts`); each kind of plug is one instanced mesh.
- **The bends** (`bends.ts`): each corner of a way is a true arc. At its inside, a copper lead bends by 4 times its diameter or more, a fibre by 30 mm or more (`LEAST`). `bends.test.ts` measures each lead at rest and with a server out. A lead that a hand pulls may bend by half of that. A corner may ask for a wider arc (its fourth number); `sag` gives the hang between two clips.
- **The shapes**: patch leads hang in loops of a different depth and drop (`patchleads.ts`). Behind the servers, power has the low lanes and data the high ones (`rearlanes.ts`), so that they do not cross at the post. Power leads run low along the server and loop up into the arm (`rearleads.ts`). Data plugs there have a lead that leaves upward (`rj45up`).
- **The cable arm**: `arm.ts` has the sums (`armLinks`, `armPath`, `armPoint`), `armlead.ts` the way of a lead on it. The leads follow it when a server comes out. The arm itself is the server's (`../arm.ts`).
- **A device that comes out** loses its leads in the first third of the way (`gearpose.ts`).

From afar (`see`, the same limit as the rack's) the gear is a body with painted faces, thin leads and a box for each plug: 6 draws a rack. The two racks together may take 12 draws and 25,000 vertices (`gear.test.ts`). A device that is out keeps its real model.

## The overlays of the gear

- **Switch** (`switchview.ts`): frames come in at a port, wait in the port's queue on the chip, cross it one at a time to a port, and leave (`frames.ts`, `switchroute.ts`). A busy port sends more frames.
- **Battery supply** (`powerview.ts`): the power overlay's own lines (`power/flows.ts`). From the wall over the relay to the outlets, with a part to the charger; on battery from the trays over the inverter.

An overlay shows the inside, so the owner takes the lid off in the same step (`pose`).

## The gear in the dev views

`?preview=gear` (the half rack), `fullgear`, `switch`, `battery`, `strip`, each with `&play=` (`plays.ts`); `&u=` (0 to 1) holds the movement there.

- Movements: `server`, `switch`, `lid`, `battery`, `cover`, `trays`, `blank`.
- States: `off`, `outage`, `charging`, `worn`, `fan`, `tripped`.
- Overlays: `frames` (with `switch`), `energy` and `outageenergy` (with `battery`).

## Cost

Draws and vertices, without the shadow pass. The rack brings no light.

| View                                    | Draws | Vertices |
| --------------------------------------- | ----- | -------- |
| the room view, half rack, shut          | 31    | 95,556   |
| the room view, deep servers, shut       | 33    | 129,324  |
| near, half rack, shut                   | 95    | 190,716  |
| one shut server, near                   | 39    | 71,994   |
| one open short server, near, one card   | 358   | 425,667  |
| one open deep server, near, three cards | 649   | 734,643  |

- The budget is the room view: 35 draws and 105,000 vertices for the half rack, 60 and 150,000 once a server was open (`rack.test.ts`).
- The tiers cost more as they rise. The preview of the open short server (all passes, thousands of triangles): 580 draws and 209 with the first parts, 620 and 264 with none named, 774 and 325 with the best.
- The first lid builds the inside: about 0.45 s, once a server. An overlay takes under 0.5 ms a frame.

## The pose player (dev only)

- `?rack` in the page's address stands the half rack at `RACK_SPOT` (`world/devrack.ts`), `?rack=full` the full one. `&play=lid` plays a movement over and over. `service` plays all the work on a processor. The names are in `plays.ts`.
- `__board.rack({ rack: 'full', server: 1, pose: { slide: 1, lid: 1 }, overlay: 'air', work: 0.8 })`. `at: { x, z, turn }` stands it at another place. `null` takes it away.
- `await __board.rackSheet({ play: 'heatsink' })` gives a picture: eight moments side by side (`sheet.ts`).
- `?preview=rack` (or `open`, `server`, `inside`, `rear`) shows it in the Gallery and in the shop's 3D view, with `&rack=full`, `&play=`, `&overlay=`, `&work=` and `&tier=` (`showcase/rack.ts`). `&tier=1` (to `3`) fills the open server with the parts of one tier.

## Not done

- The game's rack does not hold the gear yet: only the dev views build it. `Rack` has no patch panel of its own: it is the gear's.
- No light bake: the rack takes the probe's light, and the floor keeps the old drawers' shade. A bake needs the drawer unit and the backpack out of the room, the two legs in, and the rack as a caster.
- The space beside the deep server's board is bare steel.
