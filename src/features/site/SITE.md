# The room's power and air

The last limit of the game: what the circuits of one room of an apartment can give, and the heat that comes of it. State: `Business.site` (`sim/site.ts`), one for the whole business. The plan of the rack is in [`docs/SERVER_RACK.md`](../../../docs/SERVER_RACK.md).

One tick (`sim/siteTick.ts`, last in the business tick): what each machine and each small thing takes goes on its circuit, the breakers step, a dead circuit cuts its machines, and all the watts warm the air. No random number is drawn.

## The circuits

| Id     | Name         | Breaker     | Limit   | All day (80 %) | Outlets                 | From                |
| ------ | ------------ | ----------- | ------- | -------------- | ----------------------- | ------------------- |
| `room` | Room circuit | 15 A, 120 V | 1,800 W | 1,440 W        | the desk, the back wall | the start           |
| `rack` | Wall circuit | 20 A, 120 V | 2,400 W | 1,920 W        | the back wall only      | bought, `circuit20` |

- 3,360 W all day is the end. There is no third circuit.
- **A circuit belongs to a place** (`Place`: `desk` or `wall`). The PCs and the half rack are at the desk, so they can use the room circuit only. The full rack is at the back wall. `Site.atWall` holds the ids of the machines that stand there: **the full rack writes it**, `Site.placeOf` reads it.
- Each supply of a machine has a cord (`SitePower.feeds`, set with `setFeed`). At the back wall a cord starts on the wall circuit. Two supplies can hang on two circuits: the machine lives while one of them has power, and the live ones share its watts.
- A machine is dark when none of its good supplies has power. `fedSlots(g)` gives the supply slots that have power: a server's supply model reads it.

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

## The air

`sim/climate.ts`. All that the wall gives becomes heat in the room (5.4 x 3.7 x 2.5 m). It leaves in three ways:

- through walls and glass: 70 W for each degree over the street (20 °C);
- the building's own vent: up to 1,100 W, only as much as holds 25 °C. In the cold its radiator does the same the other way;
- the air conditioner.

So the room is **exactly 25 °C up to 1,450 W** of heat (`HELD_W`). This is honest, not a trick: a building keeps its rooms at a temperature with a thermostat, and 1,450 W is what one small vent and one outside wall can take. One or two PCs of today make far less, so a game without a rack plays bit for bit as before (`identity.test.ts`: money, jobs and saves did not change). Over it the room warms: some degrees for one server too many, over 40 °C with both circuits full and no cooling. Air and furniture hold 400 kJ a degree, so it takes minutes.

The room's temperature is the air that every machine takes in (`thermal.ambientC`): a room that is 5 degrees warmer makes every part about 5 degrees hotter. From 29 °C each machine has a `room` warning.

**The air conditioner** (`aircon1`): a split unit of 12,000 BTU/h. It moves up to 3,500 W and takes 1 W for each 3.7 W, and 20 W for its fans. Its compressor stands outside, so those watts do not heat the room, but a circuit gives them. The player sets a target of 18 to 30 °C. Under 25 °C the building does not help, so the unit must move all the heat: colder air costs much more.

## The small things

`sim/gear.ts`: lamps 20 W, the monitor 27 W while a PC is on, the laptop 20 W, the modem 9 W, the router 5 W and 3 W a tier. All on the room circuit. They are not on the power bill, so an old game pays what it paid. The air conditioner is on the bill.

## Measured (2026-12-27)

Watts at the wall with every part at full load: the first PC 21 W, a good PC of level 11 123 W, a level 14 PC with everything 290 W, the strongest PC of level 16 to 18 427 W (500 W at a clock of 1.2x). In play the mean is far lower: two strong PCs took 359 W together with a peak of 669 W, over 25 minutes of game time.

With 470 W for each PC and 330 W for each server (an estimate until the server's parts are final), all at full load:

| On the desk side                 | Room circuit | What happens                                           |
| -------------------------------- | ------------ | ------------------------------------------------------ |
| 2 PCs                            | 1,033 W      | fine                                                   |
| 2 PCs, 1 server in the half rack | 1,363 W      | fits, 77 W left                                        |
| 2 PCs, 2 servers                 | 1,693 W      | holds; the wire is warm all the time, the room 28.5 °C |
| 2 PCs, 3 servers                 | 2,023 W      | trips after about 6 minutes                            |

| Both circuits, the air at 25 °C | Room / wall     | What happens                     |
| ------------------------------- | --------------- | -------------------------------- |
| 2 PCs, 4 servers                | 1,033 / 1,584 W | fits                             |
| 2 PCs, 5 servers                | 1,386 / 1,650 W | fits, the end of a careful room  |
| 2 PCs, 6 servers                | 1,805 / 1,650 W | the room circuit is at its limit |
| 2 PCs, 5 servers, no cooling    | 1,033 / 1,650 W | the room goes to 42.6 °C         |

So the half rack has a real choice in it: the second server fits only if the player takes load away elsewhere (a lower clock, a smaller card) or lives with a warm wire.

## The shop

`sim/siteOffers.ts`, kind `room`. One of each; an offer goes away once it is there. **Prices and levels are placeholders.**

| Id          | Name            | Price   | Level |
| ----------- | --------------- | ------- | ----- |
| `circuit20` | Wall circuit    | $20,000 | 16    |
| `aircon1`   | Air conditioner | $25,000 | 16    |

## The panel

`ui/RoomPower.tsx`, "Room power" (signal `roomPowerOpen`). It opens from the Power tab of the Machine drawer, from a notice, from the Power read-out in the top bar while something is wrong, and later from the breaker panel in the room. Words and shares are in `ui/roomPowerModel.ts`. Commands: `setBreaker`, `setFeed`, `setAirCon` (`sim/siteCommands.ts`).

- A circuit: its breaker with the switch, a bar with a part for each thing, the line of the all-day load, the limit at its end, and the things by watts. A cord that reaches both circuits has a button that moves it.
- `ui/roomAlerts.ts` says what the player must know while the window is shut. A peak of some seconds is no alert.

## The snapshot

`SnapSite` (`sim/siteSnap.ts`) goes beside the machines in the `snapshot` message, not in `Snapshot`: it is one for the business. The page has it as `siteView` (`src/app/siteView.ts`).

## The save

The optional block `site` (`sim/siteSave.ts`), no version bump. `power`: `wall` (the circuit is there), `off` (the breakers that are off), `waiting` (servers that start again with the power), `feeds`. `climate`: `airC`, `wh` (what the air conditioner took), `airCon`. Each only when it differs from a new room. A wire is cold after a load.
