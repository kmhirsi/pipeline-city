# The middle of the game: decisions

Minutes 25 to 65 at 1x are levels 5 to 9. The player has a good PC and waits for money. This file says which decisions he has there, and which we add. The numbers of the income, the prices and the wear are not here (`src/features/economy/GAME.md`).

## The decisions before

| Decision                        | Strength | Why                                                                                     |
| ------------------------------- | -------- | --------------------------------------------------------------------------------------- |
| Which part to buy next          | strong   | but one or two buys each 10 minutes; between them he waits                              |
| CPU branch, helper slot         | strong   | chosen once, then settled                                                               |
| Prices and campaigns, by client | strong   | worth 31 to 55 % to a specialist, but set once and left                                 |
| Network plan, router, card      | strong   | one answer: buy it                                                                      |
| News, other workshops           | weak     | it tells, but few things answer it                                                      |
| Overclock                       | weak     | 13 to 20 % faster on work that the CPU limits, but nothing asked for speed; only a risk |
| Overlays: heat, power, speed    | weak     | they show causes, and there is no reason to look while all is well                      |
| Decline a job                   | weak     | a reflex                                                                                |
| Storage contracts               | none yet | on offer from level 4, but they need the OS of level 8                                  |

So nothing asks for a **kind** of work, or for **speed**. The parts differ in exactly that, and the player has no reason to use it.

## Built: client orders

From level 5 to 13, two offers stand in the Jobs window for 7.5 minutes. The player takes one, or none. The jobs come beside those of the other clients and pay as usual. The order adds a bonus and a better name with that type of client.

| Order     | The client wants                                        | For                             | Against                                                                                             |
| --------- | ------------------------------------------------------- | ------------------------------- | --------------------------------------------------------------------------------------------------- |
| **Batch** | many jobs of one kind in 20 to 30 minutes of the laptop | the bonus, and an idle PC works | other clients wait longer, so the reputation falls; ask them more, or stop a campaign, to make room |
| **Rush**  | 6 to 8 jobs, each of which must _run_ in a time         | a larger bonus                  | the usual PC is just too slow: it takes the right part for that work. A slow job pays half          |

- **What the player sees.** A card with the count, the time or the limit, the bonus, and a word from his own last run of that kind ("Enough time", "4s too slow"). That word sends him to the overlays, the clocks and the shop. A running order stands under Contracts with its bar, and warns when it falls behind.
- **How he meets it.** One toast, once, with a button that opens the Jobs window. A player who took an order also reads of new offers and of how an order ended.
- **Real behaviour it uses.** Work that memory limits does not run faster with a higher clock. A coprocessor halves the maths. Two programs at a time finish more jobs, but each one runs longer: throughput against latency.
- **No punishment.** An offer that is ignored, missed or stopped costs nothing. Without orders the game is the same, tick for tick.
- **Code.** `src/features/economy/sim/orders/` (all numbers in `config.ts`), cards in `src/features/economy/ui/progress/Deals.tsx`. The save: `src/worker/SAVE.md`, "Client orders".

## What it is worth

Measured on the usual PC of each level (`src/features/business/sim/testkit.ts`), 75 minutes at 1x, 6 seeds. Dollars a minute, and how many of the batches were met. A batch asks for 35 % of the PC's time and its bonus is 20 % of the pay of its jobs. The goal: an order is worth 10 to 20 %, not half an income more.

| Level | No order | Every batch   | Before (half of the time, bonus 30 %) |
| ----- | -------- | ------------- | ------------------------------------- |
| 5     | 144      | 169, 12 of 13 | 166, 5 of 12                          |
| 6     | 397      | 431, 14 of 14 | 415, 3 of 12                          |
| 7     | 460      | 495, 17 of 17 | 527, 13 of 15                         |
| 8     | 476      | 594, 13 of 13 | 630, 9 of 12                          |
| 9     | 553      | 655, 18 of 18 | 687, 13 of 14                         |
| 10    | 549      | 632, 14 of 15 | 687, 10 of 14                         |

- Most of the gain is work for a PC that rests. On a full PC (level 6) it is small, on one with time left (level 8) it is the largest.
- A rush with the right part (the coprocessor) brings 24 % at level 6 and 15 % at 7 and 8: 518, 554 and 592 dollars a minute, against 419, 480 and 514 with the same part and no order. All 31 were met. Without the part it costs money at levels 6 and 7 (343 and 413, against 397 and 460), because the slow jobs take the time of others. The first limits could not be reached for work that memory limits, so each kind has its own limit now (`RUSH_LIMITS`): the usual PC is just too slow, and one part is fast enough.
- The helper slot is the choice of a rush. The coprocessor halves loan plans and orbits (level 6: 28 to 15 ticks). The cache module takes a tenth off the index and the pointer chase (33 to 31, 53 to 49). The slot holds one of them.
- The board of level 9 has no helper slot. There a faster CPU or an overclock with good cooling must do it. **Not measured.**

## Ideas for the owner (not built)

1. **The repair bench.** A client brings a PC that does not work well: too hot, too little power, the wrong memory. The player finds the cause with the overlays and changes one part. _Choice_: take the time to look, or guess and pay for a part that was good. _Hardware_: the faults that the game already simulates. _Cost_: large, because it needs a new screen; a mock comes first.
2. **Day and night power.** A tariff with cheap nights. _Choice_: keep the flat price, or take the tariff and move heavy work and the overclock to the night. _Player sees_: the price of now beside the watts. _Cost_: small in the sim, but the bill is small in the middle of the game, so it is worth more with the servers.
3. **The uptime promise.** A client pays well for a service that stays up for an hour. _Choice_: the money, or the freedom to power off and build. A second PC gives both. _Cost_: medium; the web class has the parts of it.
4. **The bench record.** The almanac keeps the best run of each kind; a client of that kind pays more to the workshop that holds a good one. _Choice_: tune the PC for one record, or keep it cool and quiet. _Cost_: small.
