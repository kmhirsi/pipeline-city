# The room's power and air

The last limit of the game: what the circuits of one room of an apartment can give, and the heat that comes of it. State: `Business.site` (`src/worker/game/site/site.ts`), one for the whole business: `racks`, `power` and `climate`. This folder has the last two. The plan of the rack is in [`docs/SERVER_RACK.md`](../../../docs/SERVER_RACK.md).

One tick (`sim/siteTick.ts`, last in the business tick): what each machine and each small thing takes goes on its circuit or on its battery supply, the battery supplies and the breakers step, a dead circuit cuts its machines, and all the watts warm the air. No random number is drawn.

## The circuits

The flat is in Europe, as its plugs and sockets are: 230 V (`MAINS_V` in `sim/circuits.ts`). The numbers follow the plugs, never the other way (owner, 2026-12-27).

| Id     | Name         | Breaker     | Limit   | All day (80 %) | Outlets            | From                |
| ------ | ------------ | ----------- | ------- | -------------- | ------------------ | ------------------- |
| `room` | Room circuit | 10 A, 230 V | 2,300 W | 1,840 W        | every place        | the start           |
| `rack` | Wall circuit | 10 A, 230 V | 2,300 W | 1,840 W        | the back wall only | bought, `circuit20` |

- Why 10 A: the sockets of the room, their plugs and the C13 leads are all made for 10 A.
- **3,680 W all day is the end.** There is no third circuit: the flat has one main fuse and one contract for all its rooms. The two circuits can take 20 A (4,600 W) together, and small flats have 3.45 to 5.75 kW for everything. The kitchen needs the rest.
- The 80 % is the game's line for a load that stays on all day. No European rule says it for a circuit (an American one does): it is the usual care with a plug that carries its full current for hours.
- **A circuit belongs to a place of the room**: the table of the places (`worker/game/site/places.ts`, `docs/ROOM_PLACES.md`) says which circuits each one has. The desk, the bench, the place under the desk and the west wall have the room circuit only, the bays of the back wall have both. `SitePower.placeOf` gives the `Place` of a machine: its rack, its own place, or `parts`, where nothing has power. `spotOf` gives the row of the table.
- An **outlet** (`Outlet`) is a circuit, or the battery supply of the rack that the machine stands in. Each supply of a machine has a cord in one (`SitePower.feeds`, set with `setFeed`).
- **Two strips** stand at the rear of a rack. Strip A feeds the first supply of each server and the switch. It hangs on the battery supply when the rack has one, else on the nearest circuit (the wall circuit in the full rack). Strip B feeds the second supply, and it hangs on the room circuit. So in the full rack each server has a cord in both circuits from the start. In the half rack, A and B are on one circuit until there is a battery supply.
- A server lives while one of its supplies has power, and the live ones share its watts by their size. When one breaker trips, the other circuit takes all of it at once: it must have room for that, or it trips too.
- A machine is dark when none of its good supplies has power. `Game.fedBays()` (`board/sim/game/serverFeed.ts`) asks `fedSlots(g)` for the bays that have power.

## The breaker

`sim/breaker.ts`. A strip of two metals warms with the square of the current (time constant 190 s) and lets go when it is hot. A coil lets go at once at 5 times the rating, which no load of the game reaches.

| Load  | From cold        |
| ----- | ---------------- |
| 100 % | holds for ever   |
| 113 % | 5 to 6 minutes   |
| 130 % | about 3 minutes  |
| 145 % | about 2 minutes  |
| 200 % | under one minute |

- A real one of a European home (IEC 60898-1, characteristic B) holds 113 % for an hour or more, must let go within an hour at 145 %, and its coil lets go at once somewhere from 3 to 5 times the rating. The game's one is quicker on purpose: its hour is some minutes, so the player sees it. So from 103 to 113 % it lets go where a real one may hold.
- **Warning**: over 80 % the strip passes `WARM_HEAT` after some minutes. The log, a notice, the top bar and a `circuit` warning on each machine say so. A load between 80 % and 100 % never trips: it warns, and it leaves nothing for a peak.
- **A trip** cuts all that is on the circuit at once, as a cut bill does: a hard power-off. The player switches it on again in the window, once the strip is cool enough to hold (under a minute). With the same load it trips again.
- **After it**: a PC stays off until its button is pressed. A server starts by itself, as real ones are set to do. Its power button, pressed in the dark, cancels that.

## Every machine at once

`sim/fleetPower.ts`, the message `powerAll`. Start all presses the power button of each machine that is off, the first one bought first.

- A machine that cannot start stays off, and the others start. The toast names the first one with its reason, and counts the rest.
- A machine also stays off when its circuit could go over the rating of its breaker. The guess for a machine (`sim/expected.ts`) is what it takes now, or a half of its full load if that is more. In play a full room peaks near 0.44 of its full load (11 machines, 2,076 W of 4,752 W). A hot room takes more, as the fans turn faster and the chips leak: 22 machines took 22 % more at 45 °C and 29 % more at 52 °C than at 25 °C. So the half grows by 0.7 % for each °C over 25 °C.
- A machine in Parts is not in the room: nobody presses its button.
- A server that waits for the power to come back keeps waiting: it starts by itself.
- Stop all presses the button of each machine that runs. No server waits after that.

## The battery supply

`sim/battery.ts`, its numbers in `board/sim/rackbattery.ts`: 1,350 W, 432 Wh of sealed lead cells. A rack has one at the most.

- On the wall it passes the power on and loses 3 %. When its circuit goes dark (a trip, a breaker that is off, the cut of the power company), its cells carry what hangs on it with no gap. A high load empties them faster than its share.
- When they are empty, what has no other power goes off. A load over 1,350 W makes it let go at once. It gives power again when its circuit is back.
- It fills its cells with 150 W from the wall, about 3.5 hours from empty. Those watts are on its circuit too. The cells give their losses as heat into the room.
- The cells wear: 20 % in 250 full discharges, or in 4 years at 25 °C, twice as fast for each 10 degrees more. Under 80 % the window says that they are worn out. One game is too short to see much of it.

| Load    | New, full cells carry it |
| ------- | ------------------------ |
| 400 W   | 27 minutes               |
| 850 W   | 11 minutes               |
| 1,350 W | 6 minutes                |

## The air

`sim/climate.ts`. All that the wall gives becomes heat in the room (5.4 x 3.7 x 2.5 m). It leaves in three ways:

- through walls and glass: 70 W for each degree over the street (20 °C);
- the building's own vent: up to 1,100 W, only as much as holds 25 °C. In the cold its radiator does the same the other way;
- the air conditioner.

So the room is **exactly 25 °C up to 1,450 W** of heat (`HELD_W`). This is honest, not a trick: a building keeps its rooms at a temperature with a thermostat, and 1,450 W is what one small vent and one outside wall can take. One or two PCs of today make far less, so a game without a rack plays bit for bit as before (`identity.test.ts`: money, jobs and saves did not change). Over it the room warms: some degrees for one server too many, over 40 °C with both circuits full and no cooling. Air and furniture hold 400 kJ a degree, so it takes minutes.

The room's temperature is the air that every machine takes in (`Game.inletC()`, `thermal.ambientC`), and the foot of the scale in the airflow view: a room that is 5 degrees warmer makes every part about 5 degrees hotter. From 29 °C each machine has a `room` warning.

**The air conditioner** is a split unit, one of two (`sim/airUnits.ts` has all their numbers and prices). Its compressor stands outside, so those watts do not heat the room, but a circuit gives them. A circuit that goes dark takes the cooling with it.

| Id        | Unit     | Heat it moves, at the most | Heat for each watt, room at 25 °C             | Fans |
| --------- | -------- | -------------------------- | --------------------------------------------- | ---- |
| `aircon1` | Split    | 3,500 W                    | 3.7, at each load                             | 20 W |
| `aircon2` | Inverter | 4,000 W                    | 8.5 up to 40 % of its limit, then down to 4.0 | 15 W |

- Real units: a plain split of 3.5 kW takes 0.98 kW (3.6 W for a watt); the best inverters of that size have a yearly mean of 8.5 and 4.1 at their rated load, and reach 4.0 kW. A compressor that turns slowly has far less pressure to make.
- A room that is one degree warmer gives 3 % more heat for each watt, up to 35 °C (`gainAt`).
- **There is no unit with a hose and no pedestal fan** (owner, 2026-12-27). The room's glass does not open, so a hose has no way out. A fan takes no heat out of a closed room.

**The target is the decision** (18 to 30 °C). Under 25 °C the building's vent does not help, so the unit must move nearly all the heat, and each degree costs more. With 3,200 W of heat:

| Target              | 21 °C | 22 °C | 25 °C | 28 °C |
| ------------------- | ----- | ----- | ----- | ----- |
| It must move        | 3,130 | 3,060 | 1,750 | 1,540 |
| `aircon1` takes (W) | 981   | 929   | 493   | 402   |
| `aircon2` takes (W) | 646   | 599   | 228   | 181   |

So a warmer room gives watts to the servers for nothing, but each part runs hotter by as much, and from 29 °C the machines warn. A better unit gives them for money.

## The small things

`sim/gear.ts`: lamps 20 W, the monitor 27 W while a PC is on, the laptop 20 W, the modem 9 W, the router 5 W and 3 W a tier. All on the room circuit. The switch of a rack takes what `rackswitch.ts` says and hangs on strip A. A small switch on a shelf takes 2 to 5 W. None of them is on the power bill, so an old game pays what it paid. The air conditioner is on the bill.

## Measured (2026-12-27)

Watts at the wall. "In play": the mean and the peak at level 17, where each server gets one type of client. The server processors are the 4-core and the 8-core ones, two in a server.

| Machine                              | At rest | Full load | In play, mean (peak) |
| ------------------------------------ | ------- | --------- | -------------------- |
| First PC                             | 21      | 21        |                      |
| Strong PC with two graphics cards    | 194     | 352       | 68 to 162 (362)      |
| The strongest PC of the sandbox      |         | 427       |                      |
| Server, one 4-core processor         | 116     | 217       |                      |
| Short server, 4 cores / 8 cores      | 151/199 | 335/505   | 198 (251), 8 cores   |
| Deep server with a card, 4 / 8 cores | 171/211 | 523/685   | 213 (412), 8 cores   |

**A server never rests.** Its board has its own computer, a chipset and a backplane for 16 drives (45 W, `ownW` in `caseBoardSpecs.ts`), its fans turn all the time and its two supplies are always on. Real ones of 2 units take 100 to 150 W with nothing to do. A PC has none of this and did not change. So the cap comes from the number of servers more than from their work.

In play, two strong PCs and servers with 8 cores, the air conditioner at 25 °C:

| Beside the 2 PCs        | Room / wall circuit, mean (peak) | What it means                                |
| ----------------------- | -------------------------------- | -------------------------------------------- |
| 1 short server          | 559 (881) / 0 W                  | a third of the room circuit                  |
| 2 short servers         | 742 (1,081) / 0 W                | fine                                         |
| 3 short servers         | 928 (1,272) / 0 W                | half: the half rack never fills its circuit  |
| 3 short, 3 deep servers | 1,161 (1,283) / 355 (495) W      | one circuit can take all of it               |
| 3 short, 6 deep servers | 1,478 (1,580) / 840 (991) W      | fits, but a trip puts 2,318 W on one circuit |

Everything at full load at the same time, for two hours, with no air conditioner in the half rack stage:

| Beside the 2 PCs (352 W each)    | Room / wall circuit | What happens                                        |
| -------------------------------- | ------------------- | --------------------------------------------------- |
| 1 short server, 4 / 8 cores      | 1,143 / 1,313 W     | fits                                                |
| 2 short servers, 4 / 8 cores     | 1,478 / 1,818 W     | fits, the room gets to 29 °C with 8 cores           |
| 3 short servers, 4 / 8 cores     | 1,813 / 2,324 W     | with 8 cores the wire is warm and the room is 34 °C |
| 1 short, 3 deep servers, 4 cores | 1,927 and 1,145 W   | the wire of the room circuit is warm                |
| 1 short, 4 deep servers, 4 cores | 2,188 and 1,547 W   | the same; it holds                                  |
| 1 short, 6 deep servers, 4 cores | 2,710 and 2,352 W   | trips after 4 to 5 minutes                          |
| 2 short, 2 deep servers, 8 cores | 2,503 and 1,175 W   | trips after 7 minutes                               |

The full rack has space for 17 servers: **the flat's power ends the game, not the rack**.

So the player chooses, and each choice costs (worked out from the means in play, not played):

- **To live through a trip**, one circuit must be able to carry all. That ends at about 4 deep servers beside 2 PCs and 3 short servers.
- **With a cord in each circuit** and no room for a trip, at about 9 deep servers: the room circuit is full first.
- **With all cords at the wall circuit**, at 6 or 7, because the air conditioner is there too: then one trip takes all of them.

**The power against the income** (level 18, two strong PCs and 3 short servers, servers with one `cpus3` and OS 4, a graphics and a neural card in the deep ones, everything shared by the load balancer, air conditioner; two seeds):

| Deep servers beside them | Income, $ in 60 ticks | Room / wall circuit, mean (peak) |
| ------------------------ | --------------------- | -------------------------------- |
| 3                        | 14,050                | 1,231 (1,525) / 373 (733) W      |
| 6                        | 19,707                | 1,551 (1,953) / 860 (1,158) W    |
| 9                        | 24,981                | 1,846 (2,312) / 1,335 (1,901) W  |
| 12                       | 22,257                | 2,089 (2,579) / 1,738 (2,293) W  |

At nine the room circuit reaches its line for all day, and more servers earn less. So the power is the limit, and the clients are not: there is work for about twenty large servers (`MOST` in `ownMachine.ts`).

**Each server up to the line earns** (2026-12-28, the simulated web player, seed 1, dollars a minute at 1x). Before, one client a tick was the most that came, so his income stood still from 14 machines on, whatever he bought:

| Machines        | 14      | 18      |
| --------------- | ------- | ------- |
| One client only | 161,800 | 158,800 |
| All that come   | 203,400 | 328,400 |

**The half rack stage is loose, and it stays so.** Two strong PCs and one server take 1,313 W of the 1,840 W at their full load. The idea was that the room circuit also feeds 400 W of the rest of the flat (the fridge, the freezer, the hall). It is not built: a fridge, a freezer and a light take about 100 W together as a mean, so 400 W is not honest, and with 400 W three short servers still take only 1,330 W of the 1,840 W. In this stage the player fights for money and clients, and the power comes with the full rack.

## The last goal

The room does **25 %** of what a flat full of the best machines could do (`GOAL_PART` in `sim/full.ts`). It holds that for 10 minutes of the laptop's clock, with a profit. The goal was a load of 3,000 W before 2026-12-28.

**What counts** (`sim/output.ts`): each delivered job, with its time in the pay table (`JOB_TICKS`). That is its pay at a normal price. An ad, the price level, a bonus, the reputation and the player's level change nothing. A job that crashes counts 0, and so does a contract that holds data.

**The 100 %** is a fixed number, for each class of job:

- The wires give 3,680 W all day. The best air conditioner takes its part of that (`FLAT_KW`, about 3.36 kW stay).
- The best server for each class gets so much paid work done for each kW (`BEST_WORK`). `sim/output.long.test.ts` plays three of the classes and holds the table to the engine within 20 %.
- A whole flat keeps 0.66 of that pace (`TOGETHER`): the first PC and the desk take power too, and the servers share the lines and the clients. Eleven of the best servers with clients without end reach 67 % (the level's mix), 63 % (web) and 59 % (Compute) of the pace without this factor.

**Every way to play is level**, because each job is measured against the best machine for its own class. Without that, a watt of Compute brings about 2.3 times the pay of a watt of web jobs.

**Why 25 %.** Three simulated players, three seeds each. The minute at 1x, and the machines:

| The goal | Web                    | Compute                | Mixed                  |
| -------- | ---------------------- | ---------------------- | ---------------------- |
| 20 %     | 161/9, 124/7, 134/8    | 163/10, 179/10, 184/9  | 178/8, 199/9, 184/8    |
| **25 %** | 162/9, 132/8, 145/10   | 167/11, 183/11, 188/10 | 186/9, 201/10, 193/10  |
| 50 %     | 175/14, 147/15, 157/16 | never                  | 217/16, 222/16, 211/14 |
| 3,000 W  | 182, 150, 164          | 177, 194, 201          | 210, 219, 210          |

At 25 % the goal comes soon after the income jumps, and before the last minutes of copies. A player who goes on gets to 44 to 89 % with a load of 3,000 W.

- The part is a mean that follows the jobs over about 10 minutes (`TAU`). While it runs, a dip to 0.9 of the goal does not start the time again (`KEEP`). The time also needs a profit in each of the last 5 minutes of the accounts (`STEADY_MINUTES`). A sandbox has no such goal.
- **The player sees no number before the end** (the owner's wish). The goal line in the top bar says "Save for the half rack" from level 14, "Save for the full rack" at the top level, then "Get the most out of this room" (`rackGoal` in `leveluiGoal.ts`). While the time runs it says "Your room is doing great. Keep it up." If only the profit is missing, it says "Earn a steady profit".
- The Room power window says what to do (`ui/GoalCard.tsx`, words in `ui/goalWords.ts`), from half of the goal on, or as soon as there is a rack. After the end it shows the part in percent, with a bar to 100 %, for who wants more.
- When it is reached, the log says so once and the **ending** runs (`ui/finale/`): the panels go, and the camera pulls back from the desk to the corner by the door while the game runs (`world/finaleview.ts`, 9 s; a key or a press goes on). Then a card holds the clock and tells the player's story: time, first PC, clients, money, the busiest machine, the type of client that sent the most jobs. It says no percentage: the goal is 25 %, and "26 %" beside "You did it" sounds small. The number is in Room power. "Keep playing" goes back to the player's own view. It waits while a window that holds the clock is open.
- The story is counted by the page (`ui/finale/story.ts`) from `MachineSummary.made`, and goes with each save as `story`. `story.ended` keeps the ending from coming twice. A game older than its story leaves out what it cannot know, and an ending that it had is over. "Your story" in the Room power window opens the card again.
- More than one way to play gets there (played by a bot from level 12, minutes at 1x, seed 1 / seed 2; the dollars are from before the real prices, and "Room full" is the old goal of 3,000 W):

| Way to play                                            | Half rack | Level 18  | First sign of wear | Room full | $ a minute then | Machines |
| ------------------------------------------------------ | --------- | --------- | ------------------ | --------- | --------------- | -------- |
| Web first, large processors, no cards                  | 49 / 37   | 69 / 49   | 99 / 80            | 117 / 90  | 156k / 163k     | 20 / 20  |
| Compute first, OS 4 on each server, cards in deep ones | 49 / 47   | 105 / 104 | 99 / 90            | 120 / 123 | 275k / 265k     | 15 / 15  |
| All types, large processors and cards                  | 49 / 42   | 81 / 66   | 99 / 85            | 131 / 114 | 175k / 154k     | 18 / 17  |

Each way has its own trouble. **Web** is the first at each step, and needs the most servers. **Compute** is flat from minute 60 to 85: the two PCs run one long job at a time and their clients wait, until servers with OS 4 are in the Compute group. After that it brings the most, with the fewest servers. **All types** is between them. A second large processor in a server pays in about 40 minutes: it needs no place in the rack.

## The shop

`sim/siteOffers.ts`, kind `room`. One of each; an offer goes away once it is there. The wall has one place for a unit: a new one goes in place of the old one, which the shop takes back at 80 % of its price, and it keeps its target and its circuit. **Prices and levels are placeholders.**

| Id          | Name                  | Price  | Level |
| ----------- | --------------------- | ------ | ----- |
| `circuit20` | Wall circuit          | $450   | 16    |
| `aircon1`   | Split air conditioner | $1,500 | 16    |
| `aircon2`   | Inverter air unit     | $3,500 | 17    |
| `switch8`   | Small switch          | $45    | 13    |

Why at level 13: [`PROGRESSION.md`](../economy/PROGRESSION.md) "The small switch". The small switch is there once for each shelf, and for sale only while it is of use: the router is full, a shelf has none and none waits (`economy/sim/roomOffers.ts`). It hangs itself on the shelf with the most PCs.

Why $3,500: that is what such a unit costs with its installation. In a full room it frees 200 to 300 W, which is one server, for about $14 a watt.

## The panel

`ui/RoomPower.tsx`, "Room power" (signal `roomPowerOpen`). It opens from the Power tab of the Machine drawer, from a notice, from the Power read-out in the top bar while something is wrong, and later from the breaker panel in the room. Words and shares are in `ui/roomPowerModel.ts` and `ui/batteryModel.ts`. Commands: `setBreaker`, `setFeed`, `setBatteryCircuit`, `setAirCon` (`sim/siteCommands.ts`).

- A circuit: its breaker with the switch, a bar with a part for each thing, the line of the all-day load, the limit at its end, and the things by watts. A cord that reaches another outlet has a button that moves it.
- A battery supply: how full its cells are, how long they carry this load, and what hangs on it.
- The air (`ui/AirCard.tsx`, its words in `ui/airModel.ts`): the temperature, where it goes and how fast; the heat that comes in and where it leaves (`HeatBalance`); the unit with its switch, what it moves for what it takes, and its circuit; the target with a bar for each degree, as long as its watts (`TargetPicker`), and one line on what a degree more or less brings; which machines a hot room slows.
- `ui/roomAlerts.ts` says what the player must know while the window is shut. A peak of some seconds is no alert.

## The air conditioner in 3D

`render/three/aircon/`, a chunk that loads with the first unit. `world/aircon.ts` (board) hangs it, follows `site.climate` and steps it. All measures are in mm in `plan.ts`. The two units have one inside and two bodies (`FORMS`): white with one flap, and dark glass with two flaps and a wide display.

- **Outside**: `cover.ts` (the body, its display and status light), `louvre.ts` (the flaps open with the load; vanes turn the air to the rack), `pipes.ts` (the trunk to the corner of the room, its own socket with the game's plug). `display.ts`: the target and the share of its limit; at its limit the room's temperature in amber; off, one dim light; no power, nothing. `look.ts` reads the state.
- **Inside**, when the unit is long on the screen, or in the airflow overlay: the cover and the trunk's lid fade to a breath. `inside.ts`: the filter, the cold coil (cut, so that the fan behind it shows), the trays, the motor, the controller. `drum.ts`: the drum fan. It turns by the load, but far slower than a real one (1,200 turns a minute), which a screen cannot show.
- **The part outside** (`outside.ts`): no window looks at that wall, so the room never shows it. With the inside open it shows through the wall (`xray.ts`): the fan, the warm coil, the compressor with its small tank, the expansion valve.
- **The refrigerant** (`loop.ts`, its way in `loopWay`) is the PC's coolant loop (`air/water.ts`), in the colours of the thermal scale. `cycle.ts` gives its temperatures and pressures by the load: R32, as in real units, its pressure right within 1 %. `labels.ts` has the words at the four places.
- **The room's air** (`streams.ts`, `roomair.ts`, `roomways.ts`), in the airflow overlay only: cold air falls to the fronts of the full rack, its warm air rises behind it and comes back under the ceiling. The ways are drawn, not solved.
- It takes the light that racks take (`backwall/lamplit.ts`). The plain unit in the light bake (`backwall/cooler.ts`) stays hidden: the bake knows its things by their shape.
- A click flies to it (`flyToAir`); the next one opens the Room power window, which would hide it at once. `__board.aircon(climate)` shows any state.

## The snapshot

`Snapshot.site` (`SnapSite`, `src/worker/game/typesSite.ts`): `racks`, `power` (`cut`, `circuits`, `batteries`, `strips`: for each rack the amperes of A and B, and whether one is dark, and `full`: the mean, the goal and the tick that reached it, only with a rack) and `climate`. The shapes of the last two are in `sim/snapTypes.ts`, `sim/siteSnap.ts` makes them. It is one for the business, so each machine's snapshot has the same. The page has it as `siteView` (`src/app/siteView.ts`).

## The save

The optional block `site`, no version bump. `worker/game/site/siteSave.ts` joins `racks` with this folder's two (`sim/roomSave.ts`). `power`: `wall` (the circuit is there), `off` (the breakers that are off), `waiting` (servers that start again with the power), `feeds` (an outlet for each supply that the player moved), `batteries` (by the id of the gear: `charge`, `health`, `circuit`), `full` (the tick that reached the last goal), `part` (what the room does of the best flat, with a rack or from half of the goal on) and `held` (for how many ticks that has been enough). A save from the goal of 3,000 W has `mean` in place of the last two: the load ignores it, and `full` stays. `climate`: `airC`, `wh` (what the air conditioner took), `airCon`. `small` (`site/smallSwitch.ts`): `at`, the shelves that have a small switch, and `spare`, how many wait for a shelf. Each only when it differs from a new room. A wire is cold after a load.
