# The room's power and air

The last limit of the game: what the circuits of one room of an apartment can give, and the heat that comes of it. State: `Business.site` (`src/worker/game/site/site.ts`), one for the whole business: `racks`, `power` and `climate`. This folder has the last two. The plan of the rack is in [`docs/SERVER_RACK.md`](../../../docs/SERVER_RACK.md).

One tick (`sim/siteTick.ts`, last in the business tick): what each machine and each small thing takes goes on its circuit or on its battery supply, the battery supplies and the breakers step, a dead circuit cuts its machines, and all the watts warm the air. No random number is drawn.

## The circuits

| Id     | Name         | Breaker     | Limit   | All day (80 %) | Outlets              | From                |
| ------ | ------------ | ----------- | ------- | -------------- | -------------------- | ------------------- |
| `room` | Room circuit | 15 A, 120 V | 1,800 W | 1,440 W        | the desk, both racks | the start           |
| `rack` | Wall circuit | 20 A, 120 V | 2,400 W | 1,920 W        | the full rack only   | bought, `circuit20` |

- 3,360 W all day is the end. There is no third circuit.
- **A circuit belongs to a place** (`Place`: `desk`, `half` or `full`). The PCs and the half rack are at the desk, so they can use the room circuit only. The full rack is at the back wall. `SitePower.placeOf` reads it from `site.racks`: it is not stored.
- An **outlet** (`Outlet`) is a circuit, or the battery supply of the rack that the machine stands in. Each supply of a machine has a cord in one (`SitePower.feeds`, set with `setFeed`).
- **Two strips** stand at the rear of a rack. Strip A feeds the first supply of each server and the switch. It hangs on the battery supply when the rack has one, else on the nearest circuit (the wall circuit in the full rack). Strip B feeds the second supply, and it hangs on the room circuit. So in the full rack each server has a cord in both circuits from the start. In the half rack, A and B are on one circuit until there is a battery supply.
- A server lives while one of its supplies has power, and the live ones share its watts by their size. When one breaker trips, the other circuit takes all of it at once: it must have room for that, or it trips too.
- A machine is dark when none of its good supplies has power. `Game.fedBays()` (`board/sim/game/serverFeed.ts`) asks `fedSlots(g)` for the bays that have power.

## The breaker

`sim/breaker.ts`. A strip of two metals warms with the square of the current (time constant 190 s) and lets go when it is hot. A coil lets go at once at 8 times the rating, which no load of the game reaches.

| Load  | From cold        |
| ----- | ---------------- |
| 100 % | holds for ever   |
| 110 % | about 6 minutes  |
| 130 % | about 3 minutes  |
| 200 % | under one minute |

- A real one of this size must let go within an hour at 135 %, and lets go in some tens of seconds at 200 % (UL 489). The game's one is at the quick end of that, so the player sees it.
- **Warning**: over 80 % the strip passes `WARM_HEAT` after some minutes. The log, a notice, the top bar and a `circuit` warning on each machine say so. A load between 80 % and 100 % never trips: it warns, and it leaves nothing for a peak.
- **A trip** cuts all that is on the circuit at once, as a cut bill does: a hard power-off. The player switches it on again in the window, once the strip is cool enough to hold (under a minute). With the same load it trips again.
- **After it**: a PC stays off until its button is pressed. A server starts by itself, as real ones are set to do. Its power button, pressed in the dark, cancels that.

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

**The air conditioner** (`aircon1`): a split unit of 12,000 BTU/h. It moves up to 3,500 W and takes 1 W for each 3.7 W, and 20 W for its fans. Its compressor stands outside, so those watts do not heat the room, but a circuit gives them. The player sets a target of 18 to 30 °C. Under 25 °C the building does not help, so the unit must move all the heat: colder air costs much more.

## The small things

`sim/gear.ts`: lamps 20 W, the monitor 27 W while a PC is on, the laptop 20 W, the modem 9 W, the router 5 W and 3 W a tier. All on the room circuit. The switch of a rack takes what `rackswitch.ts` says and hangs on strip A. None of them is on the power bill, so an old game pays what it paid. The air conditioner is on the bill.

## Measured (2026-12-27)

Watts at the wall. "In play": the mean and the peak at level 17, where each server gets one type of client.

| Machine                                         | At rest | Full load | In play, mean (peak) |
| ----------------------------------------------- | ------- | --------- | -------------------- |
| First PC / the strongest PC                     | 21      | 21 / 427  | 90 to 176            |
| Server, one processor                           | 116     | 217       |                      |
| Short server, two processors                    | 151     | 335       | 160 (277)            |
| Deep server, two processors and a graphics card | 171     | 523       | 185 (517)            |

**A server never rests.** Its board has its own computer, a chipset and a backplane for 16 drives (45 W, `ownW` in `caseBoardSpecs.ts`), its fans turn all the time and its two supplies are always on. Real ones of 2 units take 100 to 150 W with nothing to do. A PC has none of this and did not change. So the cap comes from the number of servers more than from their work.

Both circuits, with the air conditioner at 25 °C, in play:

| In the room                      | Room / wall circuit | What it means                                      |
| -------------------------------- | ------------------- | -------------------------------------------------- |
| 1 PC, 3 short servers            | 655 / 0 W           | the half rack alone never fills the room circuit   |
| 1 PC, 3 short and 3 deep servers | 888 / 312 W         | fits, and one circuit can take all of it           |
| 1 PC, 3 short and 6 deep servers | 1,133 / 650 W       | with two strong PCs the room circuit is at 1,370 W |

All at full load (worked out from the first table, with 93 W of small things):

| On the room circuit | Watts | What happens                               |
| ------------------- | ----- | ------------------------------------------ |
| 2 PCs               | 947   | fine                                       |
| 2 PCs, 1 server     | 1,282 | fits                                       |
| 2 PCs, 2 servers    | 1,617 | holds; the wire is warm, the room gets hot |
| 2 PCs, 3 servers    | 1,952 | trips after some minutes                   |

At the wall circuit two deep servers at full load fit with their cooling (1,303 W), a third one goes 50 W over the line. The full rack has space for 17: **the wall socket ends the game, not the rack**.

So the player chooses, and each choice costs:

- **To live through a trip**, one circuit must be able to carry all. In play that ends at about 3 deep servers beside 2 PCs and 3 short servers.
- **With a cord in each circuit** and no room for a trip, at about 6 deep servers: the room circuit is full first.
- **With all cords at the wall circuit**, at about 9: then one trip takes all of them.

(The three are worked out from the means above, not played.)

## The shop

`sim/siteOffers.ts`, kind `room`. One of each; an offer goes away once it is there. **Prices and levels are placeholders.**

| Id          | Name            | Price   | Level |
| ----------- | --------------- | ------- | ----- |
| `circuit20` | Wall circuit    | $20,000 | 16    |
| `aircon1`   | Air conditioner | $25,000 | 16    |

## The panel

`ui/RoomPower.tsx`, "Room power" (signal `roomPowerOpen`). It opens from the Power tab of the Machine drawer, from a notice, from the Power read-out in the top bar while something is wrong, and later from the breaker panel in the room. Words and shares are in `ui/roomPowerModel.ts` and `ui/batteryModel.ts`. Commands: `setBreaker`, `setFeed`, `setBatteryCircuit`, `setAirCon` (`sim/siteCommands.ts`).

- A circuit: its breaker with the switch, a bar with a part for each thing, the line of the all-day load, the limit at its end, and the things by watts. A cord that reaches another outlet has a button that moves it.
- A battery supply: how full its cells are, how long they carry this load, and what hangs on it.
- `ui/roomAlerts.ts` says what the player must know while the window is shut. A peak of some seconds is no alert.

## The snapshot

`Snapshot.site` (`SnapSite`, `src/worker/game/typesSite.ts`): `racks`, `power` (`cut`, `circuits`, `batteries`, and `strips`: for each rack the amperes of A and B, and whether one is dark) and `climate`. The shapes of the last two are in `sim/snapTypes.ts`, `sim/siteSnap.ts` makes them. It is one for the business, so each machine's snapshot has the same. The page has it as `siteView` (`src/app/siteView.ts`).

## The save

The optional block `site`, no version bump. `worker/game/site/siteSave.ts` joins `racks` with this folder's two (`sim/roomSave.ts`). `power`: `wall` (the circuit is there), `off` (the breakers that are off), `waiting` (servers that start again with the power), `feeds` (an outlet for each supply that the player moved), `batteries` (by the id of the gear: `charge`, `health`, `circuit`). `climate`: `airC`, `wh` (what the air conditioner took), `airCon`. Each only when it differs from a new room. A wire is cold after a load.
