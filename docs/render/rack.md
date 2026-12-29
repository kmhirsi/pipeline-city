# The server rack

Code: `src/features/board/render/three/rack/`. The game draws it from `Snapshot.site.racks`; its models are a chunk of their own that loads with the first rack ("In the game").

## What it is

- **The rack** (`frame.ts`): an open frame of four posts with square holes at the 19 inch standard, a beam ring at the foot and at the head. `RACKS` in `plan.ts` has the two: the half rack (9 units, 487 mm deep, on castors) and the full rack (36 units, 700 mm deep, on levelling feet, two light bars).
- **Servers** of 2 units (`server.ts`), each at the unit that the list says (`gearlist.ts`). One class; `seat.ts` puts one on its rails. The depth is a number: `CHASSIS.short` (400 mm, one short card) or `CHASSIS.deep` (610 mm, a riser for three cards).
- **One patch panel** of 1 unit, 24 jacks, at the unit 9 (`patchpanel.ts`).
- The maker's mark is the invented brand `hako`.

## Scale and place

- One scale for all hardware: 23 units a mm (`MM`), as the PC. A stick or a fan is the same model in both. All measures are in mm in `plan.ts`.
- The server's frame: x across from its middle, y up from its floor, z 0 at the back of its ears, its rear at `-d`. `serverplan.ts` has the places of the parts, `ports.ts` the mouths of the jacks and the inlets.
- The room's scale is 18.7 units a mm, so `RACK_SPOT` holds a rack of **9 units** at the hardware's.
- **A rack stands at a place of the room** (`worker/game/site/places.ts`): a full rack at the bays `a`, `b`, `c`, a half rack under the desk or at the foot of any bay. `rackSpot` (`room/render/three/spots.ts`) gives the middle of its back on the floor and its turn. `world/rackstand.ts` puts it there.
- `RACK_SPOT` is under the desk's **east** end. The drawer unit and the backpack go, and two legs hold the desk there. `RACK_PLACE` (`backwall/plan.ts`) is the full rack at bay `c`, 40 cm off the back wall ([room.md](../../src/features/room/room.md) "The back wall").
- Behind the half rack there are about 75 mm to the wall. The folded cable arm stays in 80 mm. A supply needs more (about 330 mm for all its way), so the rack rolls out for that work (below).

## The half rack rolls out

- `roll.ts` (pure): `rollAt(u)` gives its place for 0 (under the desk) to 1 (out). At 1 its rear is clear of the desk's front edge, with 55 cm behind it. The front castors climb the rug's edge, so it tilts a little on its way.
- A half rack at the foot of a bay rolls out the same way, straight out from its wall. A view of one rack sends the others home.
- `roll.to` of each `Standing` is the one switch: at 0 or 1 `world/rackroll.ts` moves that rack in `ROLL_S` seconds, while the game is paused too. The hands set it (`rollTo` in `world/rackhands.ts`): the rack rolls out for its rear (`roll.rear`) or for a supply, once all its servers are in. `roll.test.ts` keeps the way clear of the chair, the desk's legs and the bed, with a server out too.
- The sockets stay on the wall. `farther` gives their places as the rolled rack sees them, and `RackGear.reach` lays only the leads that go there.

## In the game

- `world/site.ts` (`followSite`) turns `site.racks` into a list of rows: the id, the kind, the place, the devices. A rack in Parts has no row. `askRacks` (`world/racks.ts`) keeps a `Standing` for each row in `held.racks.stands`. A rack that moves and a device that stays keep their models.
- **Everything goes over that list** (`standsOf`): the views, the roll, the hands, the leads, the sound, the overlays. A rack out of the picture gets no state (`showWork`) and no lights.
- `world/rackleads.ts` lays the leads of a half rack at a bay: the power to the plate over it (`HALF_OUTLET`), the network down into the raceway along the skirting (`RACEWAY`).
- `world/rackpower.ts` reads `site.power`: the battery supply, the strips and each server's two supplies show what is live. `world/aircon.ts` hangs the air conditioner by `site.climate` (`src/features/site/SITE.md`, "The air conditioner in 3D").
- `world/rackwork.ts` (`showWork`) gives each server its state from its `MachineSummary`: on or off, the load, the watts, the air at its two ends, its worn and dead parts (`care`). The server in view takes the temperature and the watts of each part from its own snapshot (`world/serverparts.ts`).
- `switchOf` (`world/rackpower.ts`) gives the switch its lamps from `rackNet.switches[].ports`. `portsOf` (`gearstate.ts`) says which port each lead of a server ends in. The find light of a controller lights the blue lamps of its server.
- An id under the pointer on an open server: a block of a die by the PC's own `Chips3D` (`RackLife.hitAt`), then what stands there (`world/pointer.ts`).
- A server in view is never drawn as a PC: the view goes to its place in the rack (`world/serverflight.ts`).
- The simulator does not say that a server is open. `Rack.pose` opens it; the player's hands call it ("The hands").

## Its shade and its light

The light bake has no map for a thing that moves, so a rack's materials work out both themselves (`shade.ts`, `backwall/lamplit.ts`). They are no lights of the scene.

- **Shade**: less of the room's light under the desk, between the posts, along the slides and at the floor. A plain sheet has a faint mill grain.
- **The room's light** comes from the light grid at the rack's own place (`gridLit`; [`light.md`](../../src/features/room/light.md), "The room bakes empty"). Its shade on the floor and the wall is a shade sheet of the room.
- **The rack's lamp** in the ceiling lights the fronts. **The wall's lamp** lights the rear of each rack that has it to the back wall: `setShade` gives the shader the plane where that light comes in.
- **The light bars** (`BARS`) stand on the outside of the full rack's front posts and come on at dusk. A server comes out between them.
- The materials of one rack share among themselves; `userData.rackShade` keeps two racks apart (`sharing.ts`).

## From afar

`farshape.ts` gives each part a plain shape for the room view: no walls in the holes, no part smaller than `TINY`, no face smaller than `SPECK`, no body inside a box. `farmarks.ts` takes the marks and the unit numbers out there.

The servers of a rack join, so a rack takes the same draws with one server or with eight:

- `alike.ts`: the punched sheets and the small glowing parts that look the same share one material, so one stand-in draws them all. A new part that such a face shows goes through `alike` when it is built.
- `farlights.ts`: the lights of all servers are one set of squares, a copy of each server's own. It reads them again when a server wrote them.

## Inside a server

| Part                                      | File                                              | From the PC                                   |
| ----------------------------------------- | ------------------------------------------------- | --------------------------------------------- |
| the board, its copper, what stands on it  | `mainboard.ts`, `boardcopper.ts`, `boardparts.ts` | its slab, its mask, its packages, its sockets |
| the memory                                | `memory.ts`                                       | the sockets, the sticks, their motion         |
| the cards                                 | `cardspot.ts`, `cardonriser.ts`, `riser.ts`       | the cards, their brackets, their motion       |
| the fans                                  | `fanwall.ts`                                      | the fan; the carrier with its handle is new   |
| the drives                                | `caddy.ts`, `cage.ts`                             | the drive; the caddy, the backplane are new   |
| the heatsinks                             | `heatsink.ts`                                     | the fins, the pipes, the screws               |
| the socket, its load plate, the processor | `socket.ts`                                       | new: larger, with a rail frame and a carrier  |
| the supplies                              | `supply.ts`, `supplytail.ts`, `supplyinside.ts`   | the fan, the label; the rest is new           |
| the lid, the air guide, the cable arm     | `lid.ts`, `guide.ts`, `arm.ts`                    | new                                           |

The class `Inside` (`inside.ts`) holds them: `server.inside.parts` has each kind, `null` until it is built.

## The board

- `boardplan.ts` (pure) says where each small part stands: six regulator phases for each processor, one for each side of its memory, the capacitors, the management chip, the network chip, the clocks, the pin headers, the drives' sockets, the start drives. `boardparts.ts` builds them with the PC boards' own builders. `boardplan.test.ts` holds that no two stand in one place.
- The copper is not routed: each bus is laid where it goes (`bundle`, `wound` in `boardcopper.ts`). The PC cards' router took over a second on a board this large.
- The mask is painted in parts of 114 mm, a part a step (`MaskPen.whole`).
- The deep server has a second board on the bare steel beside the first: the drives' expander (`expander.ts`).

## The tiers

`tiers.ts` gives each part of the ladder its form by the part's `visual` key. `ServerFit.parts` (`ServerParts`) says which part stands in each place. A place with no key keeps the first model, a place with `null` is empty.

In the game the hands give each part its look: `Server.wearPart(row, k, visual)` and `Server.wearBoard(visual)`, from `MachineSummary.rack.parts`. `tierwear.ts` puts the new model in the place of the old one, while no picture shows that place.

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

- The cards without a fan are `../passivecard3d.ts` (`cardform.ts` says which cards). The second board is `boardPlan(chassis, true)`, with `board2.ts` for what it has of its own. Parts of one tier share their shapes (`mould` in `copies.ts` takes the `visual` key). The sticks are rungs of the PC's ladder (`ramspec3d.ts`), the cages are in [`net.md`](net.md).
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

## The hands

In the game the player opens a server and changes its parts. Nothing else sets a pose there.

- **`ServerHands`** (`hands.ts`, pure) brings a server from what the player sees (`shown`) to what the game has (`fit`), one movement at a time. It takes the order from `STEPS`, so nothing goes through another part. A movement that is called back turns round where it is, with its speed. A supply waits until the rack lets a person reach its rear (`Place.rear`).
- **`HeldServer`** joins the hands to one model. It reads `MachineSummary.rack.parts` and `loose`. `wear(row, i, what)` puts another part on the model, with its own look, while nobody sees that place.
- **`ServerGrips`** (`grips.ts`) has an unseen box round each place. A box answers the pointer only when a hand can reach that place at this pose. Its id is the slot, or the device in it. What opens has the id `server.slide`, `server.lid`, `server.guide`, `server.riser` or `server.arm`. A plug has the PC's id: `cable.cord:psu-bay0`, and `cable.lan` for the network cable, whose two plugs go together.
- **`carrySeat`** (`carry.ts`) says how a part of the shelf hangs in the hand, and where its way in starts.
- **`sightBox`** (`sights.ts`) gives the room of each view: `front`, `open`, `cpu`, `cards`, `rear`.
- **`world/rackhands.ts`** (`RackHands`) is the one door for the world. `world/serverhands.ts` has the clicks and the keys, `world/serverdrag.ts` what a drag asks.

What the player does:

| Hand                                              | Result                                                                                                                          |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| click the ears, the lid, the air guide, the riser | it opens, and all that is in its way before it; a second click shuts it                                                         |
| click the body of the server from its front       | the same: it slides out and the lid comes off                                                                                   |
| O                                                 | opens the server up to its lid, or shuts all of it                                                                              |
| Esc                                               | takes the last step back; with all shut, the view goes back                                                                     |
| drag a part from the shelf                        | the server opens for it and the view goes there; let go on the place, or anywhere on the server for the first free one          |
| click a part, then drag it                        | it comes out and goes to the shelf. A drag on a part that is not picked moves the view (`world/press.ts`)                       |
| click a loose plug, or drag it to its place       | it goes in: a power cord on its supply, the network cable anywhere on the server. To pull one out: press on it and pull         |
| drag a supply, or a drive                         | from the rear and from the front, with the server shut. The half rack rolls out for the rear, and its servers go in before that |

A supply is taken by its fan or its handle: the plug beside them is the cord's. The front and the rear leave room over the server (`BELOW` in `sights.ts`), so the guide card does not lie on the bays.
The front's two buttons work too: the power button starts the server or switches it off (`server.power`), the other one asks the controller for the find light (`server.light`).

While the server runs, the lid and the rails move, and the drives, the fans, the supplies and the cords are free. The air guide, the riser, the processors, the memory and the cards refuse, with the reason (`STEPS.live`, `liveRefusal` in `drag/device.ts`). When the server starts, the guide and the riser go back by themselves.

The marks of the Status overlay stand on the parts of the server in view. A server that is not in view has one mark at its place in the rack (`ui/alerts/rackAlerts.ts`). A click on it goes to that server.

## The movements

`moves.ts` has the keys of each movement in seconds and mm: the screws one by one, the twist that breaks the paste, the latch before the pull. `moveAt(MOVE, u)` reads them at 0 to 1. The sticks and the cards take the PC's own motion (`buildmotion.ts`). A server comes out 420 mm (short) or 630 mm (deep), clear of what is over it, so that its lid can lift.

A group that moves must be in its part's `anchors`: the stand-ins of small parts hang there. `rack.test.ts` finds a part that does not.

## The touches

`touches.ts` has the marks of each movement: the second at which a screw lets go, a part leaves its seat, a rail stops. `Server.pose` gives each new pose to `takePose`, which reports the marks that it passes (`contacts.ts`). So whoever moves a server through `Rack.pose` is heard at the touch, and calls no sound. The plugs at the rear are heard in the same way (`takeLeads`). A pose that jumps 0.6 or more of a way at once was set, not moved: it is silent. A new step needs a row in `HEARD`, and its cue in `rackCues.ts`.

## The cable arm

- `gear/arm.ts` gives the two links and the way of a lead for a server that is `out` mm. The model (`arm.ts`) and the cables read the same numbers.
- `armaside.ts` (`swung`) turns the arm about its pivot on the rack when the pose `arm` lets it go. A lead must take the same turn.

## The state

`server.show(state)` (`state.ts`): the mains, the fans' speeds, the work of each part, its heat, what failed, the find light, the overlay. `rack.frame(dt)` lets time go by: the fans change speed slowly and the lights flicker. `runningState(work)` makes a state for the views. `drawOf(state)` gives the power that each part takes.

## The lights

`serverlights.ts` draws all of a server's lamps in one draw. A drive has two (state, work), a supply one, the front has power, health and find. A worn drive, supply or fan has an amber lamp, a dead one a red lamp. With `fault` the health light blinks amber. Under the lid each fan has a green lamp on its top. A fan that failed stands still, and its lamp blinks red.

## The overlays

The five overlays of the game show on every rack, by the PC's own meshes. How near the eye is says how much there is to read (`rack/lens/overlays.ts`, one for all the racks):

| The eye                  | The words                                | The light                                  |
| ------------------------ | ---------------------------------------- | ------------------------------------------ |
| across the room          | one over the rack: its total             | the leads and the plates                   |
| at the rack              | one beside each device                   | the same                                   |
| at a server that is open | one at each part, by what the part takes | what is on its board too (`state.overlay`) |

- **The light** (`lens/light.ts`): the power leads and the network leads are the lines of `PowerFlows` and `NetFlows` along their real ways (`wires.ts`). A shut server and each device of the gear has a plate on its face (`plates.ts`), with a thin edge, so that the face still shows. The air goes in at the front and out at the rear (`breath.ts`).
- **The words** (`lens/words.ts`, pure) are those of the PC's overlays. The Airflow overlay has none here: its boxes are the page's (`air.md` "The boxes and the tags"). A dead supply, a dead fan, a cord with no power or a cable that is out is in the colour of a warning.
- **The Status overlay** has no light: the tag of the server in view hangs over its rack (`ui/status/statusView.ts`), and each device has a word at the rack. From across the room the marks stand for the others.
- When the eye is at the rack of the server in view, the PC's own overlays say no words and shine through nothing (`aside`).

Inside a server whose lid is off:

- `state.overlay`: `power`, `heat`, `air`, `net`, `activity`. The air guide goes while one shows.
- `runs.ts` (pure) has the ways of the power and of the data over the board, `airlanes.ts` (pure) the lanes of the air. `overlay.ts` draws them with the PC's own flows, ribbons and glow.
- The dark veil belongs to who shows the overlay, as on the PC. The server does not draw it.
- A fan that failed has no air behind it.

## From near

- With `ServerFit.near` (`{ art, T }`, an `ArtSet` and the theme) the sticks, the cards and the drives show their dies from near, by the PC's own reveals (`showcase/closeup.ts`). Use one `ArtSet` for all the racks (`world/racklife.ts` in the game): run its `frame` or `look`, and drop it with them.
- At rest a stick is one of a set of copies (`memory.ts`, `copies.ts`), and a card is its plain merged model (`cardonriser.ts`). Each takes its own model with dies when the camera is near (`near.ts`) or when it moves. The new model draws only when its programs have linked.
- A supply's cover goes from near too. Its inside is built at that time.
- `rack.see(camera, H)` must run each frame.

## The dies

A zoom into either processor of a server shows its own die at work, as on the PC.

- **What covers it goes** (`cpudie.ts`): the air guide and the heatsink fade by the PC's cooler zooms, then the lid by its die zooms (`dieShow`). They fade only while they stand in place: a part on its way stays solid. The die is the PC's block of silicon (`die3d.ts`), built when the camera first comes near.
- **The live dies** (`serverdies.ts`): `ServerDies` is the PC's `Chips3D` on the two faces. `ChipDies` (`chipdies3d.ts`) holds a `DieView` for each socket. Its `show(snapshot)` also puts the right processors in the sockets (`Server.wear`): an empty socket is empty.
- **The light in the copper** (`memlight.ts`): the PC's packets on every third lane between a processor and its sticks. A reach for near memory lights the stick that answers. One for far memory crosses the link too. The replay behind it (`DieTraffic`) runs only while the board is near enough to see it.
- **In the game** `world/racklife.ts` holds all this for the racks: one `ArtSet`, the programs, one `ServerDies` for the server in view. It is a part of the racks' own chunk. The game goes slower near a die, as at the PC (`frameLive.ts`).
- Only the server in view has live dies. The others keep the baked art.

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
- **The small switch** (`smallswitch.ts`, `smallleads.ts`) is no part of a rack: it hangs on the post of a shelf for PCs (`world/smallswitches.ts`). It takes the jacks, the lights, the plugs and the loom from here, and loads as a chunk of its own with the first one of the game.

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

## The cost

Draws and vertices, without the shadow pass. The racks bring no light to the scene.

| View                                 | Draws | Vertices  |
| ------------------------------------ | ----- | --------- |
| the room view, half rack, shut       | 31    | 95,556    |
| the room view, deep servers, shut    | 33    | 129,324   |
| the PC with its panel open, near     | 480   | 1,297,428 |
| the full rack, one server open, near | 307   | 1,237,185 |
| the half rack, one server open, near | 273   | 892,395   |

The budget is the room view: 40 draws and 150,000 vertices for the first half rack and the full rack **together**, without the cards of a game; 60 draws for the half rack once a server was open. In a game a far rack takes 22 to 27 draws (`../ROOM_PLACES.md`, "To draw", has the room with seven). The servers and the frame of the half rack, one open near, take 165 draws and 480,000 vertices at most (`rack.test.ts`).

What keeps it there:

- **A finished part merges** (`settled` in `kit.ts`): by its palette, its prints and lights by their material. A small set of copies spreads into plain meshes, which merge. A part under 4 mm casts no shadow.
- **A shut server draws no inside.** Its supplies are their rear ends, its drives sixteen copies of one face (`hotswap.ts`). A processor and its load plate are hidden while the heatsink stands on them.
- **The inside builds in slices.** It starts once the menu shows, in spare time only (`spareTime`, docs/render/load.md "What comes later"), when the camera has the server in reach (`REACH` in `server.ts`), or when it slides out: 4 ms a picture, about 1,000 steps, none over about 60 ms. If the lid moves first, all of it builds at once (about 1 s).
- **Its programs link ahead.** `ServerFit.prepare` hears of each new model before it draws. In the room, `world/rackprograms.ts` links its programs in the background (`load.md`). Give it to every server: without it the first lid held the page for up to 1.5 s.

With both, the longest picture of the first service on a processor took 64 ms (High, the game paused).

## The pose player (dev only)

- `?rack` in the page's address stands the half rack at `RACK_SPOT` (`world/devrack.ts`), `?rack=full` the full one. `&play=lid` plays a movement over and over. `service` plays all the work on a processor. The names are in `plays.ts`.
- `__board.rack({ rack: 'full', server: 1, pose: { slide: 1, lid: 1 }, overlay: 'air', work: 0.8 })`. `at: { x, z, turn }` stands it at another place. `null` takes it away.
- `stand: 'game'` poses a server of the game that runs. `feed: () => snapshot` gives the posed server a snapshot of its own: its processors at work.
- `await __board.rackSheet({ play: 'heatsink' })` gives a picture: eight moments side by side (`sheet.ts`).
- `stand: 'half' | 'full' | 'both'` says which racks stand, or a list says where: `[['a', 'full'], ['under', 'half'], ['e-low', 'half']]`. Their ids are the game's: the first of a kind has its name, the next ones are `rack3`, `rack4`. `roll: 1` rolls the half rack out, `half` and `full` take lists of devices, `out` and `lid` move the server, `cooler: true` hangs the air conditioner.
- `?preview=rack` (or `open`, `server`, `inside`, `rear`) shows it in the Gallery and in the shop's 3D view, with `&rack=full`, `&play=`, `&overlay=`, `&work=` and `&tier=` (`showcase/rack.ts`). `&tier=1` (to `3`) fills the open server with the parts of one tier.

## Not done

- The floor under the desk keeps the half rack's shade sheet while the rack is out.
- The space beside the deep server's board is bare steel.
