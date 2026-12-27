# The server rack: the plan

The end of the first version of the game: a room with two PCs and one full rack, and a wall socket that gives no more. This file is the contract between the people who build it. Change it in the same commit as the code that breaks it.

## Decided (owner, 2026-12-27)

- The rack model is good enough. Each part of it now gets a real function, a real inside (LOD) and a real animation.
- **Two racks, one after the other.** First a **half rack under the desk's east end**: the drawer unit and the backpack go when the player buys it. Later the **full rack** on the wall behind the viewer, which is empty today. The half rack stays when the full one comes.
- **The last limit of the game is the power that a room of an apartment can give.** It is not a count of machines.
- **The plugs and the sockets are European and stay as they are.** So the mains is 230 V, and each number of the power follows from that.

## The places

- **Half rack** (`RACK_SPOT`): open, 9 units, 487 mm deep, so it stays under the desk's top. It takes **short servers** (400 mm deep) only. It is on the room's circuit.
- **Full rack**, open, full height: **36 units** (at the hardware's scale it is 2.05 m of the 2.5 m room). Its rear is to the front wall (`FRONT_Z`), with 40 cm of free space behind it, so the player can work at the rear. Its front looks at the window.
- The view can turn right round and go behind the rack. The things that a wall needs stand beside it: the breaker panel, the rack's own outlet, a cable ladder under the ceiling from the router's column to the rack, the air conditioner.
- One scale for hardware (23 units a mm, `rack/plan.ts`), as the PC.

## The power of the room

| Limit                           | Breaker     | Trips over | Continuous (80 %) |
| ------------------------------- | ----------- | ---------- | ----------------- |
| The room's circuit (from day 1) | 10 A, 230 V | 2,300 W    | 1,840 W           |
| The wall circuit (bought)       | 10 A, 230 V | 2,300 W    | 1,840 W           |

Built: [`SITE.md`](../src/features/site/SITE.md). A circuit belongs to a place: the wall circuit has its outlet at the back wall, so the half rack under the desk cannot use it.

- **3,680 W continuous is the end.** No third circuit exists: one main fuse and one contract feed the whole flat, and the kitchen needs its part. The shop says so.
- A breaker is thermal: it holds 100 % for ever, it trips in about 3 minutes at 130 %, in under one at 200 %. All that is on its circuit goes dark. The player switches it on again at the panel, after he takes load away.
- All that the machines draw becomes heat in the room. The air conditioner takes heat out, and it takes its power from the same circuits. So each watt of cooling is a watt that no server gets.

## The rack's units

| Gear           | Units | What it does                                                                                          |
| -------------- | ----- | ----------------------------------------------------------------------------------------------------- |
| Patch panel    | 1     | ends the cables that come from the ladder                                                             |
| Switch         | 1     | joins the servers to the router; its uplink and its ports have a speed                                |
| Server         | 2     | one machine (`MachineKind` `server`)                                                                  |
| Battery supply | 2     | rides through a trip or a cut bill for some minutes; one a rack at the most                           |
| Power strips   | 0     | two, upright at the rear (A and B): one on each circuit, so each server can take one supply from each |
| Power strip    | 1     | the half rack's one strip, at the rear on the battery supply                                          |
| Cable bar      | 1     | rings that hold the patch leads between the panel and the switch                                      |
| Blanking panel | 1     | closes an empty unit: with it open, hot air goes back to the front                                    |

## The server

Two chassis, both 2 units, with the same board, processors, memory, supplies, fans and drives:

- **Short server** (400 mm): fits both racks. Its card slots take a short card only (a network card), so no graphics or neural card.
- **Deep server** (610 mm): fits the full rack only (700 mm deep). Its riser takes the PC's long cards behind the processors.

A server is a `Game` with the kind `server`: the same simulator, OS, jobs and network as a PC. What differs is its board tier (`board4`, "Server board", level 14), its chassis and the parts they take.

| Part       | In a server                                                                                                                                                                       |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Processors | two sockets of the server size (`socket-s`). A server works with one. Many cores at a lower clock, a large shared cache, more memory channels                                     |
| Heatsinks  | passive and low, no fan of their own: the fan wall and the air guide cool them                                                                                                    |
| Memory     | the PC's own ECC sticks (`ram3`, `ram5`), eight slots, four on each processor. No plain sticks: the board refuses them                                                            |
| Supplies   | two hot-swap bays (`psu-bay`). With one good supply the server runs. Both share the load                                                                                          |
| Fans       | a wall of five hot-swap fans of 80 mm (`fan-bay`). The server runs with one dead, and the others turn faster. Fan power goes with the cube of the speed                           |
| Drives     | sixteen hot-swap bays at the front (`drive-bay`), a drive pulled while it runs, a mirror or parity that rebuilds, hot spares ([`STORAGE.md`](../src/features/storage/STORAGE.md)) |
| Cards      | three slots on a riser, for the PC's network, graphics and neural cards                                                                                                           |
| Management | a small computer of its own on the board (the management controller): it runs on standby power, reads the sensors, and switches the server on and off from the laptop             |
| No         | USB heap, monitor, sound, liquid loop, helper module                                                                                                                              |

The player opens a server and changes its parts by hand, as with a PC: [`render/rack.md`](render/rack.md) "The hands".

Fans, supplies, drives and memory wear out, one part at a time, each with a sign long before (`STORAGE.md` "Parts that wear out"). About one part for each server in 2 hours at 1x. The server goes on, and the player changes the part.

## The ladder of server parts

Owner, 2026-12-27: a server has all the kinds of part that a PC has, in its own grade, and each kind has its tiers. The tiers open from level 14 to 18.

| Kind           | Tiers                                                                                                                                    |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Processors     | 4, 6 and 8 cores, two threads each; one or two in a server                                                                               |
| Memory         | registered ECC sticks with a buffer chip, three tiers; more bytes a stick than a PC's. No mix with the PC's own ECC sticks in one server |
| Heatsinks      | aluminium, heat pipes, vapour chamber; all passive                                                                                       |
| Fans           | standard, high speed, two rotors that turn against each other                                                                            |
| Supplies       | 500 W, 1 kW, 1 kW with a better efficiency                                                                                               |
| Boards         | two: the first with DDR4, the second with DDR5, more lanes and a faster management controller                                            |
| Network cards  | two ports a card, 10, 25 and 100 Gb                                                                                                      |
| Drives         | a hard disk for servers, a SATA one, an NVMe one, all in the front bays; the controller makes the sets                                   |
| Graphics cards | passive, cooled by the fan wall, in the deep server; two tiers                                                                           |
| Neural cards   | passive, in the deep server; two tiers                                                                                                   |
| Secure module  | the PC's own                                                                                                                             |

## Names that the workers share

- Slot types: `socket-s` (server processor), `heatsink-s`, `psu-bay`, `fan-bay`, `drive-bay`. The memory stays `dimm`, a card stays `pcie`.
- `Business.site`: the state of the room that no machine owns. `site.power` (circuits, breakers, what is on each), `site.climate` (the air's temperature, the air conditioner), `site.racks` (up to two racks, `half` and `full`, each with its gear by unit: `worker/game/site/racks.ts`). Each has its own file, its own optional block in the save and its own part in the snapshot (`SnapSite`). A save without the block loads as a room without a rack.
- The power cord of a supply is the cable `cord:psu-bay0`, `cord:psu-bay1`. A server has no other power cable: the board feeds its parts.
- The seams, all in `src/features/board/sim`: `game/serverFeed.ts` `fedBays()` says which bays have power (from `site.power`: strip A or B, a circuit or the battery supply), its `inletC()` gives the room's air (`site.climate`) to every machine, and `serverAir.ts` `serverAir()` is the one function that turns fans into cooling. `workingCpus(board)` (`boardPower.ts`) is the list of processors that draw power; `socketCpus(board)` (`sockets.ts`) are the ones that run together: the first, and the second when it is the same model.
- Messages: `rackAdd {kind, rack, unit?}`, `rackMove {id, rack, unit?}`, `rackRemove {id}`. `setFeed {machine, supply, outlet}`, `setBatteryCircuit {rack, circuit}`. The snapshot has `site.racks`, `site.power` (with `batteries` and `strips`) and `site.climate`, the summary of a server has `rack {id, unit}`.
- The state of a server's parts, for their lights: `devices[].burnt`, `worn` and `sign`, `storage[].bay`, `driveSets`, `spareBays` (`STORAGE.md` "The snapshot"). In the sandbox `failPart {deviceId, stage}` forces each one.
- The simulator says what is true. The renderer takes it from the snapshot and animates it. No rule lives in the renderer.

## The network of the rack

Code: `src/features/network/sim/cabling.ts` (who hangs where), `uplink.ts` (the upgrades), `traffic.ts` and `uplinkMeter.ts` (how full it is). The switch's numbers are in `rackswitch.ts`.

- A PC has a jack of the router. A server hangs on the switch of its rack with two cables: one for its clients, one for its controller. The switch hangs on the router by its **uplink**. All the traffic of the servers goes through it.
- **No switch in any rack**: each server needs a jack of the router, and one more for its controller. Each router has four jacks. Who comes too late has no cable, and the link says why. The clients' cables come first, then the controllers'. A rack without a switch uses the switch of the other rack.
- **The uplink** is one copper cable of 1 Gbit/s. A **second cable** ($250) joins with the first one and takes one more jack of the router. **10 Gbit/s modules** ($4,000) move it to the fast cages. No uplink is faster than the router's port. A switch sells with its upgrades.
- A full uplink holds the transfers back, so clients wait. The Servers page, the link's name on the Network overlay and the line of the port say so.
- The switch has one cord, in strip A. Dark, it takes the network of its rack down.

## Sharing the work

The router reads the port of a client and nothing else, so a type of client goes to one machine. The **load balancer** (`balancer.ts`) is a program that shares a type between several machines.

- $6,000, once, from level 14. It runs on one machine that the player picks, beside the jobs: OS 3 or later, 96K of memory free beside the OS, and processor time for each open connection and each megabyte. A move or a removal starts the machine again.
- Every client of a shared type goes through its machine, in and out. Is that machine off the network, then no client of a shared type comes in.
- **Fewest open**: the machine with the fewest open connections gets the next client. **In turn**: one after the other, a busy one too.
- It asks each machine of its groups every 5 seconds. Two missed answers leave a machine out, two good ones take it back. It carries 64 connections at the most.
- The player makes the groups in the port table: with the program installed the marks are boxes, and two or more in one type share it.

**The clients grow with what the fleet can serve** (`economy/sim/ownMachine.ts`, `clientShare.ts`). Every machine beside the first one that takes a type of client brings more of it, counted in PCs:

- a PC: one, whatever is in it (with one or two PCs nothing changed);
- a server: one for each two cores, four at the most, because its kernel starts and ends the jobs one by one. `cpus1` 2, `cpus2` 3, `cpus3` 4, two `cpus1` 4. With an OS before OS 3 it is one, because its other cores sleep.

A type comes 16 times as often as with one PC at the most. The reputation and the market (price, campaigns) work on top of it. So a fleet that is too slow for its clients loses them again: they wait, and the reputation falls. A group counts only while its load balancer is on the network. The Servers page says how many PCs a server counts for.

Measured at level 14 (two strong PCs, short servers with OS 3 in groups, Compute on PC 2 alone, 40 minutes at 1x, no campaigns, three seeds; dollars a minute). One seed is up to 40 % away from the mean, so small differences say nothing. The columns are the rules that were tried: one more for each type with a second machine, one for each machine, and one for each two cores.

| Beside the two PCs                        | By type | By machine | By cores (built) |
| ----------------------------------------- | ------- | ---------- | ---------------- |
| nothing                                   | 1,678   | 1,678      | 1,678            |
| 1 server                                  |         |            | 3,552            |
| 3 servers                                 | 2,418   | 4,181      | 6,487            |
| 3 servers with `cpus3`                    |         |            | 9,520            |
| 3 servers with two `cpus1`                |         |            | 8,967            |
| 6 servers                                 | 2,181   | 5,705      | 9,337            |
| 6 servers, second uplink cable or modules |         |            | 9,533            |
| 6 servers with `cpus3`, 10 Gbit/s modules |         |            | 11,105           |

- **It pays.** The price of the servers over what they add: 1 server ($175,000) 93 minutes, 3 (about $370,000) 77, 6 (about $780,000) 102. By machine it was 148 and 194 for 3 and 6. The second PC takes 42.
- **Better processors pay**, which they did not when every server brought the same. The step from `cpus1` to `cpus3` costs $7,000 and brings about $1,000 a minute, so its price is too low now.
- **One for each core is too many.** Tried with three and six deep servers: $9,377 and $13,943, but clients were lost and the reputation fell to 0.5.
- **The uplink:** one cable of 1 Gbit/s holds transfers back in 23 % of the ticks with six servers. The second cable takes that away, but no gain in income shows above the spread of the seeds. The modules were not better than the cable.
- **The later levels need servers that share Compute** (deep ones, with a graphics card and an NPU). With Compute on PC 2 alone its clients wait, and the reputation falls near its floor, also with no server. Level 16: $534 with no server, $7,010 with six servers of which three are deep and have OS 4. Level 18: $615 and $4,309, where the deep servers are full and the reputation stays at its floor.

## The controller

Each server has a management controller (`network/sim/controller.ts`), a small computer with a network jack of its own. It runs on the standby power of the supplies: it answers while the server is off, and not when both supplies are dark or its cable leads nowhere. The laptop's **Servers** page (`src/features/business/ui/servers/`) shows what it reads (temperatures, fans, supplies, drives and their sets, watts, and the parts that die soon) and has its buttons: on and off, restart, and the light on the front (`rackNet.controllers[].light`).

The same page has the racks as a picture. Gear is bought and moved there, with two clicks or one pull. A server moves only while it is off. The page also shows the power leads of each server and the battery supply (`setFeed`, `setBatteryCircuit`).

In the snapshot all of this is `Snapshot.rackNet` (`rackNetTypes.ts`): `router`, `switches` (with `ports` for the lights of the model), `balancer`, `controllers` (with `brings`, the PCs that it counts for). Messages: `setGroup {client, machines}`, `installBalancer`, `removeBalancer`, `setBalancing {how}`, `buyUplink {id, part}`, `remote {act}`.

## What the shop sells

All prices are placeholders, to be set by a play-through. Data: `RACK_OFFERS` in `machineOffers.ts`, the gear in `GEAR` (`racks.ts`).

| Offer     | Price    | Level | What comes                                                                                                                                                       |
| --------- | -------- | ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `rack1`   | $175,000 | 14    | the half rack, a patch panel, a switch, one bare short server; on the shelf a processor, its heatsink, two supplies, five fans, two ECC sticks, a drive and OS 3 |
| `server1` | $80,000  | 14    | one more short server for the half rack; on the shelf a processor, its heatsink, one supply and five fans                                                        |
| `rack2`   | $120,000 | 16    | the full rack with a patch panel and a switch, after the half rack                                                                                               |
| `server2` | $95,000  | 16    | a deep server for the full rack, with the same parts as `server1`                                                                                                |

- A server is off and bare when it comes, in the first free place from the foot. The view stays on the machine that the player looks at. Its name is "Server 1" and so on.
- Gear (bought on the laptop's Servers page): patch panel $400, switch $6,000, battery supply $15,000, blanking panel $40. It sells for 80 %. A server is not sold: it moves, and only while it is off.
- Processors: `cpus1` 4 cores $30,000, `cpus2` 6 cores $33,500 (level 15), `cpus3` 8 cores $37,000 (level 16). What they are, two of them in one server and what they earn: `src/features/cpu/SOCKETS.md`.
- Other parts: `heats1` $3,500, `psus1` 500 W $5,000, `psus2` 1 kW $11,000 (level 15), `fan80s` $300. The server board alone, for a burnt one, is $24,000.
- Measured with `cpus1`: one processor takes 116 W idle and 217 W at full load (58 C), two take 151 W and 335 W (59 C). 45 W of that is the board's own (`ownW`), and it never rests. With four fans of five the processors stay under their limit (67 C); with two fans they run at 90 % (77 C).

## Rules for each part

1. **Real**: its size, its form, its numbers and its limits agree with a real one. No brand, no copy of a real product.
2. **It works**: to take it out has a result, to break it has a result, and the player can see why.
3. **LOD**: from the room it is a clean shape and its lights. Near, it has its small parts. Through the overlay, its inside at work.
4. **It moves**: in, out, open, shut, running, failed. The order is the real one (the rails, the lid, the air guide, then the heatsink's screws in their order, then the socket's frame). The easing is the PC builder's.
5. **It costs little**: the rack in the room view stays under 60 draws and 150,000 vertices, with all that is in it. What nobody can see is not drawn.
6. **It is explained**: a tooltip in short words, a reason when the game refuses.

## The order of the work

**First wave** (they do not need each other):

1. The server as a machine: types, catalog, `site.racks`, buying, saves, snapshot. (sim)
2. The room's power and air: circuits, breakers, heat, the air conditioner. (sim and its panel)
3. The server processors: two sockets, many cores, the OS on them. (sim)
4. The cost of many machines: eight at work must not slow the game. (sim)
5. The place: the wall, the camera, the full rack, the ladder, the panel, the light bake. (render)
6. The server's inside: each part, its LOD and its movements. (render, development views)
7. The rack's gear: switch, patch panel, battery supply, power strips, their cables. (render, development views)

**Second wave** (on top of the first): supplies and battery, server air, drives, the switch and the load balancer, remote management, the hands on a server in the game, sounds, the guide, the economy, then a full play-through.
