# Business: the market, marketing and the accounts

The laptop on the desk has four screens: **Marketing**, **Market**, **Accounts** and **Servers**. They state facts and estimates, and what a choice should change before the player makes it. An estimate says "about", with a range. The advice comes from the adviser (`economy/ui/progress/next/`), by the same forecast. The clock keeps running while the laptop is open. Every rate is **a minute** (60 base ticks), and every time is in minutes.

| Opens at | What                                                                                |
| -------- | ----------------------------------------------------------------------------------- |
| Level 4  | Accounts, and the internet plan's fee                                               |
| Level 5  | Marketing (prices and campaigns) and Market (the town's requests, your share, news) |
| Level 6  | The rivals on the Market screen, and their moves                                    |
| Level 14 | Servers: the racks, their gear and each server's controller                         |

The sandbox has every screen from the start. Its money stands still.

## Files

- `sim/config.ts`: every number. `sim/types.ts`: the state and the small types. `sim/snapTypes.ts`: what the laptop shows.
- `sim/trade.ts`: the `Trade` object. It holds the state and never reads the game. The shared `Business` of the machines (`worker/game/business.ts`) owns it. `sim/businessGame.ts`: the `Game` methods that feed it.
- `sim/market.ts` (share, weights, reputation), `news.ts` (demand and rivals), `campaigns.ts`, `ledger.ts` (the accounts), `ability.ts` (what the PC can run), `businessSnap.ts` and `marketSnap.ts` (the snapshot), `businessSave.ts`.
- The forecast: `forecast.ts` (the plans), `ahead.ts` (the market in an hour), `outlook.ts` (the jobs and the pay of a shop with other clients), `works.ts` (the machines), `verdict.ts` (what a plan means in one word; the laptop and the adviser both ask it). `result.ts`: what a campaign really did.
- `ui/`: `laptopState.ts` (`openLaptop(app?)`, `closeLaptop`, `toggleLaptop`), `Laptop.tsx` (the frame), one file for each screen, `facts.ts` and `outcome.ts` (every sentence with a state in it), `tiles.ts` (the figures on the home screen of the 3D laptop), `format.ts` (numbers).
- `ui/servers/`: the Servers screen ([`docs/SERVER_RACK.md`](../../../docs/SERVER_RACK.md) "The controller"). `serversModel.ts` and `leadsModel.ts` have its words and places, `serversState.ts` what the player holds and the drag, `RackPicture.tsx` the picture.
- The types of client and their job classes come from the router's port table (`network/sim/ports.ts`): there is one list.

The laptop opens from the dock (key 6) and from a click on the 3D laptop, which flies to it first (`board/render/three/world/laptop.ts`, `sitAtLaptop`).

## Hooks in the game

The business touches the rest of the game only here:

| Where                                              | What                                                                                              |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `Business.trade` (`shared.ts`: `game.trade`)       | the one field that holds it all                                                                   |
| `businessTick.ts` `tickBusiness`                   | `tradeTick()`, the last call of a base tick                                                       |
| `machineTick.ts` `machineTick`                     | `trade.meterBusy(busy)`: whether this machine works                                               |
| `clients.ts` `arrivals`                            | `trade.weigh(mix)`: each class times its weight                                                   |
| `clients.ts` `demand`                              | the arrival rate times `trade.demand`                                                             |
| `clients.ts` `estimate`, `keysPlug.ts` `deliver`   | the level's pay factor times `trade.pay(cls)`                                                     |
| `keysLog.ts` `addLog`, `clients.ts` `enqueue`      | `tradeJob(key, how)` when a request ends (done, failed, expired, declined, or the queue was full) |
| `cloudTick.ts`                                     | `trade.earn('data', dollars)` for cloud contracts                                                 |
| `shop.ts`                                          | `tradeBuy(name, price)` for a part bought or sold                                                 |
| `persist.ts`, `persistRestore.ts`, `saveChecks.ts` | the optional `business` field of a save                                                           |
| `snapshotPlayer.ts`                                | `Snapshot.business`                                                                               |
| `host.ts`                                          | the messages `setPrice`, `promote`, `stopPromotion`                                               |

The arrivals still take two draws a tick from the machine's stream. The news has its own stream, made from the game's seed. A game below level 5 has a weight, a demand and a pay factor of exactly 1, and one below level 4 pays no fee: it plays as it did before the market.

Several machines share one market. What the PC can run is asked of the machine that the port table sends the type to. A type comes more often for each machine that it has beside the first one: a PC once, a server by its cores (`economy/sim/ownMachine.ts`, `clientShare.ts`): that is in `arrivalMix` and in the flow, under the market, so a campaign or a price works on top of it.

## The market

A **client type** groups job classes: Everyday (`cli`, `scan`), Calculation (`maths`), Data (`db`, `cloud`), Web (`web`), Secure (`secure`), Compute (`gpu`, `npu`, `hpc`).

The market rewards a shop that specializes. A campaign changes the **mix** of the work, and a premium price holds only with clients who know the shop for their work.

For each type:

- **Your pull** = reputation part x price part x (1 + campaign boost) x what the campaigns for other types leave. It is 1 in a neutral market.
- **Your share** = `R x pull / (R x pull + rivals)`. `R` is the reputation of the whole shop. The rivals pull 5 together, so an even shop has a sixth of the town.
- **Weight** of the type in the arrivals = demand x share / the share in a neutral market.
- **Demand factor** on all arrivals = the mean weight over the job mix.

The market moves every 10 base ticks. Bounds that the balance can rely on (`BOUNDS`):

| Factor            | Range        |
| ----------------- | ------------ |
| All arrivals      | 0.2 to 1.6   |
| One type's weight | 0.15 to 4    |
| Pay of a job      | 0.85 to 1.45 |
| The town's demand | 0.6 to 1.6   |

With normal prices, no campaign and an even reputation, only the town's demand moves the arrivals. It leans back to 1.

### Reputation in a type

0 to 100, and 50 at the start. A job that ends moves it: fast work up, late work down, work that expires, crashes, is declined or meets a full queue down more. It drifts back to 50 over about 150 minutes. The market uses it **against the mean of all types**, so an even reputation, good or bad, changes nothing: the reputation part of the pull is `(type / mean) ^ 0.3`. The reputation of the whole shop has its own effect on demand (`GAME.md`), as before.

### Price

Cheap pays 15 % less and pulls 35 % more. Premium pays 45 % more. The pay changes with the next delivery. The clients learn of a price over about 6 minutes.

What a premium pulls depends on two things, and both must hold: `0.2 + 0.75 x known x good`. At 0.2 nearly all of these clients leave. At 0.95 they nearly all pay.

- **Known**: how much of the shop's work is of this type, against a usual shop of this level (`TypeState.focus`, a ratio of odds). It is 0 up to 1.6 times and 1 from 2.8 times. The town learns it over about 15 minutes. The swings of the town's demand do not count.
- **Good**: the reputation with these clients. It is 0 up to 40 and 1 from 60. Strong rivals raise both numbers by as much as they pull more.

So premium on every type cannot hold: no type is a large part of the work. A shop becomes known by a campaign, or because its PC does this work well and the other work badly.

The Marketing screen tells under the prices whether a premium holds for this type, and the one number that decides it.

### Campaigns

A campaign has a type and a budget a minute, and it runs until the player stops it. The boost is `6 x (1 - e^(-budget share / 0.025))`: each extra dollar does less. It builds up over about 4 minutes and fades over about 8 after the end. The town takes the shop for a specialist: the pull in every other type is divided by `1 + boost x the type's usual part of the work`. A new order for a type that has a campaign changes the budget of that campaign.

**Two run at once at most.** Then each does 80 %, and each takes clients from the other. The Marketing screen says so at the top, with the two places, also when none runs. With both places taken, a new campaign takes the place of one that the player picks.

The three budgets are 1.5, 3 and 6 % of the **norm**: what the shop would earn if it served all its requests, but at most 1.5 times what it did earn in the last hour. The norm moves in steps of 25 %, so the prices hold still on the screen. With no money left the campaigns stop.

A campaign from an old save keeps its budget and its end (`Campaign.end`), also the fourth budget that is gone. The screen says "ends in" for it. It has no numbers from before its start, so its result is not told.

The player can promote work that the PC cannot do. The screen warns in words and in colour. The requests come, expire, and cost reputation in that type.

**The result** of a campaign (`result.ts`) is the shop since its start against the 30 minutes before it: the jobs of the type, the other jobs, and the profit after all costs. It counts every other change of the same time too. In the first 15 minutes it says "too early". After that it names the money only when the difference is larger than chance, by the spread of the minutes; else it says "too close to tell".

### The forecast

Why a campaign often brings less than its clients pay:

- The clients that it turns away paid nearly as much.
- Longer jobs make every client wait longer. The reputation of the shop falls, and with it all the work.
- A full machine sends clients away.
- The rivals answer.

So the forecast plays both futures of the shop, with the change and without it, and tells the difference. The market comes from the real rules, played for an hour on a copy (`ahead.ts`). The shop (`outlook.ts`) is the point where the clients that come, the wait that they cause and the reputation that brings them hold each other. It reads the machines by the types that they serve, so free sharing, the port table and the load balancer count. The forecast is made again once a minute and after each command. It learns from each delivery how long a job runs, waits and pays against the almanac (`TypeState`). A type with no delivery yet is "not known".

**The range** is 15 % of the money that moves between the types. Inside it the verdict is "Not sure": the profit can go up or down. Outside it the sign was right in 123 of 145 cases (levels 5 to 11, up to 16 seeds each).

The mean of the forecasts against played games: dollars a minute of the middle budget, minutes 15 to 90 after the start, 16 seeds (3 to 8 at levels 9 and 10).

| Level | Everyday: told, real | Calculation: told, real | Data: told, real | Web: told, real |
| ----- | -------------------- | ----------------------- | ---------------- | --------------- |
| 5     | -0.1, -0.4           | -0.3, +0.1              | -0.8, -2.2       | +0.5, +0.8      |
| 6     | -1.2, -2.0           | -0.8, -0.4              | -0.6, -1.0       | +0.7, +1.5      |
| 7     | -2.1, -2.5           | +0.1, +0.5              | +0.4, -0.4       | +1.4, +1.7      |
| 8     | -0.1, -0.7           | +1.3, +1.7              | -3.5, -3.6       | +3.9, +3.5      |
| 9     | +1.3, +0.3           | +1.0, +1.2              | +0.4, +0.9       | -1.4, +0.2      |
| 10    | +4.0, +1.8           | +0.8, -0.1              | -2.0, +0.4       | -3.1, -0.9      |

Secure and Compute lose $2 to $4 at levels 9 and 10, told and real. The profit without a campaign is about $7 a minute at level 5 and $22 from level 6. So the forecast has the size right, and a mean under about $1 has no sure sign. With several PCs that each serve other types the forecast is less sure: at level 11 with two PCs it told +$12 for Web and +$2 came.

What the numbers say: **with a general PC and normal prices only a Web campaign pays at levels 5 to 8, and Calculation a little at 7 and 8.** Everyday and Data lose. At levels 9 and 10 only Everyday and Calculation can pay with such a PC, by $2 a minute at the most. A PC that is built for the work makes the campaign pay (see "The balance study"), and a premium that holds pays more.

`forecast.long.test.ts` (heavy) plays a part of this again: the sign and the size of the mean at levels 5, 6 and 8, and for two campaigns at once.

A premium that is set together with a new Calculation campaign does not hold: the clients leave before the town knows the shop. It holds once the campaign has run for about 20 minutes. The line under the prices says so at each time.

### News and rivals

Two changes of demand are always known ahead, 16 to 30 minutes apart (the first 12 minutes after the market opens). Each one comes true as told.

Four rivals share the other clients: Tin Roof (Everyday, low price), Quickstep Nine (Web and Calculation, speed), Old Barnaby (Data and Secure, known name), Moth & Lamp (Compute, big machines). When the player has taken 12 % of the rivals' clients in a type, the strongest one answers: a price cut (it takes it back once the player has less than 4 % of them) or a campaign of 30 minutes. The news tells it 6 minutes before. A type has at most one answer in 25 minutes.

## The accounts

One row a minute, for the last 60 minutes. **Profit** = income by type, less power, internet and marketing. Parts are not in it: they are bought once. "Now" is the mean of the last 10 minutes. The power cost is what the meter counted. The bill still takes the money at its own times (`GAME.md`).

A job that the OS kills (`failed`) pays nothing. The Accounts screen says how many crash a minute, and the Market screen says it for each type.

The internet plan costs $0.10, $0.25, $0.50, $1 or $2 a minute by its tier, from level 4. It and the campaigns take the money in whole dollars, as they add up.

(The dollars in the tables below are from before the real prices: `GAME.md` "Pay and prices". The shares hold.)

**Payback** of the last parts bought. The measure is simple and cheap:

- Gain a minute = the mean profit since the purchase, less the mean profit of the 10 minutes before it. The profit before is scaled by the level's pay factor, so a new level does not count for the part.
- Earned back = the gain times the minutes. It stops at the next purchase, and then goes on at the gain it ended with.
- Parts bought within 10 minutes are one purchase. No gain is told in the first 5 minutes.

It does **not** separate causes. A campaign, a change of demand or luck in the same time counts for the part too. The screen says "earned back", "not yet" or "too early", never "worth it".

## The balance study

Shops of level 5 to 10 with the PC of that level (`sim/testkit.ts`) and `os1`, in 300 minutes of six seeds. Each number is the profit against the same level's general PC whose player ignores the market.

Three shops are built for one type of work: **Calculation** (a maths coprocessor, and the network card from level 7), **Data** (one more memory stick, and the card from level 7) and **Web** (the card from level 7). Each has three players: one who ignores the market (the parts alone), one who keeps a modest campaign for the type (3 % of the norm), and one who also asks a premium for it while the Marketing screen shows that it holds.

| Level | Ignores the market | Calculation: parts, campaign, and premium | Data: parts, campaign, and premium | Web: parts, campaign, and premium | Premium for everybody |
| ----- | ------------------ | ----------------------------------------- | ---------------------------------- | --------------------------------- | --------------------- |
| 5     | $147               | 1.06, 1.28, **1.45**                      | 1.01, 0.79, **0.92**               | 1.00, 1.22, **1.46**              | 0.82                  |
| 6     | $395               | 1.09, 1.23, **1.35**                      | 0.99, 0.93, **1.17**               | 1.00, 1.10, **1.30**              | 1.01                  |
| 7     | $444               | 1.20, 1.32, **1.51**                      | 1.10, 1.07, **1.42**               | 1.10, 1.12, **1.37**              | 0.92                  |
| 8     | $464               | 1.25, 1.35, **1.49**                      | 1.20, 1.07, **1.36**               | 1.17, 1.23, **1.55**              | 0.79                  |
| 9     | $557               | 1.07, 1.18, **1.32**                      | 1.01, 1.00, **1.29**               | 1.00, 1.01, **1.22**              | 0.89                  |
| 10    | $531               | 1.05, 1.16, **1.31**                      | 1.00, 1.04, **1.25**               | 1.00, 1.03, **1.22**              | 0.82                  |

One seed differs from the mean by up to 0.15, and by up to 0.3 at level 5.

What the numbers say:

- Parts, a campaign and a premium together are worth 31 to 51 % in Calculation at every level, 30 to 55 % in Web at levels 5 to 8, and 36 to 42 % in Data at levels 7 and 8. At levels 9 and 10 Data and Web are worth 22 to 29 %.
- A campaign alone pays where the PC does the work better than other work. That is Calculation: 8 to 21 % over the same PC without it. For Data and Web no part does that before the graphics cards, so a campaign alone is worth from -22 to +22 %.
- A Data shop loses at level 5: the first CPU does this work slowly.
- A premium for everybody is worth from -21 to +1 %.

With two PCs at level 11 (the parts of `secondPc.long.test.ts`, 240 minutes, four seeds), against the same two PCs whose player ignores the market ($675 a minute): Calculation 1.48 (the coprocessor in PC 2, which takes Everyday and Calculation), Data 1.38 and Web 1.30 (the network card in PC 1). A Calculation campaign alone 1.33. A premium for everybody 0.59.

A player whose PC cannot do a type of work, and who promotes it with a double budget, keeps 0.38 to 0.60 of the profit: the requests expire, and the campaign sends the other clients away.

The test (heavy) is a short form: 150 minutes, two seeds, fewer levels, wider bounds. The study uses `os1` only.

**A neutral shop earns what it did without the market.** With normal prices and no campaign the profit is 0.95 to 1.04 of the same shop with the market switched off (levels 5 to 9, three seeds).

A PC that lets one type expire gets a little more of the work it can do. A PC with no OS does 1.05 times the jobs (levels 5, 7 and 9, six seeds). With a power of 1 it did 1.1 to 1.3 times the jobs, which paid the player for a PC that cannot keep up.
