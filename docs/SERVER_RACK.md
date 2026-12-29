# The server rack: the plan

The end of the first version of the game: a room with two PCs and one full rack, and a wall socket that gives no more. This file is the contract between the people who build it. Change it in the same commit as the code that breaks it.

## Decided (owner, 2026-12-27)

- The rack model is good enough. Each part of it now gets a real function, a real inside (LOD) and a real animation.
- **Two racks, in any order** (owner, later on the same day: the level alone gates the full one). A **half rack under the desk's east end**: the drawer unit and the backpack go when the player buys it. The **full rack** on the wall behind the viewer, which is empty today. The half rack stays when the full one comes.
- **The last limit of the game is the power that a room of an apartment can give.** It is not a count of machines.
- **The plugs and the sockets are European and stay as they are.** So the mains is 230 V, and each number of the power follows from that.

## The places

- **Half rack** (`RACK_SPOT`): open, 9 units, 487 mm deep, so it stays under the desk's top. It takes **short servers** (400 mm deep) only. It is on the room's circuit.
- **Full rack**, open, full height: **36 units** (at the hardware's scale it is 2.05 m of the 2.5 m room). Its rear is to the front wall (`FRONT_Z`), with 40 cm of free space behind it, so the player can work at the rear. Its front looks at the window.
- The view can turn right round and go behind the rack. The things that a wall needs stand beside it: the breaker panel, the rack's own outlet, a cable ladder under the ceiling from the router's column to the rack, the air conditioner.
- Next, designed and not built: many places for PCs and racks, which the player fills from Parts ([`ROOM_PLACES.md`](ROOM_PLACES.md)).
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
| Memory     | the PC's own ECC sticks (`ram3`, `ram5`) or registered sticks, eight slots, four on each processor. No plain sticks: the board refuses them                                       |
| Supplies   | two hot-swap bays (`psu-bay`). With one good supply the server runs. Both share the load                                                                                          |
| Fans       | a wall of five hot-swap fans of 80 mm (`fan-bay`). The server runs with one dead, and the others turn faster. Fan power goes with the cube of the speed                           |
| Drives     | sixteen hot-swap bays at the front (`drive-bay`), a drive pulled while it runs, a mirror or parity that rebuilds, hot spares ([`STORAGE.md`](../src/features/storage/STORAGE.md)) |
| Cards      | three slots on a riser, for the PC's network, graphics and neural cards and the server's own                                                                                      |
| Management | a small computer of its own on the board (the management controller): it runs on standby power, reads the sensors, and switches the server on and off from the laptop             |
| No         | USB heap, monitor, sound, liquid loop, helper module                                                                                                                              |

The player opens a server and changes its parts by hand, as with a PC: [`render/rack.md`](render/rack.md) "The hands".

Fans, supplies, drives and memory wear out, one part at a time, each with a sign 30 minutes before (`STORAGE.md` "Parts that wear out"). About one part for each server in 2 hours at 1x, and the first server shows its first sign after 40 to 55 minutes. The server goes on, and the player changes the part.

## The ladder of server parts

Owner, 2026-12-27: a server has all the kinds of part that a PC has, in its own grade, and each kind has its tiers. The tiers open from level 14 to 18. Data: `serverSpecs.ts` and its neighbours in `board/sim` (`serverCoolSpecs.ts`, `serverMemSpecs.ts`, `serverDriveSpecs.ts`, `serverCardSpecs.ts`, `serverBoardSpecs.ts`). `serverTakes.ts` says which parts a server takes, and the shop's server side lists them.

| Kind           | Level: part, price                                                                      | What the tier gives                                                                       |
| -------------- | --------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Processors     | 14: `cpus1`, $3,600. 15: `cpus2`, $5,500. 16: `cpus3`, $7,500                           | 4, 6 and 8 cores, two threads each: [`SOCKETS.md`](../src/features/cpu/SOCKETS.md)        |
| Memory         | 15: `rams1` DDR4 256K, $450. 17: `rams2` DDR5 512K, $1,100. 18: `rams3` DDR5 1M, $2,600 | more bytes a stick, so fewer sticks and fewer watts                                       |
| Heatsinks      | 14: `heats1`, $90. 15: `heats2` heat pipes, $180. 18: `heats3` vapour chamber, $350     | a cooler processor, so slower fans                                                        |
| Fans           | 14: `fan80s`, $25. 15: `fan80h` high speed, $45. 17: `fan80c` two rotors, $90           | more air, so a lower speed for the same work                                              |
| Supplies       | 14: `psus1` 500 W, $250. 15: `psus2` 1 kW, $450. 17: `psus3` 1 kW, $700                 | room for cards; the third loses about half as much                                        |
| Boards         | 14: `board4` DDR4, $650. 17: `board5` "Server G2" DDR5, $900                            | 11 W less for itself, the DDR5 sticks, more lanes, half the self test                     |
| Network cards  | 16: `nics1` 10 Gb, $300. 17: `nics2` 25 Gb, $600. 18: `nics3` 100 Gb, $1,500            | two ports; cooled by the fan wall                                                         |
| Drives         | 15: `hdds1` disk 384K, $350, and `ssds1` SATA 192K, $300. 16: `nvmes1` NVMe 256K, $900  | room, long life, speed; sets and wear: [`STORAGE.md`](../src/features/storage/STORAGE.md) |
| Graphics cards | 16: `gpus1`, $7,000. 18: `gpus2` stacked memory, $8,000                                 | the work of the PC's best card for fewer watts                                            |
| Neural cards   | 16: `npus1`, $2,500. 18: `npus2` stacked memory, $2,900                                 | the same grid at a higher clock and more memory                                           |
| Secure module  | the PC's own                                                                            |                                                                                           |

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
| graphics jobs, PC card `gpu2`        | 4.0              | 220           | 55            |
| PC card `gpu3`                       | 7.1              | 256           | 36            |
| `gpus1`, `gpus2`                     | 7.0, 8.4         | 232, 233      | 33, 28        |
| neural jobs, PC cards `npu1`, `npu2` | 23.6, 23.3       | 183, 192      | 7.8, 8.2      |
| `npus1`, `npus2`                     | 23.8, 23.1       | 185, 187      | 7.8, 8.1      |
| web jobs, PC card `nic3` 40 Gb       | 29.8             | 208           | 7.0           |
| `nics1`, `nics2`, `nics3`            | 29.8, 30.6, 30.6 | 193, 193, 198 | 6.5, 6.3, 6.5 |
| memory, two `ram3` (PC)              | 13.5             | 213           | 16            |
| one `rams1`, four `rams1`            | 13.1, 12.6       | 204, 222      | 16, 18        |
| `board5`: two `ram5` (PC)            | 12.6             | 201           | 16            |
| one `rams2`, two `rams2`             | 12.9, 12.8       | 195, 203      | 15, 16        |
| one `rams3`                          | 12.7             | 198           | 16            |

What these numbers say:

- Heatsinks, fans, supplies and the second board pay in watts, and watts are the room's limit.
- The graphics cards pay in jobs and in watts.
- **The neural cards and the network cards give no more jobs yet.** One `cpus1` prepares about 20 neural jobs a minute, so it is the limit. The best internet plan is 20 Gb and the switch's ports are 10 Gb, so a 100 Gb card waits for a faster switch. Their gain today is 10 to 15 W against the PC's 40 Gb card.
- More memory than the jobs need gives no more jobs. One `rams3` replaces two `rams2`: the same bytes in one slot, for 5 W less.
- **The kernel hands a card to the next job at once** (`src/features/os/OS.md` "One card, one job"). Before, the card was free for 30 % of the time while jobs waited for it. Graphics jobs alone, 1,800 ticks, 3 seeds, without the boost of the next point: 32 jobs before and 43 after, and 41 with the kernel of a PC.
- **A server has a steady rate**, so it gains from a better kernel: "A server's steady rate" below. The numbers of jobs in the tables above are from before that rule. Only their watts are still right.
- **The second tier of the cards**: `gpus2` does 24 % more jobs than `gpus1` when the server gets only graphics jobs (82 and 66), `npus2` no more than `npus1`. With a mix of clients neither brings more money: at level 18 a deep server brings $4,900 a minute with the first tier of both and $4,400 with the second, with a spread of $400 (the first tier alone, at level 16: $1,200 for `gpus1`, $850 for `npus1`). So they cost only 5 % more than the first tier: who has no card yet takes them, and nobody needs to change.

### A server's steady rate

While the kernel of a PC takes jobs in, `ECONOMY.firmwareBoost` lets the whole machine run 12 times as fast, and so also the programs beside it. A server's kernel is made to wait less, so it got less of that boost: the best PC did more work than every server, and a Tiny-S8 did no more than a Tiny-S6. So a server whose OS is up runs at one steady rate, whatever its kernel does (`applyBoost`, `ECONOMY.serverRate`): **2, and 0.25 more for each core**. A PC keeps its boost.

The part for each core stands for the kernel's work. A real server shares it between its cores, and here one core does it, so without this part more cores brought nothing for short jobs. The three processors also have the same clock now (2.5): real processors of one family run as fast as each other while few cores work.

Jobs in a minute of play with a full queue, level 16, the best cards, OS 4 (300 + 900 ticks; the PC three seeds, the servers one):

| Clients         | best PC | `cpus1` | `cpus2` | `cpus3` | two `cpus3` |
| --------------- | ------: | ------: | ------: | ------: | ----------: |
| web, databases  |      16 |      28 |      41 |      48 |          72 |
| graphics        |      12 |      16 |      16 |      18 |          28 |
| neural          |      34 |      18 |      20 |      24 |          34 |
| calculation     |       6 |       6 |       8 |      12 |          34 |
| the level's mix |      18 |      21 |      30 |      41 |          63 |

- **Dearer hardware does more**, in each row and in the mix. Before, the mix was 18 for the PC and 13, 14, 18 and 14 for the servers.
- **Neural jobs alone** are still quicker on a PC: they are short, and the kernel prepares each one on one core. Two large processors reach it.
- **The queue is as long as the OS says** (12 jobs with OS 3, 16 with OS 4), on a large server too. It was 32 to 40 there. The same number of jobs came out, but each one waited two to three times as long, so it paid half. The OS menu can still make it longer.

### What a step costs, and when it pays

The rule: a step pays back in 15 to 75 minutes of play (240 ticks a minute at 1x), and the old part is sold for 80 %. `serverPrices.test.ts` holds it. The prices are real ones ([`GAME.md`](../src/features/economy/GAME.md) "Pay and prices"). What a step brings was measured before them, and is divided by 34 here, as the pay was; the dollars in the text of the other sections are still the old ones.

What brings money, measured with the steady rate: two strong PCs that share all their clients with three short servers with OS 3, level 16, 1,800 ticks, two seeds. The spread of the seeds is about a tenth of the income. With more servers each one brings less: in the played games a deep server with `cpus3` brings about $200 a minute at the end.

| Step                                                   | It costs | It brings a minute | It pays in |
| ------------------------------------------------------ | -------- | ------------------ | ---------- |
| a short server with `cpus1`, two `ram3`, a drive, OS 3 | $6,190   | $324               | 19 min     |
| `cpus2` for `cpus1`                                    | $2,620   | $93                | 28 min     |
| `cpus3` for `cpus1`                                    | $4,620   | $141               | 33 min     |
| `cpus3` for `cpus2`                                    | $3,100   | $48                | 65 min     |
| a second `cpus1` and its heatsink                      | $3,690   | $126               | 29 min     |
| a second `cpus3` and its heatsink                      | $7,590   | $107               | 71 min     |

The first server of all brings more ($363 a minute at level 14), and with the half rack it costs less than the next one with its memory, drive and OS: it is the reward for the time with two PCs, and it pays in 16 minutes.

- **One big processor or two small ones** cost the same and bring the same. The big one takes fewer watts (165 W against 190 W at full load) and leaves the second socket free for a second big one. The small ones can be bought one at a time.
- **A second `cpus3` pays now.** It does half as much work again, and it counts for six PCs in place of four. Another server brings more for its price, until the units or the watts run out.
- **Cards in a server are for a shop that sells Compute.** With the level's mix and no campaign, three deep servers with both cards earn as much as three short ones without cards. With a campaign and a high price for Compute they earn more ([`SITE.md`](../src/features/site/SITE.md) "The last goal").
- **Give Compute to the servers alone once two of them have cards.** A strong PC needs 300 ticks for a job of 8 threads. In a group with it, those clients wait at the PC: at level 18 with eight deep servers $1,600 a minute and a reputation of 0.5 with the PCs in the Compute group, and $2,340 and 1.1 without them.
- **A watt has a price only when the room is full.** The bill for power is under $1 a minute. When the circuits and the air can take no more, 200 W less make room for one more server, so a watt is worth about $0.70 a minute. Before that, `circuit20` and `aircon1` sell watts for less.

| Step that saves watts                          | It costs | It saves   | It pays in, in a full room |
| ---------------------------------------------- | -------- | ---------- | -------------------------- |
| `heats2` for `heats1`                          | $108     | 9 to 20 W  | 8 to 17 min                |
| `heats3` for `heats2`                          | $206     | 6 to 16 W  | 18 to 49 min               |
| five `fan80h` for `fan80s`                     | $125     | 5 W        | 36 min                     |
| five `fan80c` for `fan80h`                     | $270     | 7 W        | 55 min                     |
| two `psus3` for `psus2`                        | $680     | 13 to 16 W | 61 to 75 min               |
| `board5` and one `rams2` for `board4`, `rams1` | $1,120   | 9 to 29 W  | 55 to 180 min              |
| `gpus1`, not the PC's `gpu3`                   | $5,000   | 11 to 13 W | not for the watts alone    |

`heats2` does more than that: with `cpus3` and one dead fan, `heats1` lets the processor slow down to 94 %, and `heats2` does not.

- **What brings no money yet**, so buy it for another reason: more memory than two sticks, a faster drive, `nics1` to `nics3`, and the second tier of the cards (one server gets the Compute clients of one PC, and the first tier serves them). Income with each of them was the same within the spread.

## Names that the workers share

- Slot types: `socket-s` (server processor), `heatsink-s`, `psu-bay`, `fan-bay`, `drive-bay`. The memory stays `dimm`, a card stays `pcie`.
- `Business.site`: the state of the room that no machine owns. `site.power` (circuits, breakers, what is on each), `site.climate` (the air's temperature, the air conditioner), `site.racks` (up to two racks, `half` and `full`, each with its gear by unit: `worker/game/site/racks.ts`). Each has its own file, its own optional block in the save and its own part in the snapshot (`SnapSite`). A save without the block loads as a room without a rack.
- The power cord of a supply is the cable `cord:psu-bay0`, `cord:psu-bay1`. A server has no other power cable: the board feeds its parts.
- The seams, all in `src/features/board/sim`: `game/serverFeed.ts` `fedBays()` says which bays have power (from `site.power`: strip A or B, a circuit or the battery supply), its `inletC()` gives the room's air (`site.climate`) to every machine, and `serverAir.ts` `serverAir()` is the one function that turns fans into cooling. `workingCpus(board)` (`boardPower.ts`) is the list of processors that draw power; `socketCpus(board)` (`sockets.ts`) are the ones that run together: the first, and the second when it is the same model.
- Messages: `placeRack {rack, place}` (`ROOM_PLACES.md`), `rackAdd {kind, rack, unit?}`, `rackMove {id, rack, unit?}`, `rackRemove {id}`. `setFeed {machine, supply, outlet}`, `setBatteryCircuit {rack, circuit}`. The snapshot has `site.racks`, `site.power` (with `batteries` and `strips`) and `site.climate`, the summary of a server has `rack {id, unit}`.
- The state of a server's parts, for their lights: `devices[].burnt`, `worn` and `sign`, `storage[].bay`, `driveSets`, `spareBays` (`STORAGE.md` "The snapshot"). In the sandbox `failPart {deviceId, stage}` forces each one.
- The simulator says what is true. The renderer takes it from the snapshot and animates it. No rule lives in the renderer.

## The network of the rack

Code: `src/features/network/sim/cabling.ts` (who hangs where), `switches.ts` (the switches and the way from the router to each), `uplink.ts` (the upgrades), `traffic.ts` and `uplinkMeter.ts` (how full it is). The switch's numbers are in `rackswitch.ts`.

- A PC has a jack of the router while there is one, the nearest PC first. The others take a port of the nearest switch: the one of a rack, or a **small switch** on a shelf ([`ROOM_PLACES.md`](ROOM_PLACES.md) "Each place in use"). One jack is kept for the first switch, so all that does not fit in the router has a place.
- **Switches in a row**: a switch that finds no jack at the router hangs on the nearest switch that is on the network. Then both share the uplink of that one, and a dark switch takes down what hangs on it.
- A server hangs on the switch of its rack with two cables: one for its clients, one for its controller. The switch hangs on the router by its **uplink**. All the traffic of the servers goes through it.
- **No switch in any rack**: each server needs a jack of the router, and one more for its controller. Each router has four jacks. Who comes too late has no cable, and the link says why. The clients' cables come first, then the controllers'. A rack without a switch uses the switch of the other rack.
- **The uplink** is one copper cable of 1 Gbit/s. A **second cable** ($25) joins with the first one and takes one more jack of the router. **10 Gbit/s modules** ($120) move it to the fast cages. No uplink is faster than the router's port. A switch sells with its upgrades.
- A full uplink holds the transfers back, so clients wait. The Servers page, the link's name on the Network overlay and the line of the port say so.
- The switch has one cord, in strip A. Dark, it takes the network of its rack down.

## Sharing the work

**The router shares all clients** (`sharing.ts`, `Room.sharing` is `on`), for nothing, from the moment that a second machine is on the network. A note and a toast say so once. Each client goes to the next machine in turn (`turns.ts`). A machine is passed over when it has no link, lacks a part for the job, or has no free place. A server gets as many turns in a round as the PCs that it counts for (`clientShare`). Nothing depends on one machine.

**The player can split the types by hand** (`hand`), in the Traffic window. Then the router reads the port of a client and nothing else, so a type goes to one machine. The first time the split starts as suggested; later his own one comes back. "Use it" sets the suggestion at any time (`applySplit`). A save from before the sharing with more than one machine opens in this way, with its table and groups as they were.

The advice is in `split.ts`, pure, and in `Snapshot.sharing`: `suggestedSplit` gives each type to a machine that can do it, with about the same work for each machine; `idleWork` finds jobs that wait at one machine (or at the router) while another that can do them has time.

The **load balancer** (`balancer.ts`, `balancerDesk.ts`, `Desk` in `dispatch.ts`) is an app that picks the machine for each client better than in turn. It serves all types while everything is shared, and the types of its groups in a split by hand.

- $300, once, from level 11. It runs on one machine that the player picks, beside the jobs: OS 2 or later, and 32K of memory beside the OS. There it follows 16 jobs. From OS 3, with 80K free, it follows 64. A client beyond that gets a machine in turn. A move or a removal starts the machine again; on and off (`switchBalancer`) does not.
- It only tells the router where a client goes. His files go straight to his machine, so the app is not in the way of the traffic. Is its machine off the network, or the app off, then the router shares in turn, the groups too.
- **Least busy**: the client goes to the machine that ends the job first. The app adds the work that each machine still has to the time of this job there. It learns the time of each kind of job on each machine (`runTimes.ts`); before that it takes the usual time. A machine that starts with new parts is learned again. **In turn**: one after the other, a busy one too.
- It asks each machine every 5 seconds. Two missed answers leave a machine out, and its waiting jobs go to the others. Two good answers take it back.
- The player makes the groups in the Traffic window, under "Split by hand": with the app installed the marks are boxes, and two or more in one type share it.
- What it did in the last minute is in `Snapshot.rackNet.balancer.minute`: the clients of each machine, how much sooner than in turn their jobs end, and the jobs that it saved. The gain is an estimate at the moment of the choice.

What it brings is in [`GAME.md`](../src/features/economy/GAME.md) "The load balancer against the free sharing".

### A machine that takes no clients

The player wants to change a part with no lost job (`drain.ts`, `setDrain`, "Drain" in the OS window). The machine takes no new client, and it ends the jobs that it has begun. Its waiting jobs go back to the router when another machine can do them, because the client then waits less; the others stay and end here. The others take its share. It is empty when `MachineSummary.drain.left` is 0.

- **A start ends it**: the player has changed the part, so the machine takes clients again and nobody forgets it. A power loss does the same when the power comes back.
- **The only machine, or all of them**: the player may do it. New clients wait at the router, and leave when they wait too long. The button's card says so.
- **A split by hand**: another machine of the group takes its clients, else any machine that can do the job. The split of the player stays as it is, and counts again when the machine takes clients.
- **The machine of the load balancer** goes on as its host while it is on. Off, the router shares in turn.
- It is in the save. A copy of a machine takes clients. A sold machine takes its state with it.

**The clients grow with what the fleet can serve** (`economy/sim/ownMachine.ts`, `clientShare.ts`). Every machine beside the first one that takes a type of client brings more of it, for the part of its jobs that the machine can run (`doers.ts`: a PC with no TPM brings no Secure clients). It is counted in PCs:

- a PC: one, whatever is in it (with one or two PCs nothing changed);
- a server: one for each two cores, six at the most: about the work that it can do. `cpus1` 2, `cpus2` 3, `cpus3` 4, two `cpus1` 4, two `cpus3` 6. With an OS before OS 3 it is one, because its other cores sleep.
- **Compute: one, for a server too.** Such a job takes all the cores or the card, so a server does one at a time, as a PC does. When a server counted as four, its clients waited whatever the player bought.

A type comes 80 times as often as with one PC at the most, and more than one client can come in a tick: the power of the room ends the game, not the clients ([`SITE.md`](../src/features/site/SITE.md) "Measured"). The reputation and the market (price, campaigns) work on top of it. So a fleet that is too slow for its clients loses them again: they wait, and the reputation falls. The Servers page says how many PCs a server counts for.

Measured at level 14, before the steady rate and with the prices of that time (two strong PCs, short servers with OS 3 in groups, Compute on PC 2 alone, 40 minutes at 1x, no campaigns, three seeds; dollars a minute). One seed is up to 40 % away from the mean, so small differences say nothing. The columns are the rules that were tried: one more for each type with a second machine, one for each machine, and one for each two cores.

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

- **It pays.** The dollars above are for 60 ticks, a quarter of a minute of play, and in the old money. The price of the servers over what they add, in minutes of play: 1 server ($120,000) 16, 3 (about $408,000) 21, 6 (about $840,000) 27.
- **Better processors pay**, which they did not when every server brought the same: "What a step costs, and when it pays".
- **One for each core is too many.** Tried with three and six deep servers: $9,377 and $13,943, but clients were lost and the reputation fell to 0.5.
- **The uplink:** one cable of 1 Gbit/s holds transfers back in 23 % of the ticks with six servers. The second cable takes that away, but no gain in income shows above the spread of the seeds. The modules were not better than the cable.
- **The later levels need servers that share Compute** (deep ones, with a graphics card and an NPU). With Compute on PC 2 alone its clients wait. The reputation read-out says who waits and where, and what helps. At level 18, dollars in 60 ticks and the mean reputation (three seeds, before and after the rules of 2026-12-27: a long job on time is no wait, its measured time, a Compute share of a tenth, one job of 8 threads at a time):

| Level 18                             | Before      | After       |
| ------------------------------------ | ----------- | ----------- |
| two PCs (`cpu5s`), Compute on PC 2   | 731, 0.42   | 1,131, 0.66 |
| two PCs that share Compute           | 1,821, 0.63 | 2,256, 0.83 |
| the same and 2 deep servers          | 3,032, 0.41 | 5,528, 0.81 |
| the same and 3 short, 3 deep servers | 4,853, 0.40 | 8,403, 0.71 |

## The controller

Each server has a management controller (`network/sim/controller.ts`), a small computer with a network jack of its own. It runs on the standby power of the supplies: it answers while the server is off, and not when both supplies are dark or its cable leads nowhere. The laptop's **Servers** page (`src/features/business/ui/servers/`) shows what it reads (temperatures, fans, supplies, drives and their sets, watts, and the parts that die soon) and has its buttons: on and off, restart, and the light on the front (`rackNet.controllers[].light`).

The same page has the racks as a picture. Gear is bought and moved there, with two clicks or one pull. A server moves only while it is off. The page also shows the power leads of each server and the battery supply (`setFeed`, `setBatteryCircuit`).

In the snapshot all of this is `Snapshot.rackNet` (`rackNetTypes.ts`): `router`, `switches` (with `ports` for the lights of the model), `balancer`, `controllers` (with `brings`, the PCs that it counts for). Messages: `setGroup {client, machines}`, `installBalancer`, `removeBalancer`, `setBalancing {how}`, `switchBalancer {on}`, `buyUplink {id, part}`, `remote {act}`.

## What the shop sells

The prices follow "What a step costs, and when it pays"; a play-through can still change them. Data: `RACK_OFFERS` in `machineOffers.ts`, the gear in `GEAR` (`racks.ts`).

| Offer     | Price  | Level | What comes                                                                                                                                                       |
| --------- | ------ | ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `rack1`   | $5,900 | 14    | the half rack, a patch panel, a switch, one bare short server; on the shelf a processor, its heatsink, two supplies, five fans, two ECC sticks, a drive and OS 3 |
| `server1` | $5,400 | 14    | one more short server for the half rack; on the shelf a processor, its heatsink, one supply and five fans                                                        |
| `rack1b`  | $500   | 14    | one more half rack, empty, with a patch panel and a switch; in place of `rack1` once there is a half rack                                                        |
| `rack2`   | $1,200 | 16    | the full rack with a patch panel and a switch                                                                                                                    |
| `server2` | $7,000 | 16    | a deep server for the full rack, with the same parts as `server1`                                                                                                |

- A rack comes into Parts and waits there for a place ([`ROOM_PLACES.md`](ROOM_PLACES.md)). The shop sells one while a place that takes it is free. The full rack needs no half rack first.
- A server is off and bare when it comes, in the first free place from the foot. The view stays on the machine that the player looks at. Its name is "Server 1" and so on.
- Gear (bought on the laptop's Servers page): patch panel $60, switch $280, battery supply $650, blanking panel $10. It sells for 80 %. A server is not sold: it moves, and only while it is off.
- Parts: the prices are in "The ladder of server parts". What the processors are, two of them in one server and what they earn: `src/features/cpu/SOCKETS.md`.
- Measured with `cpus1` on the first board: one processor takes 116 W idle and 217 W at full load (58 C), two take 151 W and 335 W (59 C). 45 W of that is the board's own (`ownW`), and it never rests. With four fans of five the processors stay under their limit (67 C); with two fans they run at 90 % (77 C).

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
