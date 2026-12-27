# Business: the market, marketing and the accounts

The laptop on the desk has three screens: **Marketing**, **Market** and **Accounts**. They state facts and estimates. They never name the best move. The clock keeps running while the laptop is open. Every rate is **a minute** (60 base ticks), and every time is in minutes.

| Opens at | What                                                                                |
| -------- | ----------------------------------------------------------------------------------- |
| Level 4  | Accounts, and the internet plan's fee                                               |
| Level 5  | Marketing (prices and campaigns) and Market (the town's requests, your share, news) |
| Level 6  | The rivals on the Market screen, and their moves                                    |

The sandbox has every screen from the start. Its money stands still.

## Files

- `sim/config.ts`: every number. `sim/types.ts`: the state and the small types. `sim/snapTypes.ts`: what the laptop shows.
- `sim/trade.ts`: the `Trade` object. It holds the state and never reads the game. The shared `Business` of the machines (`worker/game/business.ts`) owns it. `sim/businessGame.ts`: the `Game` methods that feed it.
- `sim/market.ts` (share, weights, reputation), `news.ts` (demand and rivals), `campaigns.ts`, `ledger.ts` (the accounts), `ability.ts` (what the PC can run), `forecast.ts` (what a campaign should bring), `businessSnap.ts`, `businessSave.ts`.
- `ui/`: `laptopState.ts` (`openLaptop(app?)`, `closeLaptop`, `toggleLaptop`), `Laptop.tsx` (the frame), one file for each screen, `facts.ts` (every sentence with a state in it), `tiles.ts` (the figures on the home screen of the 3D laptop), `format.ts` (numbers).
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

Several machines share one market. "The PC has time" counts all of them: their busy part is the mean, and a job's time is its part of all of them. What the PC can run is asked of the machine that the port table sends the type to.

## The market

A **client type** groups job classes: Everyday (`cli`, `scan`), Data (`db`, `cloud`), Web (`web`), Secure (`secure`), Compute (`gpu`, `npu`, `hpc`).

For each type:

- **Your pull** = reputation part x price part x (1 + campaign boost). It is 1 in a neutral market.
- **Your share** = `R x pull / (R x pull + rivals)`. `R` is the reputation of the whole shop. The rivals pull 3 together, so an even shop has a quarter of the town.
- **Weight** of the type in the arrivals = demand x share / the share in a neutral market.
- **Demand factor** on all arrivals = the mean weight over the job mix.

The market moves every 10 base ticks. Bounds that the balance can rely on (`BOUNDS`):

| Factor            | Range       |
| ----------------- | ----------- |
| All arrivals      | 0.6 to 1.6  |
| One type's weight | 0.15 to 3   |
| Pay of a job      | 0.85 to 1.3 |
| The town's demand | 0.6 to 1.6  |

With normal prices, no campaign and an even reputation, only the town's demand moves the arrivals. It leans back to 1.

### Reputation in a type

0 to 100, and 50 at the start. A job that ends moves it: fast work up, late work down, work that expires, crashes, is declined or meets a full queue down more. It drifts back to 50 over about 150 minutes. The market uses it **against the mean of all types**, so an even reputation, good or bad, changes nothing. The reputation of the whole shop has its own effect on demand (`GAME.md`), as before.

### Price

Cheap pays 15 % less and pulls 35 % more. Premium pays 30 % more and pulls 40 % less. The pay changes with the next delivery. The clients learn of a price over about 6 minutes.

### Campaigns

A campaign has a type, a budget a minute and a length (20, 40 or 80 minutes). The boost is `2.5 x (1 - e^(-budget share / 0.02))`: each extra dollar does less. It builds up over about 4 minutes and fades over about 8 after the end. Two run at once at most, and then each does 80 %. A new order for a type that has a campaign changes that campaign.

The four budgets are 1.5, 3, 6 and 12 % of the **norm**: what the shop would earn if it served all its requests, but at most 1.5 times what it did earn in the last hour. The norm moves in steps of 25 %, so the prices hold still on the screen. With no money left the campaigns stop.

The player can promote work that the PC cannot do. The screen warns in words and in colour. The requests come, expire, and cost reputation in that type.

"Brought" is an estimate: the part of the type's income that its boost explains.

### News and rivals

Two changes of demand are always known ahead, 16 to 30 minutes apart (the first 12 minutes after the market opens). Each one comes true as told.

Four rivals share the other clients: Tin Roof (Everyday, low price), Quickstep Nine (Web, speed), Old Barnaby (Data and Secure, known name), Moth & Lamp (Compute, big machines). When the player has taken 12 % of the rivals' clients in a type, the strongest one answers: a price cut (it takes it back once the player has less than 4 % of them) or a campaign of 30 minutes. The news tells it 6 minutes before. A type has at most one answer in 25 minutes.

## The accounts

One row a minute, for the last 60 minutes. **Profit** = income by type, less power, internet and marketing. Parts are not in it: they are bought once. "Now" is the mean of the last 10 minutes. The power cost is what the meter counted. The bill still takes the money at its own times (`GAME.md`).

A job that the OS kills (`failed`) pays nothing. The Accounts screen says how many crash a minute, and the Market screen says it for each type.

The internet plan costs $2, $5, $12, $30 or $80 a minute by its tier, from level 4.

**Payback** of the last parts bought. The measure is simple and cheap:

- Gain a minute = the mean profit since the purchase, less the mean profit of the 10 minutes before it. The profit before is scaled by the level's pay factor, so a new level does not count for the part.
- Earned back = the gain times the minutes. It stops at the next purchase, and then goes on at the gain it ended with.
- Parts bought within 10 minutes are one purchase. No gain is told in the first 5 minutes.

It does **not** separate causes. A campaign, a change of demand or luck in the same time counts for the part too. The screen says "earned back", "not yet" or "too early", never "worth it".

## The balance study

`sim/study.test.ts` (heavy) plays shops of level 5 to 10 with the PC of that level (`sim/testkit.ts`). Four players: one who ignores the market, one who asks premium prices and keeps a modest campaign on the work that pays the PC's time best (the specialist, who looks every 5 minutes), one whose PC cannot do a type of work, and the same one who promotes that type.

Profit a minute, the mean of three seeds over 400 minutes. In brackets: the lowest and the highest seed.

| Level | Ignores the market | Specialist | Gain             | Weak PC | Promotes what it cannot do | Loss             |
| ----- | ------------------ | ---------- | ---------------- | ------- | -------------------------- | ---------------- |
| 5     | $146               | $179       | 1.23 (1.21-1.24) | $157    | $133                       | 0.85 (0.84-0.86) |
| 6     | $400               | $500       | 1.25 (1.20-1.33) | $249    | $222                       | 0.89 (0.82-0.93) |
| 7     | $429               | $546       | 1.27 (1.26-1.29) | $282    | $242                       | 0.86 (0.84-0.88) |
| 8     | $455               | $609       | 1.34 (1.31-1.36) | $334    | $285                       | 0.85 (0.80-0.90) |
| 9     | $549               | $705       | 1.28 (1.27-1.29) | $555    | $488                       | 0.88 (0.87-0.90) |
| 10    | $533               | $677       | 1.27 (1.21-1.30) | $525    | $466                       | 0.89 (0.84-0.95) |

All of these PCs run `os1`. A player can fit `os2` from level 8. The same study with `os2`:

| Level | Ignores the market | Specialist | Gain             | Weak PC | Promotes what it cannot do | Loss             |
| ----- | ------------------ | ---------- | ---------------- | ------- | -------------------------- | ---------------- |
| 8     | $283               | $418       | 1.48 (1.47-1.49) |         |                            |                  |
| 9     | $338               | $447       | 1.32 (1.28-1.41) | $324    | $298                       | 0.92 (0.90-0.93) |
| 10    | $374               | $476       | 1.27 (1.25-1.30) | $368    | $333                       | 0.90 (0.90-0.92) |

At level 8 the gain is above the goal of 20 to 40 %. The weak PC of level 8 has too little RAM for `os2`. Later systems are not in the study.

The test is a short form of the first table (`os1`): 150 minutes, two seeds, fewer levels, wider bounds.

What makes the difference: a premium price alone earns 17 to 25 % more, since the shop works less and faster and its reputation holds. A modest campaign on the best type adds the rest, 3 to 10 %. A campaign at a normal price can lose money on a busy PC: the requests wait longer, and the reputation of the shop falls.

**A neutral shop earns what it did without the market.** With normal prices and no campaign the profit is 0.99 to 1.01 of the same shop with the market switched off, and the jobs 1.00 to 1.01 (levels 5, 6, 7 and 9, three seeds).
