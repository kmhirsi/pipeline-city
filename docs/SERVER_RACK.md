# The server rack: the plan

The end of the first version of the game: a room with two PCs and one full rack, and a wall socket that gives no more. This file is the contract between the people who build it. Change it in the same commit as the code that breaks it.

## Decided (owner, 2026-12-27)

- The rack model is good enough. Each part of it now gets a real function, a real inside (LOD) and a real animation.
- **Two racks, one after the other.** First a **half rack under the desk's east end**: the drawer unit and the backpack go when the player buys it. Later the **full rack** on the wall behind the viewer, which is empty today. The half rack stays when the full one comes.
- **The last limit of the game is the power that a room of an apartment can give.** It is not a count of machines.

## The places

- **Half rack** (`RACK_SPOT`): open, 9 units, 487 mm deep, so it stays under the desk's top. It takes **short servers** (400 mm deep) only. It is on the room's circuit.
- **Full rack**, open, full height: **36 units** (at the hardware's scale it is 2.05 m of the 2.5 m room). Its rear is to the front wall (`FRONT_Z`), with 40 cm of free space behind it, so the player can work at the rear. Its front looks at the window.
- The view can turn right round and go behind the rack. The things that a wall needs stand beside it: the breaker panel, the rack's own outlet, a cable ladder under the ceiling from the router's column to the rack, the air conditioner.
- One scale for hardware (23 units a mm, `rack/plan.ts`), as the PC.

## The power of the room

| Limit                           | Breaker     | Trips over | Continuous (80 %) |
| ------------------------------- | ----------- | ---------- | ----------------- |
| The room's circuit (from day 1) | 15 A, 120 V | 1,800 W    | 1,440 W           |
| The wall circuit (bought)       | 20 A, 120 V | 2,400 W    | 1,920 W           |

Built: [`SITE.md`](../src/features/site/SITE.md). A circuit belongs to a place: the wall circuit has its outlet at the back wall, so the half rack under the desk cannot use it.

- **3,360 W continuous is the end.** No third circuit exists: the building gives no more. The shop says so.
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
| Memory     | the PC's own ECC sticks (`ram3`, `ram5`) or registered sticks, eight slots, four on each processor. No plain sticks: the board refuses them                                       |
| Supplies   | two hot-swap bays (`psu-bay`). With one good supply the server runs. Both share the load                                                                                          |
| Fans       | a wall of five hot-swap fans of 80 mm (`fan-bay`). The server runs with one dead, and the others turn faster. Fan power goes with the cube of the speed                           |
| Drives     | sixteen hot-swap bays at the front (`drive-bay`), a drive pulled while it runs, a mirror or parity that rebuilds, hot spares ([`STORAGE.md`](../src/features/storage/STORAGE.md)) |
| Cards      | three slots on a riser, for the PC's network, graphics and neural cards and the server's own                                                                                      |
| Management | a small computer of its own on the board (the management controller): it runs on standby power, reads the sensors, and switches the server on and off from the laptop             |
| No         | USB heap, monitor, sound, liquid loop, helper module                                                                                                                              |

Fans, supplies, drives and memory wear out, one part at a time, each with a sign long before (`STORAGE.md` "Parts that wear out"). About one part for each server in 2 hours at 1x. The server goes on, and the player changes the part.

## The ladder of server parts

Owner, 2026-12-27: a server has all the kinds of part that a PC has, in its own grade, and each kind has its tiers. The tiers open from level 14 to 18. Data: `serverSpecs.ts` and its neighbours in `board/sim` (`serverCoolSpecs.ts`, `serverMemSpecs.ts`, `serverDriveSpecs.ts`, `serverCardSpecs.ts`, `serverBoardSpecs.ts`). `serverTakes.ts` says which parts a server takes, and the shop's server side lists them.

| Kind           | Level: part, price                                                                            | What the tier gives                                                                       |
| -------------- | --------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Processors     | 14: `cpus1`, $30,000. 15: `cpus2`, $33,500. 16: `cpus3`, $37,000                              | 4, 6 and 8 cores, two threads each: [`SOCKETS.md`](../src/features/cpu/SOCKETS.md)        |
| Memory         | 15: `rams1` DDR4 256K, $13,000. 17: `rams2` DDR5 512K, $24,000. 18: `rams3` DDR5 1M, $27,500  | more bytes a stick, so fewer sticks and fewer watts                                       |
| Heatsinks      | 14: `heats1`, $3,500. 15: `heats2` heat pipes, $5,500. 18: `heats3` vapour chamber, $8,500    | a cooler processor, so slower fans                                                        |
| Fans           | 14: `fan80s`, $300. 15: `fan80h` high speed, $700. 17: `fan80c` two rotors, $1,300            | more air, so a lower speed for the same work                                              |
| Supplies       | 14: `psus1` 500 W, $5,000. 15: `psus2` 1 kW, $11,000. 17: `psus3` 1 kW, $17,000               | room for cards; the third loses about half as much                                        |
| Boards         | 14: `board4` DDR4, $24,000. 17: `board5` "Server G2" DDR5, $27,500                            | 11 W less for itself, the DDR5 sticks, more lanes, half the self test                     |
| Network cards  | 16: `nics1` 10 Gb, $9,000. 17: `nics2` 25 Gb, $14,000. 18: `nics3` 100 Gb, $26,000            | two ports; cooled by the fan wall                                                         |
| Drives         | 15: `hdds1` disk 384K, $3,500, and `ssds1` SATA 192K, $6,500. 16: `nvmes1` NVMe 256K, $15,000 | room, long life, speed; sets and wear: [`STORAGE.md`](../src/features/storage/STORAGE.md) |
| Graphics cards | 16: `gpus1`, $33,000. 18: `gpus2` stacked memory, $37,000                                     | the work of the PC's best card for fewer watts                                            |
| Neural cards   | 16: `npus1`, $22,000. 18: `npus2` stacked memory, $34,000                                     | the same grid at a higher clock and more memory                                           |
| Secure module  | the PC's own                                                                                  |                                                                                           |

Rules of the ladder:

- **Registered sticks** have a buffer chip that repeats the commands. It costs one tick of latency, and it lets one stick carry twice the banks. A PC refuses them. One server does not mix them with the PC's ECC sticks. The first board takes DDR4, the second takes DDR5.
- **Passive cards** have no fan. The fan wall cools them (`windPerC`). With one fan of five they throttle. They are long, so they need the deep server.
- **Only a server's supply loses power** (`loss`): the watts at the wall are more than the watts of the parts. A PC's supply loses nothing, as before.

### What each tier does, measured

Deep server, room at 25 C, the wall's watts with all parts idle and at full load. The computer was shared, but these numbers do not depend on its speed.

| Server                                            | Idle W | Full W | Processor C | Fan speed |
| ------------------------------------------------- | ------ | ------ | ----------- | --------- |
| one `cpus1`                                       | 110    | 224    | 58          |           |
| two `cpus1`, two `psus1`, five `fan80s`, `heats1` | 139    | 350    | 59          | 78 %      |
| the same with `heats2`                            | 139    | 339    | 55          |           |
| the same with `heats3`                            | 139    | 334    | 52          |           |
| the same with `fan80h`                            | 138    | 345    | 59          | 52 %      |
| the same with `fan80c`                            | 138    | 338    | 59          | 41 %      |
| `heats3` and `fan80c`                             | 138    | 330    | 52          | 29 %      |
| two `psus2`                                       | 144    | 349    | 59          |           |
| two `psus3`                                       | 131    | 333    | 59          |           |
| `board5` with two `rams2`                         | 122    | 321    | 59          |           |

Work: 4,800 ticks of one class of job with one `cpus1`, the wall's mean watts, and the energy for each job (W x minutes). Memory is the mean of four runs; its jobs a minute differ by about 1 from run to run, so read the watts.

| Part                                 | Jobs a minute    | W             | W min a job   |
| ------------------------------------ | ---------------- | ------------- | ------------- |
| graphics jobs, PC card `gpu2`        | 5.0              | 247           | 49            |
| PC card `gpu3`                       | 14.3             | 272           | 19            |
| `gpus1`                              | 15.6             | 262           | 17            |
| `gpus2`                              | 22.6             | 264           | 12            |
| neural jobs, PC cards `npu1`, `npu2` | 19.7, 18.6       | 175, 179      | 8.9, 9.6      |
| `npus1`, `npus2`                     | 19.9, 19.1       | 180, 182      | 9.0, 9.5      |
| web jobs, PC card `nic3` 40 Gb       | 19.1             | 196           | 10.3          |
| `nics1`, `nics2`, `nics3`            | 19.1, 19.4, 19.4 | 179, 179, 184 | 9.4, 9.2, 9.5 |
| memory, two `ram3` (PC)              | 11.0             | 208           | 19            |
| one `rams1`, two `rams1`             | 10.3, 9.6        | 205, 209      | 20, 22        |
| `board5`: two `ram5` (PC)            | 10.4             | 203           | 20            |
| one `rams2`, two `rams2`             | 10.6, 9.5        | 194, 201      | 18, 21        |
| one `rams3`, two `rams3`             | 9.8, 9.8         | 196, 207      | 20, 21        |

What these numbers say:

- Heatsinks, fans, supplies and the second board pay in watts, and watts are the room's limit.
- The graphics cards pay in jobs and in watts.
- **The neural cards and the network cards give no more jobs yet.** One `cpus1` prepares about 20 neural jobs a minute, so it is the limit. The best internet plan is 20 Gb and the switch's ports are 10 Gb, so a 100 Gb card waits for a faster switch. Their gain today is 12 to 17 W against the PC's 40 Gb card.
- More memory than the jobs need gives no more jobs. One `rams3` replaces two `rams2`: the same bytes for $20,500 less and 5 W less.

## Names that the workers share

- Slot types: `socket-s` (server processor), `heatsink-s`, `psu-bay`, `fan-bay`, `drive-bay`. The memory stays `dimm`, a card stays `pcie`.
- `Business.site`: the state of the room that no machine owns. `site.power` (circuits, breakers, what is on each), `site.climate` (the air's temperature, the air conditioner), `site.racks` (up to two racks, `half` and `full`, each with its gear by unit: `worker/game/site/racks.ts`). Each has its own file, its own optional block in the save and its own part in the snapshot (`SnapSite`). A save without the block loads as a room without a rack.
- The power cord of a supply is the cable `cord:psu-bay0`, `cord:psu-bay1`. A server has no other power cable: the board feeds its parts.
- The seams, all in `src/features/board/sim`: `game/serverFeed.ts` `fedBays()` says which bays have power (from `site.power`: strip A or B, a circuit or the battery supply), its `inletC()` gives the room's air (`site.climate`) to every machine, and `serverAir.ts` `serverAir()` is the one function that turns fans into cooling. `workingCpus(board)` (`boardPower.ts`) is the list of processors that draw power; `socketCpus(board)` (`sockets.ts`) are the ones that run together: the first, and the second when it is the same model.
- Messages: `rackAdd {kind, rack, unit?}`, `rackMove {id, rack, unit?}`, `rackRemove {id}`. `setFeed {machine, supply, outlet}`, `setBatteryCircuit {rack, circuit}`. The snapshot has `site.racks`, `site.power` (with `batteries` and `strips`) and `site.climate`, the summary of a server has `rack {id, unit}`.
- The state of a server's parts, for their lights: `devices[].burnt`, `worn` and `sign`, `storage[].bay`, `driveSets`, `spareBays` (`STORAGE.md` "The snapshot"). In the sandbox `failPart {deviceId, stage}` forces each one.
- The simulator says what is true. The renderer takes it from the snapshot and animates it. No rule lives in the renderer.

## What the shop sells

All prices are placeholders, to be set by a play-through. Data: `RACK_OFFERS` in `machineOffers.ts`, the gear in `GEAR` (`racks.ts`).

| Offer     | Price    | Level | What comes                                                                                                                                                       |
| --------- | -------- | ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `rack1`   | $175,000 | 14    | the half rack, a patch panel, a switch, one bare short server; on the shelf a processor, its heatsink, two supplies, five fans, two ECC sticks, a drive and OS 3 |
| `server1` | $80,000  | 14    | one more short server for the half rack; on the shelf a processor, its heatsink, one supply and five fans                                                        |
| `rack2`   | $120,000 | 16    | the full rack with a patch panel and a switch, after the half rack                                                                                               |
| `server2` | $95,000  | 16    | a deep server for the full rack, with the same parts as `server1`                                                                                                |

- A server is off and bare when it comes, in the first free place from the foot. The view stays on the machine that the player looks at. Its name is "Server 1" and so on.
- Gear: patch panel $400, switch $6,000, battery supply $15,000, blanking panel $40. It sells for 80 %. A server is not sold: it moves, and only while it is off.
- Parts: the prices are in "The ladder of server parts".
- Measured with `cpus1` in the short server: with four fans of five the processors stay under their limit (67 C); with two fans they run at 90 % (77 C). 45 W is the first board's own (`ownW`), and it never rests.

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
