# The places of the room: the design

Status: a design of 2026-12-27. Steps 1 (the table, the commands, the save) and 6 (the network for many) are built. The owner's rule: the room has places where a PC or a rack fits. The player puts there what he owns, from Parts. If that is a good idea is his decision, not ours.

Today the room has three fixed places: two for PCs (`DESK`, `PC2_SPOT`) and one for each rack (`RACK_SPOT`, `RACK_PLACE`). This design makes them rows of one table and adds the rest.

## The places

The room is 541 × 374 × 250 cm. World units: 187 a cm; x to the east, z out of the glass wall (`roomplan.ts`).

| Place              | Takes                                        | Where                                              | Goes when it is taken                         |
| ------------------ | -------------------------------------------- | -------------------------------------------------- | --------------------------------------------- |
| `desk`             | 1 PC                                         | on the desk, as today                              |                                               |
| `bench`            | 1 PC                                         | `PC2_SPOT`, as today                               |                                               |
| `under`            | 1 half rack, or 1 Mini or Micro tower        | `RACK_SPOT`, under the desk's east end             | drawer unit, backpack                         |
| bays `a`, `b`, `c` | 1 full rack, **or** a shelf for 3 PCs        | the back wall, middle at x −19,500, −4,000, 11,500 | `b`, `c`: the picture, the cabinet, its plant |
| bays `d`, `e`      | a shelf for 2 PCs, under the air conditioner | the back wall, middle at x 27,350, 42,250          | `d`: the picture, the cabinet, its plant      |
| `w`                | a shelf for 3 PCs                            | the west wall, z 25,900 to 40,500                  | the fig                                       |

- **The foot of each shelf** (`a-low` … `e-low`, `w-low`) takes a PC or a half rack. The half rack rolls out for its rear, as it does under the desk.
- **At the most**: 19 PCs, or 3 full racks with the rest of the room round them, or 7 half racks. All mixed: 3 full racks, 4 half racks and 6 PCs.
- **A full rack takes its whole bay**: `a` excludes `a-low`, `a-mid`, `a-high`.
- **Bay `c` is today's place of the full rack**, to the unit. So an old game looks the same.
- **No full rack at `d` and `e`**: the bed's foot leaves 34 cm for a server that needs 77.
- **The shelf comes with the first PC of its bay** and goes with the last one. It is no thing to buy: one step less, and no bay can hold a shelf that is of no use. It is 78 × 32 cm, 219 cm high (147 at `d` and `e`). Its boards are 7, 79 and 151 cm over the floor.

Free space with all places taken (measured in the plan):

| What                                               | cm  |
| -------------------------------------------------- | --- |
| before a server that is out at `c`, to the desk    | 107 |
| a server out at `a`, to the shelf on the west wall | 113 |
| the same, to a half rack there                     | 84  |
| a server out at `a`, to the chair                  | 45  |
| a server out at `c`, to the bed                    | 8   |
| behind the full racks                              | 40  |
| the open door's edge to the rack at `a`            | 46  |
| the bed's foot to a half rack at `d`               | 100 |

- **The door** opens fully, and the way from it to the desk is free, also with a server out. The way to the bed goes past the racks' fronts: a server that is out closes it until it is back in.
- **The glass** has nothing new before it. The view from the desk stays as it is.
- **With racks at `a`, `b` and `c`** the player reaches their rears from the west end, by the breaker panel.

### What moves, what stays

- **Moves once, for every game**: the breaker panel, 29 cm to the west (x −35,000). Bay `a` would hide half of it. It stays clear of the open door.
- **Stays**: the bed, the bedside drawer, the bookcase, the rug, the chair, the bench with its lantern and its aloe, the east shelf, the air conditioner, all lamps. They make it a bedroom.

## Each place in use

| Place       | Circuits   | Network                                                 | Screen                   | Camera and hand                                                          |
| ----------- | ---------- | ------------------------------------------------------- | ------------------------ | ------------------------------------------------------------------------ |
| `desk`      | room       | a jack of the router, as today                          | the monitor              | as today                                                                 |
| `bench`     | room       | the trunk at the foot of the glass, as today            | the switch box, as today | as today, the door opens 88 degrees                                      |
| `under`     | room       | a half rack as today; a PC: up the column with its lead | the switch box           | a PC: from the front, low; its cord side is to the west                  |
| `w` (3)     | room       | along the skirting to the trunk                         | the jack on its shelf    | the PC is turned a quarter, its glass to the east                        |
| `a` `b` `c` | room, wall | the ladder; the duct of a rack or the post of a shelf   | the jack on its shelf    | PCs turned half round, glass to the desk; a rack's rear through the wall |
| `d` `e`     | room, wall | the ladder's end goes on along the wall                 | the jack on its shelf    | the same; no rear view is needed                                         |

- **Sockets**: the wall plate with its European socket as it is now, never another look. Each bay has one plate of the wall circuit on the plain wall, 48 cm up: beside a full rack as today (x = its middle − 8,900), in the cord gap of a shelf (x = its middle + 6,000). It comes with the wall circuit. A strip on the shelf's post feeds its boards. Before the wall circuit is bought, the bays hang on the room circuit by a cord along the skirting.
- **Which circuit**: the rule of `power.ts` stays. The first supply takes the nearest circuit that the place offers, and the player can change it. Only the list of what a place offers comes from the table.
- **A PC needs no space behind it.** Its ports look to its side, so the player reaches them from the front. Each bay leaves 5 cm there for the plugs.
- **The screen**: one monitor for all, as today. The focus says which machine it shows. A PC on a shelf puts its video cable in a jack on the shelf's post; from there one lead goes to the switch box, and it is scenery. So the rule "no video cable, no picture" stays, and no cable of 4 m hangs through the room. The switch box shows one lamp for "the desk", one for "the others".
- **Heat**: all watts go into the air of the room, as now (`climate.ts`): one air, no zones. A place changes nothing in the rules. The Airflow overlay draws each machine's warm air where it stands.
- **The router has 4 jacks.** Each PC takes one, and so does each switch. That is the first real limit of a room with many PCs. Rule: a PC in a room with a switch takes a port of the nearest switch when the router is full, and a switch with no jack hangs on the next switch. A shelf with PCs and no rack in the room: the shop sells a small 8-port switch that goes on the shelf's post. Built: `cabling.ts`, `switches.ts`, `site/smallSwitch.ts`. One jack is kept for the first switch. A shelf has one small switch at the most. It hangs itself on the shelf with the most PCs, goes when its shelf goes, and then waits for the next shelf. In the room (`world/smallswitches.ts`) it hangs on the inside of the post beside the PCs' ports. Each port with a cable has a lead that goes into the shelf's duct (`ducts` makes it high enough), and its lights are the ports of `Snapshot.rackNet`.

## In the hand

- A PC and a rack come **into Parts**, not into the room. They wait there, off, with no cord. A server still goes into a rack, by its unit.
- Drag it out: each free place that takes it lights up on the floor or on its board, in the accent colour (`dropmarker.ts`, `0x3be3ff`). The place under the pointer is brighter, the machine stands in it, and its shelf shows as a ghost. A full rack also shows, in a dashed line, how far a server comes out.
- A place that is taken or too small does not light. Over it the label says why ("a full tower is too high for under the desk").
- The label: the name, the place, what comes with it, the watts that are free on its circuit.
- **To move a machine**: switch it off, then drag it by its case or its rack to another place, or back to Parts. Its cords come off. A rack moves with its servers in it.
- `desk` can be empty. The monitor, the desk's height and the light bake follow the PC that stands there, or the last one that did.

## The data

One table, no DOM, no three: `src/worker/game/site/places.ts`.

```ts
type PlaceId =
  | 'desk'
  | 'bench'
  | 'under'
  | 'a'
  | 'b'
  | 'c'
  | `${'w' | 'a' | 'b' | 'c'}-${'low' | 'mid' | 'high'}`
  | `${'d' | 'e'}-${'low' | 'mid'}`;
interface PlaceSpec {
  id: PlaceId;
  name: string; // "Bay B, middle board"
  takes: readonly ('pc' | 'half' | 'full')[];
  /** The largest case (its tier): under the desk 1. */
  maxCase?: number;
  /** The places that are gone while this one is taken. */
  excludes: readonly PlaceId[];
  circuits: readonly CircuitId[];
  /** What leaves the room. */
  clears: readonly Decor[];
}
```

- `canStand(what, place, taken)` gives `ok` or the reason. The drop, the shop's text and the check of a save all ask it. `placeSpec(id)` is a row of the table.
- A PC has its place in `Game.place`, a rack in `Rack.place`. `null` is in Parts. A server has none: its rack says it.
- **The commands** (`site/placeGame.ts`, messages `placePc {machine?, place}` and `placeRack {rack, place}`): put, move, and with `place: null` take back to Parts. All that moves must be off. Its cords to the room come off (`ROOM_CORDS`). In Parts nothing has power, a jack or a switch.
- **The snapshot**: `MachineSummary.place` for a PC, and `id`, `kind` and `place` for each of `site.racks`.
- **What the shop does until step 7**: a PC goes to `desk` or `bench`, a rack to the home place of its kind (`under`, `c`). When that is taken, it goes to Parts.
- A case that is too high for the place is refused when the player fits it.
- The metres are render data: `src/features/room/render/three/spots.ts` gives each `PlaceId` its point, its turn, its shelf, its way of the leads and its view. `spots.test.ts` holds the spots against each other: no two overlap that do not exclude each other, the door's swing is free, a server comes out, no spot is before the glass.
- `MACHINE_PLACES` goes. What fits is what the table takes.

### Racks

`RackId` is the kind and the name in one (`'half' | 'full'`). It becomes a plain id, with the kind beside it: `Racks.stands: Map<RackId, Rack>`, a `Rack` with `kind`, `place` and `gear`. The first rack of each kind keeps the ids `half` and `full`, so the saves, the camera's ids (`rack.half`, `rack.full.u12`), the battery loads and the tutorial go on. The next ones are `rack3`, `rack4`, and `rackName(id)` calls them "3rd rack", "4th rack". The 3D uses the same ids and draws every rack at its place.

### The save

No new version: two optional fields.

- `machines[].place` and `fleet.firstPlace`: absent means `desk` for machine 1 and `bench` for the other PC. `null` means in Parts. A server has none: its rack says where it is.
- `site.racks.stands: [{ id, kind, place }]`: absent means `half` at `under` and `full` at `c`. So the save of today's room does not change by a byte. The gear stays under the id of its rack.
- A save with two things in one place, or with a thing in a place that does not take it, is refused by `canStand` (`checkPlaces` in `site/placeSave.ts`), as a rack's units are today.

## What assumes two PCs or one rack of a kind

Found by a search for the names, not by a build. All paths from `src/`.

| Area         | Files                                                                                                                                                                                                                                                                          |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Sim, places  | `worker/game/machineKinds.ts`, `worker/game/game.ts` (`addPc`), `worker/game/site/{racks,rackGame,rackSave}.ts`, `worker/game/saveCheckFleet.ts`, `worker/game/persistFleet.ts`, `worker/game/typesFleet.ts`                                                                   |
| Sim, shop    | `features/economy/sim/{shop,machineOffers}.ts`                                                                                                                                                                                                                                 |
| Sim, power   | `features/site/sim/{types,circuits,power,machines,gear,rackSnap,siteSnap,siteTick,siteWarnings,siteCommands,roomSave}.ts` (`Loads` has the keys `half` and `full`)                                                                                                             |
| Sim, network | `features/network/sim/{cabling,uplinkMeter,rackNetSnap}.ts`                                                                                                                                                                                                                    |
| 3D, PCs      | `features/board/render/three/world/{places,pcs,pcask,pcbuild,pcpark,pcswap,held,lines,follow,shellmake,clock,gameload}.ts` (`held.other` is one machine), `machine/bench.ts`, `benchruns.ts`, `benchline.ts`                                                                   |
| 3D, racks    | `world/{racks,rackids,rackview,rackears,rackleads,rackroll,rackhands,rackwork,rackpower,serverflight,serverhands,serversights,site,pointer,anchors,devrack}.ts`, `rack/gear/{layout,cables}.ts` (a plan for each kind), `rack/roll.ts`                                         |
| The room     | `features/room/render/three/roomplan.ts`, `backwall/{plan,backwall,rackspot,conduit,ladder,cabinet,breaker,lamplit}.ts`, `room3d/{shell,stages}.ts`, `features/site/render/three/aircon/roomways.ts`                                                                           |
| Pages, sound | `app/audio/rackAmbience.ts`, `core/ui/logicRack.ts`, `features/board/ui/viewStepNow.ts`, `features/business/ui/servers/{RackPicture,serversModel,serversState}`, `features/economy/ui/shop/{PcOffer,RackOffer,PickerRung}.tsx`, `features/tutorial/ui/{secondPc,rackGuide}.ts` |

**A PC has no turn today.** `placeOf` gives an offset only. The live layers, the hands and the overlays work in the machine's own space (`stage.place`, `stage.near`). They must take a turned machine. This is the largest risk in the 3D part, so it is a step of its own (step 3).

**Built (step 3, 2026-12-28).** `spots.ts` has a row for each place, and each machine has a `Stand` (`core/render/three/stand.ts`): a point and a turn. [`interact.md`](render/interact.md), "The PCs in the room", and [`board.md`](render/board.md) have it as it is.

- **One raceway over the skirting** carries the mains, the network and the video of all PCs at the walls. A duct goes up beside each shelf.
- **Bay `e` stands 2 cm west** of the first plan, clear of the raceway on the east wall.
- **At the router, one network lead** stands for all PCs after the first.
- **A PC at a wall has the light of its place** (`pclight.ts`, [`light.md`](../src/features/room/light.md) "The light grid"). The desk's and the bench's keep the probe's.

## The light

A bake for each layout is not possible: the places give thousands of layouts, and the atlas is full (15.99 of 16 MB). So the bake keeps only what never moves, and all that a place brings gets its light at run time.

1. **One last full bake, of the empty room.** The breaker panel is at its new place. The cabinet, the picture, the fig, the drawer unit, the backpack and all rack things are out of the atlas: they are 24 of the 102 receivers and 60,000 of the 606,000 texels that the charts use. The second face of the back wall goes too. The room's still things keep the light they have now.
2. **Light for what a place brings: a grid of probes.** Of the same bake, at 7 × 4 × 5 points (about 80 cm apart), 4 coefficients in each colour for each of the 13 groups: about 45 KB. `LightmapMix` already has the weights of the groups. The machines, the shelves and the decor read the grid. This is the plan that `light.md` names for the moving things ("a grid of baked probes").
3. **The shade that a thing leaves: a sheet for each place.** One soft dark sheet on the floor and one on the wall, one channel, 64 × 64, for each of four shapes (full rack, half rack, shelf of 3, shelf of 2). All sheets of the room are one draw. The pictures of this design use a plain version of it, and it already sets the things on the floor.
4. **The lamps**: `lamplit.ts` has the rack's place in its shader. It takes the place as a uniform of each rack instead.

What we lose: the light that a rack throws back on the wall, and exact shadows of the lamps behind it.

**Built (step 2, 2026-12-28)**; [`light.md`](../src/features/room/light.md), "The room bakes empty", has it as it is. It differs from the design in this:

- **The cabinet, the picture, the drawer unit and the backpack keep light maps**, each kind baked alone in the empty room. They have one place each, so nothing asks for the grid, and a grid of 80 cm cannot show the picture's lamp on the picture. The atlas has the room for them.
- **The grid has six faces a point**, not 4 coefficients: they never give negative light, and the shader reads them in three lookups. The file is 64 KB.
- **The sheets' pictures come from the shape's boxes** when a shape first stands somewhere: no baked file. A sheet does not know its place by name: `ShadeAt` is a shape, a point and a turn, so steps 3 and 5 add rows to `shadesOf`.

## The cost

### To draw

Measured with copies of today's models in the real room (High, 1600 × 900, one view from the desk over the back wall; the computer was shared, so take the times as a rough size):

| Room                                  | Draws, main pass | Triangles | Time a picture |
| ------------------------------------- | ---------------- | --------- | -------------- |
| today, both racks                     | 143              | 0.32 M    | 6.3 ms         |
| 3 full racks and the half rack        | 268              | 0.35 M    | 6.3 ms         |
| mixed: 2 full, 4 half racks and 9 PCs | 3,086            | 2.8 M     | 31 ms          |
| 18 PCs                                | 6,295            | 5.7 M     | 44 ms          |

6.3 ms is the limit of the screen's clock, so the first two rows have time left.

**The racks are cheap already. The PC is not**: from afar one still PC is about 430 meshes and 300,000 triangles. So:

- **A far PC** (built: [`render/farpc.md`](render/farpc.md)): one body with pictures of its own parts on it, one glass, one glow. 3 draws and 8,000 triangles at the most. The parts that the player knows it by stay: the case, the board, the cooler, the cards, the fans' rings, the RGB. It is made once for each set of parts and shared by PCs that are the same.
- **Only one PC is a full machine**: the one in focus. The one that the camera flies to is built in slices on the way, as the second PC is today (`pcbuild.ts`). `held.other` stays as the one before it, so to go back is quick.
- **A rack near or far** as today, one near at a time. The same servers of all racks draw as copies.
- **What changes in a far machine** is a small table (on, load, warning), read by the shader: no new mesh, no picture asked for by a still machine.
- **The budget**: all machines that are not in focus take at most 80 draws and 300,000 triangles, in any layout. A test counts them, as `rack.test.ts` does.

**The racks as built** (step 5; High, 1600 × 900, the eye's camera with no shadow pass; 3 full and 4 half racks, the most that stand at once):

| View                                | Two racks: draws, triangles | Seven racks: draws, triangles |
| ----------------------------------- | --------------------------- | ----------------------------- |
| from the desk over the back wall    | 30, 0.04 M                  | 146, 0.15 M                   |
| near the full rack at the back wall | 318, 0.36 M                 | 664, 0.77 M                   |
| from the west wall along the racks  | 159, 0.29 M                 | 602, 0.79 M                   |

A far rack takes 22 to 27 draws, with one server or with eight. Seven far racks are over the 80 draws of the budget, and inside its triangles. The rest of the way is one set for the same parts of all racks: each rack has its own shade today (`shade.ts`), so nothing joins over two racks.

### To simulate

Measured with `npm run bench:fleet -- fullest` on a shared computer: 3 full racks, 4 half racks and 6 PCs. Each rack has a switch, so 67 servers fit: **73 machines**.

The message is the time to make it and to post it. "Before" is step 1; "now" sends only what changed (`docs/ARCHITECTURE.md` "The view message"). Both ran in turns in one process, on a shared computer: take the times as a rough size (medians, ms).

| Machines | Load | A tick, before | now | A page message, before | now |
| -------- | ---- | -------------- | --- | ---------------------- | --- |
| 1        | idle | 2.0            | 1.9 | 9.4                    | 5.8 |
| 1        | busy | 2.3            | 2.4 | 8.9                    | 6.9 |
| 10       | idle | 4.6            | 4.1 | 8.8                    | 5.8 |
| 10       | busy | 6.8            | 6.2 | 10.1                   | 8.1 |
| 73       | idle | 19             | 16  | 21                     | 10  |
| 73       | busy | 37             | 32  | 41                     | 21  |

- At 3x speed (12 ticks and 10 messages a second) the fullest room takes about 60 % of the worker, busy, where it took 85 %. At 1x it takes a quarter. No limit is needed for the campaign: the power of the room ends at about 20 machines that run.
- **A machine out of view runs at a learned pace already** (`features/cpu/MULTICORE.md`). To make plain timers of its programs would save about 5 ms of a busy tick, and the money and the jobs would no longer be the same to the dollar. So it is not done.
- Things that grew with the square of the machines and are fixed: each server worked out the cables of the whole room for its link, the load balancer chose again for each machine that asked, and each machine looked through all clients that wait.

## The steps

Each step merges by itself, and the game plays as before after each one.

| Step | What                                                                                                                                                                                                          | Needs   |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| 1    | **The table and the save.** `places.ts`, `canStand`, `machine.place`, racks by id, power by the table. The game still fills only today's places. Old saves load. A row in `bench:fleet` for the fullest room. |         |
| 2    | **The room without baked guests.** Built. The probe grid, the shade sheets, the panel's new place, the last full bake. No new place yet.                                                                      |         |
| 3    | **A PC at any spot, with a turn.** Built. `spots.ts`, turned machine space, the cords and the views of each place, the shelf's model.                                                                         | 1       |
| 4    | **The far PC.** Built. Its model, its state table, the budget's test. It takes over from every still PC, wherever it stands.                                                                                  |         |
| 5    | **More racks of a kind.** Built. `held.racks` as a list, the ladder and the ducts for each bay, the rear view, the roll at each foot.                                                                         | 1       |
| 6    | **The network for many.** Built. PCs on a switch, switches in a row, the small switch.                                                                                                                        | 1       |
| 7    | **From Parts into the room.** The shop sells PCs and racks without a limit, the lit places, the move of a machine, the pages and the guides for many.                                                         | 1, 3, 5 |

- **First, at the same time**: 1, 2 and 4. They touch different files: the sim, the room with its bake, the machine's far model.
- **Then, at the same time**: 3, 5 and 6. Steps 3 and 5 both use `spots.ts`: step 3 writes it first, on the first day.
- **Last**: 7. The player sees the new places only then.
- Step 2 needs the graphics card for about 80 minutes, once.

## Decided by the owner (2026-12-27)

1. The shelf is free: it comes with the first PC of a bay and goes with the last one.
2. The fig, the picture and the cabinet go when their place is taken, and come back when it is free.
3. The full rack does not need the half rack first: any order, once the level allows it.

## What step 7 must change

These texts and goals still take it that the half rack comes first, or that there is one rack of a kind:

- `features/economy/ui/progress/leveluiGoal.ts` `rackGoal`, `leveluiProjects.ts` `projectGoal`: "Save for the half rack" hides the last goal when the full rack came first.
- `features/tutorial/ui/rackGuide.ts`, `rackGuideTasks.ts`: the card waits for `rack1`, and the tasks take it that the server has the half rack's whole kit. The kit of `server2` has no second supply, memory, drive or OS.
- `features/economy/sim/machineOffers.ts`: a server goes to `half` or `full` only, and `rack2` says "The half rack stays".
- `features/business/ui/servers/{ServersRoom.tsx,serversModel.ts}`, `RackOffer.tsx`, `rackCards.ts`, `app/audio/rackAmbience.ts`, `core/ui/logicRack.ts`: the names, the texts and the sounds of two racks.
- Pictures of the light (step 2): a room with the full rack and no half rack has none yet.
