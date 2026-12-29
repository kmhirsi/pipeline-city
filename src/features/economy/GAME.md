# Economy and game loop

Code: `src/features/economy/sim` (import from `src/features/economy/sim`). No DOM imports; it runs inside the sim worker. **All numbers are placeholders** in one object, `ECONOMY` in `economy.ts`.

The assembly side (inventory, install, cables, power, phases, boot ROM, USB keys, progress flags) is in [`ASSEMBLY.md`](ASSEMBLY.md); this file covers the economy and the per-tick loop.

## API (`game.ts` and the feature files beside it)

```ts
const g = new Game({ seed, economy?: Partial<EconomyConfig>, preassembled?: boolean });
g.advanceBaseTick();            // one base tick; at 1x the host runs 4 per second (0.25 s each)
g.purchase("cpu1");             // { ok: true, invId } | { ok: false, reason }: buys into the inventory
g.install(invId, slotId?);      // parts: only while the machine is off
g.powerButton(); g.plugKey(id); g.ejectKey();   // see ASSEMBLY.md
g.setCpuClock(1.5);             // overclock / underclock, range-checked
g.powerCycle();                 // clear a PSU hard trip and cold-reboot
g.snapshot();                   // plain JSON-serialisable object
```

Public fields for tests/tools: `money`, `baseTick`, `completed`, `errors`, `dropped`, `lastCompleted`, `board`, `cables`, `progress`, `powered`, `machine`, `thermal`, `pch`.

Per `advanceBaseTick`: key arrivals (two PRNG draws per tick) -> `machine.advanceBaseTick()` if powered and not halted (the ROM and the plugged key's job run on the CPU engine; the PCH registers drive the phase) -> `thermal.step` (powered or not) -> thermal error roll while the CPU is busy -> `syncRates`. Everything random comes from the machine PRNG, so a seed plus a player script is fully reproducible (`src/features/economy/sim/operator.ts` is such a script).

Starting machine: see ASSEMBLY.md (bare board and crate; the stock cooler is in the crate and mounts on the CPU). With `preassembled: true`: board tier 0 with `cpu0` (unpipelined), `ram0` (16K), `cooler0` (stock), `psu0` (40 W), cables connected, powered on. The Machine's RAM is allocated at 64K regardless of the installed DIMM (RAM size is fixed at Machine construction); the installed RAM changes the size the PCH reports, the cache miss penalty (several sticks run at the slowest one) and which jobs arrive (`mix.minRamBytes`, an optional unlock; the starting mix has none).

## Jobs

A job is a key (see ASSEMBLY.md "Keys and the queue"). `startQueue` (default one `cli.log`) is the key in the tray at tick 0, the guided first job; afterwards a key arrives with probability `demandRate` per tick (once the machine has booted for the first time). Each is `generate(template, seed)` from `src/features/jobs/sim/gen`; its pay comes from a table of times by kind (`jobTicks.ts`, see "Pay and prices"). The tray holds at most `queueCap` keys; an arrival into a full tray is dropped and costs reputation. Arrivals are job classes by level (below).

The job runs on the engine built at power-on (`applyEngine`, ROM image as the program). Parts cannot change while the machine is on, so "CPU upgrades only between requests" is now structural: install needs power off, and the next power-on builds a fresh engine with cold caches.

**Payout and reputation happen when the key is removed** (`ejectKey`): `payout = cents(payPerTick * jobTicks(kind) * payMul * speed * (late ? lateFactor : 1) * levelPayMul)`, `speed = clamp(targetTurnaround / turnaround, speedMin, speedMax)`, `turnaround` = key arrival to key removal, `late` = past the soft deadline (`deadlineTicks` after arrival; still paid, at the late factor of the level: `lateShare`, see "Pay and prices"). `jobTicks` is the time the kind holds the PC its level expects, never the time it took on this one (see "Pay and prices"). A job longer than 30 ticks gets the extra time on its deadline, and that time does not count as waiting (`longJobTicks`). The speed bonus uses the plain `targetTurnaround` (60); the patience does not change the speed bonus. `payMul` is the job class's (1 to 1.5); `levelPayMul` is the level's. The removal also adds the client-base points (below).

**Reputation and demand**: `avgTurnaround` is an EMA (`emaAlpha`) of turnaround (arrival to removal, so waiting in the tray and the player's own slowness count), starting at the start target (`targetTurnaround * patienceMul(level)`, reputation 1); a key the client has to take back (tray full, or an unrunnable job at its deadline) feeds `giveUpTurnaround * patienceMul` into it, a declined job feeds `targetTurnaround * patienceMul` (one third). `reputation = clamp(targetTurnaround * patienceMul / max(avgTurnaround, age of the oldest waiting runnable key), repMin, repMax)`; `demandRate = baseDemandPerTick * reputation`. Jobs the machine cannot run are left out of the "oldest waiting" age: the player is punished once, at the expiry.

**The age of a long job** (`economy/sim/waiting.ts`): from level 14 (`longJobLevel`) its own time (`longJobTicks`) does not count in the age, as it does not at the delivery. Before this rule a Compute job that ran exactly on time counted as a client who waits, for 72 % of the time at level 14. Under level 14 nothing changed.

**One late client among many machines** (`seenWait` in `waiting.ts`): from level 14 the age is the mean of the machines, each with the longest wait of its own clients (at least the average). A job that no machine has taken counts for all of them. Before this rule one Compute job on one server of ten held the reputation of the whole room at 0.4, and more servers made it worse. Under level 14 the longest wait counts alone, as before the rack.

**The first clients are friends** (`friendlyLevel` 5, `isFriendly` in `repCause.ts`): up to level 5 only a finished or declined job moves the reputation, and no wait counts as longer than the target. So it does not fall under 1, and it stays where the last job put it while the player reads: a client that waits, or that finds no free place, costs nothing. The tutorial stops the PC many times to fit parts; without this rule it ended at reputation 0.4 and the player waited for clients. A play test then found that the shop lesson took 1.53 down to 1.00, and that level 5 with the shop open took 0.87 down to 0.66 in a minute (2026-12-28: before, the rule ended at level 4 and a waiting client counted up to the target). From level 6 a slow shop pays for it, and the level's news says so.

**Then the clients mind more with each level** (`MIND`, `mindOf` in `repCause.ts`): 10% of a loss at level 6, 25% at 7, 45% at 8, 70% at 9, all of it from level 10. The loss is what the average turnaround and the longest wait take from the reputation (`mindedRep`), so a PC that nobody touches keeps 0.94 at level 6, 0.85, 0.73, 0.58, and reaches the floor of 0.4 at level 10. A client that finds no free place, or whose job the PC cannot run, moves the average by the same part. Without the ramp the players fell from 1.1 at level 5 to 0.5 at level 6 the moment the level came. When the reputation is under 0.9 its read-out names the reason, and a click opens the Jobs window, which says what holds the jobs up and leads to the part (`reputationChip`, `HudChips.tsx`).

**Why it is low** (`Snapshot.reputationReason`, `repCause.ts`): every feed goes through `countTurnaround(cause, ...)`, which keeps the average and, beside it, each cause's part of it (`repParts`: its weight and its ticks; the parts and the start add up to the average). The reason is `waiting` when a job in the queue is older than the average, else the cause that lifts the average the most over the target of now: `slow` (deliveries), `full` (no free place), `expired` (the machine cannot run it), `declined`, `contract` (lost or breached). It is null at reputation 1 and up, and when the start, the sandbox or an older save set the value.

**Who waits** (`Snapshot.reputationWait`, only with more than one machine): the type of the client who waits the longest, and the machine that has his job. The tooltip of the reputation says it, with what helps: share the type, or raise its price. When a network cable holds back the files of his job (`cable`), it names the machine and asks for a faster network card there: a Compute job is 3 GB. A machine whose client waits so long that he alone brings the reputation under 0.6 has a `wait` warning.

### Levels: patience, pay, demand and the job mix (built; design in [`PROGRESSION.md`](PROGRESSION.md))

The player has a **level** (1 to 18) derived from the **client base** score: every delivered job adds `clamp(reputation, 0.5, 2)`, a calculation for many cores (`hpc`) three times that (`Game.clientBase`, `snapshot.level`); expired, dropped, declined and aborted jobs add nothing; the level never goes down. The whole table (names, thresholds, per-level multipliers, unlocks, arrival mix, job classes with their needs) is data in `src/features/economy/sim/levels.ts`; the code only reads it.

- **Patience** is the level's `patienceMul` (4 at levels 1 and 2, 3 at level 3, down to 0.9 at level 10, then the same). It scales exactly what the old tick schedule scaled: the reputation target, the key deadline (fixed when the key arrives) and the give-up turnaround. `Snapshot.patience = {mul, targetTurnaround, deadlineTicks, sinceFirstBoot}` (`sinceFirstBoot` is informational now). The first-boot tick still marks when clients start arriving.
- **Payout** grows with the level's `payMul`: 3 to 4 cents on the dollar a level, up to level 14 (1.42), then flat. It is the only factor of the pay that grows with the level.
- **Demand** is `baseDemandPerTick x reputation` (0.03 a tick): the same at every level.
- **Arrivals** pick a **job class** from the level's row of the mix table: `cli` (log, calc, checksum), `maths` (loan, curve, orbit; level 5), `scan` (5), `db` (5), `web` (4), `secure` (9), `gpu` (10), `npu` (12), `hpc` (14). A class ramps in from 0 over its `rampTicks` after its first level (`maths` and `scan` over 300 ticks, the others 600), heavy classes (all but `cli`, `maths` and `scan`) scale with `clamp(reputation, 0.5, 1.5)`. Levels 1 and 2 are the old one-in-three scan mix. `EconomyConfig.mix` is now only a test override (a fixed template mix; undefined by default).
- **Job needs**: a class carries `needs` (`os`, `storage` tier, `net`, `tpm`, `gpu`, `npu`, `cores`). `db` needs an OS and a SATA SSD or better (placeholder template: a heavy checksum). `gpu` needs a graphics card. Every key shows `cls`, `needs` (chips), `runnable`, `missing` (long phrases), `expiresTick` and `declinable`. `plugKey` refuses a key the machine cannot run (`cannot run this job: it needs a GPU`), which with an OS is the refusal at ingest. `trayKeyIds()` lists only runnable keys (what a bot plugs).
- **Expiry**: an unrunnable key still in the tray at its deadline (`arrival + deadlineTicks x patienceMul`) is taken back: `expired` +1, `giveUpTurnaround x mul` into the average, no payout, no points, a log line (`expire`). Buying the missing device in time makes it runnable at once. Runnable keys are never taken back (they are just late).
- **Declining**: `declineKey(keyId)` (tray key, or a key the OS ingested that is still queued) and `declineJob(id)` (an OS queue row, by key id; the network phase adds offers) remove the job at once, add 1 to `declined`, feed `targetTurnaround x patienceMul` into the average (one third of an expiry; nothing in the sandbox), and pay nothing. Refusals: `plugged`, `running`, `result waiting`, `no waiting job N`.
- **Unlock gating**: `purchase` refuses an item whose unlock level is above the player's with `needs Level N (Name)` before looking at money or hardware; `snapshot.purchases[].locked = {level, name}` lists the locked ones (greyed tiles) and every purchasable id has a level in the unlock table. Installed parts and inventory are never touched by the level; `install` is not gated (it can only install what was bought). `EconomyConfig.levelGating` (default true) switches the gate off for tests that are about hardware; the sandbox never gates.
- **Snapshot**: `level` (`level, name, clientBase, floor, next, progress, patienceMul, payMul, leveledUpAt, recentlyUnlocked, upcoming[], sandbox`), `expired`, `declined`, `postTicks`; a `level` log event on each level-up. `new Game({startLevel})` starts a campaign at a level (client base at its threshold).

Measured with the bots (placeholders): see "Pacing" below and PROGRESSION.md "Built".

Also fixed per boot and not shortened by a faster CPU: the **POST time** (cold-boot wait before the ROM runs): `22 + min(40, 0.25 x RAM KiB) + 2 x sticks + init ticks of the devices (cpu 1, display 1, hdd 4, SATA SSD 2, NVMe 1)`, capped at 90 (`EconomyConfig.coldBoot`, `postTicks()`); the Starter machine is exactly 30, so more RAM and drives lengthen it (cpu2, one 64K stick, NVMe, monitor: 43). `coldBootTicks` is an optional override (tests set 0). A no-OS machine pays it per job; an OS machine once. `Snapshot.postTicks` shows it.

### Patience history

Before levels the patience followed a schedule of base ticks since the first boot (4 until tick 900, linear down to 0.6 at tick 3000). The old numbers: with the mid-game rig of `patience.test.ts` the no-OS bot fell to reputation 0.5 late and the OS bot stayed at 0.8. Now the same comparison is made per level (the bot starts at level 3, 5 and 7 with and without the OS, `patience.test.ts`): reputation after tick 600, 3000 s, 4 seeds: no OS 0.67 / 0.66 / 0.59, OS 0.92 / 0.89 / 0.80, with 50 / 41 / 40 versus 73 / 68 / 66 jobs. Honest caveat from before still holds: OS v1 is not faster per job than a fast CPU's manual cycle, it wins by skipping the cold boot and the power cycle.

### Crashes

**Thermal errors**: while the machine is busy, `thermal.errorRoll(cpu)` can fire (only when the CPU is above its unstable temperature), and so can `thermal.vrmErrorRoll()` (only while the board VRM is overloaded or hot; reason "VRM voltage droop", see [`VRM.md`](VRM.md)). Both take the same path below. A burnt VRM leaves the board dead (phase `error`, "board dead: replace the board"). The machine crashes and cold-reboots, the plugged key's job restarts from the ROM (the key is still in the port, so the ROM's one look finds it), `errors` and the key's `attempts` increment. A burnt CPU, a burnt PSU or a tripped PSU leaves the machine in phase `error` until the player powers off and repairs it.

## Pay and prices

**The rule:** a job pays for the time it takes on the PC its level expects; a faster PC earns more because it finishes more of them.

**Real dollars (2026-12-28).** Every price is what the real part costs in a shop (US dollars, 2024 to 2026), and the pay came down with the prices, so the game keeps its pace. The sim counts to the cent (`core/sim/usd.ts`); the player sees cents under $10 only. **The measured tables of all the docs from before this change are in the old money**, about 12 times (level 1) to 34 times (level 14 and up) as much. Their shares, minutes and reputations still hold.

- **Pay.** `payPerTick` ($0.20) x the job's ticks (`JOB_TICKS`, `jobTicks.ts`) x the class (1 to 1.5) x the speed (0.8 to 1.25) x the level (`payMul`). A late job pays half (`lateFactor`), but 95% at levels 6 and 7, 90% at 8 and 75% at 9 (`lateSteps`, `lateShare`): there the ramp of the reputation brings more clients than one PC can serve in time. The pay text under the cash names the share. The player's own machine is not in the formula, so a slow PC never earns more for a job. `jobTicks.test.ts` runs the jobs on the expected PCs and holds the table to them.
- **One factor grows:** the level's `payMul`, from 1 to 1.42 at level 14, so the income settles there. Before 2026-12-28 it grew to 3.88: the machines bring the growth now.
- **Reference income** = 48 x `payMul` dollars a minute ($48 to $68): what the expected PC earns when it is never idle. A job pays about $4 to $5 at level 5, $9 at 7, $15 at 11 and $20 to $25 from 15; a Compute job on a server $30 to $55. A PC with many threads and cards earns more than the reference.
- **Income measured** (played by a bot that sells Web, one seed, dollars a minute): 26 at minute 20, 103 at 40, 189 at 60, 405 at 90 (two PCs), 804 at 120 (5 machines), 2,244 at 140 (7), 9,918 at 180 (18).
- **Prices** are real first, and then minutes of the reference income at the level that opens the part, from level 5. A processor or a card costs 3.5 to 30 minutes, another part 0.4 to 23, cooling, fans and cases 4 at most. A level lasts 8 to 13 minutes, so it pays for one big part or two small ones. `balance.test.ts` holds these bands. The parts of a server have a rule of their own (`docs/SERVER_RACK.md` "What a step costs, and when it pays").

### Why the income ran away (the old rule, measured)

The old pay counted the instructions of the job, and five more factors grew at the same time. Mean of three seeds, sensible player:

| Level | Income a minute | Jobs a minute | Instructions | Class | Level | Speed, late |
| ----- | --------------- | ------------- | ------------ | ----- | ----- | ----------- |
| 3     | $30             | 1.5           | x1           | x1    | x1    | x1          |
| 4     | $756            | x1.9          | x2.1         | x1.5  | x1.1  | x3.6        |
| 5     | $2,770          | x3.1          | x6.7         | x1.9  | x1.2  | x1.9        |
| 6     | $12,001         | x4.6          | x13.5        | x1.9  | x1.4  | x2.4        |
| 8     | $33,275         | x5.7          | x17.1        | x1.9  | x1.7  | x3.5        |
| 9     | $33,507         | x5.7          | x14.8        | x1.9  | x1.9  | x3.7        |
| 10    | $85,455         | x2.2          | x183         | x2.9  | x2.1  | x1.2        |

The factors are against level 3 and multiply. The instructions are the largest: a later job has more of them, and a better PC runs them in less time, so the player was paid twice for one upgrade. The level's own demand multiplier was a second pay rise, inside the jobs a minute; it is gone. The parts a level opens cost 9 times more at level 9 than at level 3, and the income grew more than 1,000 times.

### Simulated players (1x speed, OS 1, mean of seeds 3, 7 and 11)

"Buys nothing" stops after the network. "Careless" buys the cheapest part first. Levels 11 to 14 of the old rule were not reached in the run.

| Level | New parts, old / new | Sensible, old: $ a minute, cash in, minutes | Sensible, new            | Buys nothing, new       | Careless, new            |
| ----- | -------------------- | ------------------------------------------- | ------------------------ | ----------------------- | ------------------------ |
| 4     | $210 / $210          | 717, 486, 8.4                               | 335, 755, 7.9            | 340, 755, 9.1           | 341, 665, 7.8            |
| 5     | $1,170 / $7,200      | 2,779, 5,752, 21.2                          | 805, 2,361, 8.9          | 488, 3,389, 17.6        | 641, 2,277, 15.7         |
| 6     | $1,660 / $15,300     | 12,489, 63,356, 6.9                         | 1,031, 3,029, 10.2       | 439, 11,905, 23.3       | 957, 5,127, 9.8          |
| 7     | $1,175 / $16,050     | 19,517, 144,318, 7.7                        | 1,537, 3,298, 8.0        | 449, 22,128, 30.1       | 864, 3,581, 16.4         |
| 8     | $3,000 / $20,000     | 33,684, 289,967, 7.6                        | 1,291, 2,916, 11.1       | 411, 35,448, 37 or more | 1,683, 3,001, 8.3        |
| 9     | $4,505 / $35,700     | 34,207, 540,265, 8.9                        | 1,651, 2,552, 8.8        | not reached             | 1,818, 7,861, 9.1        |
| 10    | $2,400 / $20,000     | 132,877, 842,085, 15 or more                | 1,978, 7,948, 9.0        |                         | 1,848, 6,849, 10.1       |
| 11    | $9,840 / $50,500     |                                             | 2,236, 5,549, 9.8        |                         | 1,940, 4,680, 12.2       |
| 12    | $2,500 / $9,000      |                                             | 2,237, 13,544, 12.7      |                         | 2,088, 8,198, 11.1       |
| 13    | $7,700 / $45,000     |                                             | 2,545, 3,559, 12.7       |                         | 2,061, 3,499, 17 or more |
| 14    | $36,000 / $140,000   |                                             | 2,724, 8,526, 17 or more |                         |                          |

(The prices leave out the processor branches.) Nobody gets stuck: the player who buys nothing still earns `cpu2` in 11 minutes at any level. Levels 15 to 18 are calculated from the reference income, not run.

### The second PC, and a reserved price

- **New PC (`pc2`, `machineOffers.ts`): from $1,017, opens at level 10.** The player chooses its parts before he buys it. The price is the list price of those parts and $200 for the delivery (`DELIVERY`). $1,017 is the plainest PC that starts and serves clients (`LOW_PC`); the goal line and the adviser name that price. The shop sells one again and again, while the room has a place for it.
  - **The sheet** (`ui/newPc/`): a row for each part, one price, one button. It starts from **Suggested**: the best build of `sim/newPc/pcRecipes.ts` that the level opens and two thirds of the money pays, else the plainest one. **Low price** is `LOW_PC`, **Like PC n** is a copy of any PC, and **Empty case** ($380) is a case and a board. What lies in Parts costs nothing. A part that does not fit, that makes a fault with the others (`sim/newPc/pcFit.ts`: `checkCompat`, the rules of the OS, the network jack) or that the level does not open cannot be chosen, and says why. A second-hand part is there only when the player has it.
  - **What he gets:** a PC with all its parts, its OS and the cables in its case. It leaves nothing in Parts. It is at once in the hand, and at its place it takes its cords to the room and starts by itself (`sim/newPc/settlePc.ts`). From the shop to a PC that works: four presses (Shop, New PC, Buy, its place).
  - **By hand:** with "I build it myself" only the fans of the case are in. The rest comes into Parts, and the guide of the new PC leads the way. A PC that lacks a part always comes so. The sandbox gives all of it for free, at any level.
  - **No money comes from it:** "Sell" gives 80% of the parts and nothing for the delivery.
  - **Every suggested build is checked** (`newPc.test.ts`): no fault, and nothing too hot at full work. Measured beside one good PC at level 11 (3 seeds, 67 minutes at a fixed level; dollars a minute, and the mean reputation): one PC 46.3 (0.68), with any of the seven builds 97 to 118 (0.68 to 0.82). At that level the clients are the limit, not the parts, so the plainest build does as much as the best. With `cpu1` and `ram1` a new PC is too slow for two types of client: so `LOW_PC` has `cpu2` and `ram2`.
  - **Before 2026-12-29** the shop sold a case with a kit of weak parts for $900. A player who wanted better ones had the kit to sell. An old save with such a PC goes on as it was.
  - **Its clients:** the router shares all clients between the PCs as soon as PC 2 is on the network (`docs/SERVER_RACK.md` "Sharing the work"). A type of client that PC 2 takes, by the sharing or by hand, comes twice as often while PC 2 is on the network, for the part of the jobs that PC 2 can run (`ownMachine.ts`; each further machine in a group brings more of the type, a server by its cores: `docs/SERVER_RACK.md` "Sharing the work"). The types that PC 1 keeps come as before. With one PC nothing changes. Without more clients a second PC adds little: one good PC serves nearly all of them. The market's weights and factor work on top (`BUSINESS.md`).
  - **Measured** from one saved game at level 11 (OS 1, mean of 8 seeds, 40 minutes at 1x, the level free to rise to 12 or 13; dollars a minute, and the mean reputation): one good PC 1,688 (0.64). With PC 2 from its kit, a drive and an OS: web 2,184 (0.66), web and data 2,439 (0.64), everyday 2,623 (0.67), everyday and web 2,884 (0.65). So the guide said to send everyday first: 1.55 times the income of one PC. `secondPc.long.test.ts` holds what the guide says over 1.3 (the mean of three seeds: one run is mostly luck).
  - **Since Calculation is a type of its own** (it was a part of Everyday), Everyday is a smaller group. Measured at a fixed level 11 (8 seeds, 67 minutes): Everyday 1.53 times the income of one PC, Everyday and Calculation 1.63 (the old Everyday: 1.65), Everyday and Data 1.42.
  - **The guide says Web and Calculation since 2026-12-28.** Everyday brings PC 2 more than it can do when a campaign runs, and its load was over 50%. Measured on played games at the moment the player gets PC 2 (4 seeds, with and without a campaign, OS 1 and OS 2, 35 minutes; dollars a minute): PC 2 with no clients 6,469, Everyday 7,045, Calculation 7,081, Web 7,087, Web and Calculation 7,642. It was the best of the five in three of the four cases, and second by 180 in the other. One seed is mostly luck here too.
  - **The router shares since 2026-12-28.** Measured at a fixed level with the PCs of `secondPc.long.test.ts` (8 seeds, 50 minutes of game time; dollars a minute of game time, and the mean reputation). It beats the split of the guide, because no type waits for one PC:

    | Level | One PC      | Web and Calculation by hand | The router shares |
    | ----- | ----------- | --------------------------- | ----------------- |
    | 10    | 17.9 (0.79) | 24.8 (0.85)                 | 34.3 (0.83)       |
    | 11    | 16.7 (0.72) | 24.5 (0.77)                 | 33.9 (0.81)       |
    | 14    | 12.6 (0.54) | 18.6 (0.62)                 | 19.8 (0.54)       |

  - **The load balancer against the free sharing** (since 2026-12-29: level 11, $300, OS 2). The same PCs, with OS 2 on PC 1; 16 seeds at level 11 and 40 at level 14. In the last two rows PC 2 loses its power for 200 of every 750 ticks (16 seeds).

    | Level                | The router shares | The load balancer |
    | -------------------- | ----------------- | ----------------- |
    | 11                   | 33.8 (0.81)       | 34.7 (0.85)       |
    | 14                   | 20.3 (0.55)       | 22.8 (0.59)       |
    | 11, PC 2 loses power | 25.4 (0.71)       | 26.7 (0.74)       |
    | 14, PC 2 loses power | 17.7 (0.53)       | 19.2 (0.56)       |

    At level 14 it brings 12 % more income. At level 11 the better reputation is clear, and the 3 % more income is inside the spread of the seeds. The split of the guide still has the better reputation at level 14 (0.66), with less income (18.7).

  - **The rule before** made all types come twice as often. The income was the same (everyday 2,724, everyday and web 2,885), but PC 1 got twice the clients of the types it kept, they waited, and the reputation fell for the whole business (0.53 and 0.54). No way to share the types out that was tried brought it back (0.49 to 0.54).
- **First server rack (`rack1`): $5,900, opens at level 14.** The half rack with its first server and the parts to build it; what comes after it is in `docs/SERVER_RACK.md` "What the shop sells". It comes at minute 93 to 123. After it `payMul` is flat, so the income stays where the machines put it.

### From level 14 to the half rack

A player who saved for the half rack saw 40 minutes of flat income, while small projects would have doubled it. So from level 14 the goal line leads through them (`leveluiProjects.ts`), one after the other, until the half rack can be bought. Income at level 14 with no campaign, 4 seeds, dollars a minute of play (measured in the old money, and divided by 34; the load balancer cost $900 and the router did not share for free at that time):

| Step                                                     | It costs | Income after it |
| -------------------------------------------------------- | -------- | --------------- |
| one PC with `cpu4` and OS 2                              |          | $94             |
| eight threads: `cpu5s` and OS 4 (it can do Compute jobs) | $2,000   | $258            |
| a second PC of the middle class (its kit of that time)   | $900     | $310            |
| the load balancer, which shares the clients between them | $300     | $436            |
| eight threads for the other PC too                       | $2,000   | $585            |
| a campaign for Compute on top of it                      |          | $675            |

The goal line knows what each PC lacks for a Compute job (`MachineSummary.lacks`), so a player who took another way sees only the steps that are left.

**When OS 2 and OS 4 are repaired:** today they slow a job, so the runs use OS 1. A repaired OS finishes more jobs a minute, and the pay per job stays. Then run `jobTicks.test.ts` again, and check the prices from level 8.

## Purchases

Items are device spec ids: CPU `cpu1`, `cpu2`; RAM `ram1`, `ram2`; cooler `cooler1`, `cooler2`; PSU `psu1`, `psu2` (needs the ATX+ board in the plan, so it shows as blocked until `board1` is owned), the VRM heatsinks `vsink0`..`vsink2`, and the boards `board1` (Basic, $120), `board2` (Mainstream, $190), `board3` (Enthusiast, $380): only the next tier is offered. A board, like every part, is bought with the machine on or off. While the board is burnt the same tier is also offered as a replacement. `offers()` in `economy.ts` lists devices plus the next board tier for a board. **`purchase` validates against the "plan"**: the installed board with every better inventory item applied (`plannedBoard()` in `game.ts`), so you can buy `psu1` and then `cpu2` before installing either, and you are not offered what you already own. Only higher tiers are offered, plus a same-tier replacement of a burnt part. The bought item goes to the inventory (`inventory` in the snapshot); installing it is a separate action (`install`), swapping over the old part, which returns to the inventory. A board (`upgradeBoard` in `src/features/board/sim`) carries every installed device over with the same instance ids, clocks and burnt flags (cables stay connected, a plain ATX PSU moves to the ATX+ connector on Mainstream and up); `board2` is what unlocks `psu2` (250 W) and the M.2 slot. The tier ladder is in [`VRM.md`](VRM.md). The clock setting is free via `setCpuClock`; a new part starts at its base clock. Example refusal: `cpu2` needs 41 W of rated load, so a bigger PSU must be in the plan first.

### Selling

A spare in the inventory can be sold (`sell(invId)`, message `sell`): the player gets `SELL_RATE` (80%) of its list price, rounded down, so 20% is lost (`sellValue` in `economy.ts`; `InventorySnap.sellPrice`). The starter crate's free parts count as the $10 spare floor (they sell for $8), the same price the shop asks for them. Only inventory items: an installed part must be uninstalled first. The part a queued swap is waiting to fit is refused. The sandbox has no money, so selling is refused there. In the UI: select a tile, press its Sell button.

### Selling a whole machine

The message `sellWhole {rack?, keep}` sells the machine that it names, or a rack with its servers (`sim/whole.ts`).

- **Two ways**: with all that is in it, or without its parts (`keep`): they go to Parts then. The shop pays `SELL_RATE` of each price. A chassis has its own low price (`CHASSIS_PRICE`, a placeholder). The frame of the first half rack brings nothing, as it came at the price for new customers.
- **On or off**: a machine that runs goes off by itself. Its jobs go back to the clients, who send them again to the machines that stay (`worker/game/site/leave.ts`).
- **What stays**: the first PC, the host of the load balancer, and a machine with client files under contract. The window says why.
- **Undo**: the same deal as for a part (`sim/deals.ts`). Each step out gives the step back, so the machine returns with its place, cords, port table and jobs.

The window is `ui/whole/SellWindow.tsx`. It opens from the foot of the Machine drawer, the bar of the places and the tile in Parts. `ui/whole/WholeNews.tsx` is the line with Undo.

### A copy of a machine

The message `copyMachine` buys and builds one more machine like the one that it names, and starts it (`sim/oneMore.ts`, on `sim/copyMachine.ts`). `planCopy` (`sim/copyPlan.ts`, pure) says what it takes, and the sim and the page both read it, so the price on the screen is the price that is paid.

- **What it buys**: for a PC each part that does not lie in Parts, and the delivery, as for any new PC; it goes to the first free place that takes its case. For a server the bare one with the same chassis (never a rack), then each part that does not come with it and does not lie in Parts.
- **What goes back**: the parts of a server's kit that the copy has no use for (`back`). The shop takes them for what "Sell" gives (`sellValue`), so nothing of the kit stays in Parts. The price on the screen has this taken off, and no more money than that price is needed.
- **What it copies**: the case, the board, each part in the same slot, the drive sets and spare bays, the OS on the same drive with its spool settings, the clocks and the cables. It copies no data, no wear and no port of the router.
- **When not**: no place or no such machine for sale, then a level lock, then too little money, in this order. Nothing is bought in part.
- **After it**: the copy is in view and works. It stays off when its case has no place in the room or its circuit is full; the news says why. A name of the player's own counts on ("Web box 2").
- **Its clients**: while the router shares, it gets its part by itself. In a split by hand it joins each group of the original with a load balancer; without one the player decides: the news has a way to the Traffic window. When the router has no free jack for it, the news sells the small switch first (`ui/whole/dealWords.ts`).
- **Undo**: the copy goes back with all that it brought, and the parts that it took from Parts lie there again (`sim/watchBuy.ts`). A bare PC, server or rack from the shop goes back in the same way. Not once the player has changed its parts.

"One more $..." in the foot of the Machine drawer buys it with one press, and the drawer stays for the next one (`ui/copy/CopyFootButton.tsx`). It shows once the machine in view starts and the shop sells one more of its kind at this level (`canCopy`). The small button beside it opens the window with the parts (`ui/copy/CopyWindow.tsx`).

## The power bill

Code: `src/features/economy/sim/bill.ts` (`billTick`, called first in `advanceBaseTick`); UI: `src/features/economy/ui/progress/PowerBill.tsx`, `billChip` in `src/core/ui/logic.ts`. Owner decisions (T127): a **flat rate**, **periodic and auto-paid**, an unpaid bill **cuts the wall**, the HUD shows **a line plus a detail popover**.

- **Rate**: `EconomyConfig.powerRatePerWh` dollars per Wh of `Snapshot.energy.wh` (`CAMPAIGN_POWER_RATE` 0.018, about $0.16 for a 54 W machine per period). The player reads it as **$0.30 per kWh**: the meter runs 60 times as fast as the clock, so a minute counts as an hour (`meterKwh`). The default is **0 = no bill**, which keeps the tests and bots as they were; `host.ts` gives a new or loaded campaign the rate. The sandbox never has a bill.
- **What counts**: every machine, and the air conditioner. The small things of the room do not ([`SITE.md`](../site/SITE.md)). A breaker that is off refuses the power button like a cut wall, with its own reason.
- **Issue**: the clock starts at the first tick after the first power-on; every `billPeriodTicks` (600 = 10 game minutes) the energy since the last bill becomes a bill of `Wh x rate`, rounded up to the cent (nothing if the machine drew nothing).
- **Payment**: by itself, every tick, as soon as `money >= unpaid` (no button). A bill the money cannot cover stays as `unpaid` and the next bills add to it.
- **Unpaid**: `billGraceTicks` (120) after the first unpaid bill the wall is cut (`powerCut`): a powered machine is hard-powered-off (like the power button), and the power button refuses with the reason (`Snapshot.noPowerReason`). The moment the money covers the debt it is paid and the wall comes back; the machine stays off until the player presses power. **Known risk**: a cut machine earns nothing, so a player at $0 can only recover by selling spares (`sell`); a bill is under a dollar for a PC, so this is rare.
- **Snapshot**: `bill` (`BillSnap`: rate, period, `nextTick`, `accruedWh` / `accruedCost` since the last bill, `unpaid`, `cutTick`, `cut`, `last`, `paidTotal`), null when there is no bill. Log events of kind `bill`.
- **HUD**: a chip beside reputation: `$cost mm:ss` (running cost and time to the next bill), amber `$N due, cut in ...` while unpaid, red `CUT $N` when cut; click for the popover (rate, draw now, Wh and cost since the last bill, next and last bill, total paid).
- **Save**: the optional `bill` block (`SavedBill` in `saveTypes.ts`, additive, no version bump) carries the meter (`wh`), the billed energy, the due tick, the unpaid amount and since when, the cut flag, the total paid and the last bill. A save without it starts a fresh meter and a new clock.

## Sandbox

`new Game({ sandbox: true })` is the same game with the money and the tutorial changed: money is the constant `SANDBOX_MONEY` (1e9, shown as infinity), every purchase is free, every part and board tier can be bought directly, and five tools (spawn a key, clear the tray, repair everything, set reputation, set the rules level) work. Levels are ignored for unlocks and the rules level is pinned at 8. The physics, the power-off rule and the later OS tiers are unchanged. Speed 64x is allowed only here. Full list, starts and saves: [`SANDBOX.md`](SANDBOX.md).

## Storage and the OS

Storage drives and OS tiers are purchasable items too (`hdd0`, `ssd1`, `nvme2`, `os1`, `os2`, `os3`; `os4` is a locked "later" entry). They are not "one per machine" upgrades: `purchase` validates a drive against the free slots of its type in the plan (installed plus inventory, including a `board1` in the inventory for the M.2 slot) and an OS against owning a drive and enough planned RAM. With an OS installed jobs are ingested from keys into a queue and the machine does not reboot between jobs; payout and reputation happen when the flashed key is removed (the same `payout()` formula, turnaround = arrival to that removal), and keys the OS holds count toward the "oldest waiting" age that drives reputation. Everything is in [`OS.md`](OS.md). New `EconomyConfig` fields: `usbEnumTicks` 3, `usbFlashTicks` 2 (USB latency under an OS; 0 without).

## The network (summary; full text in [`NETWORK.md`](NETWORK.md) "Built")

`Game` has a second work source, `NetworkSource` (`src/features/network/sim/source.ts`), the offer list behind the same `WorkSource` interface. Once the link has been up (`networkLinked`, sticky, saved) arrivals become offers and the tray stops (`usbFallbackTicks` 300, `usbFallbackMul` 1/3 bring keys back after a long dead link). The OS downloads an offer in the background (`jobSizes`, `bandwidth()`), spools it on the drive, runs it as ever and uploads the result; payout, reputation and client base apply at **delivery** (upload end). New calls: `connectCable("lan", port?)` (also while powered), `uninstall("router")`, `install(routerInvId, "router")`, `purchase` of `nic1..3` / `router1..4` / `isp1..5` (a plan applies at once). `declineKey` accepts offers and spooled jobs not started. Snapshot: `net` (see NETWORK.md), `os.spool`, `os.queue[].persisted`, key stages `offer | downloading | spooled | uploading`. A second memory stick of the best tier is offered while a DIMM slot is free.

## Snapshot (`Snapshot`)

Assembly and key fields are listed in ASSEMBLY.md. The economy fields: `money, cycle` (total CPU cycles), `baseTick, queueLength` (keys in the tray), `queueCap, request` (the plugged key's job: `{id, template, arrivalTick, deadlineTick, payoutEstimate, engineCycle, attempts}` or null), `boardTier`, `board` (tier name, burnt, features, slots, VRM state, heatsink: see VRM.md), `pipe` (pipeline stages while powered), `display` (the monitor text), `counters` (engine view counters by name since power-on), `completed, errors, dropped, lastCompleted` (`{id, template, payout, turnaround, execTicks, late, attempts, completedAt}`; `execTicks` = plug to result, `completedAt` = removal tick), `avgTurnaround, reputation, demandRate`, `devices[]` (installed parts), `power` (`totalW, budgetW, psuFactor, off, tripped`), `cpuClock` (`{value, min, max}`), `purchases[]` (`id, name, kind, price, affordable, blocked?, locked?: {level, name}`), `energy` (`wallW, wh`) and `bill` (see "The power bill").

## Pacing: ticks versus seconds

The host runs 4 base ticks per real second at 1x (`advance` in `src/worker/host.ts`; `speedLabel` shows `s/4 x`). One base tick is therefore 0.25 s at 1x, not 1 s.

The CPU domain runs `cpuCyclesPerClock` = **36** engine cycles per spec clock unit per base tick (`syncRates`; the display domain too). The starting CPU therefore does 36 cycles per tick, `cpu1` (clock 2) 72, `cpu2` (clock 3) 108. It was 4 when a job was a 22-instruction program; now every job also pays for the boot ROM (about 320 instructions for a small job, 5 cycles each on the unpipelined CPU), so the factor was raised until the first complete job (power-on, POST, plug, load, run, write, remove) takes 45-48 **ticks**.

**Open:** the 45-48 figure was set when one tick was treated as one second. At 1x that job now takes about 11-12 real seconds, not 45-48. Tick-based numbers in this file (the tick counts, `billPeriodTicks` 600, `rampTicks`, the 60-tick target turnaround) are unchanged. The power rate (`CAMPAIGN_POWER_RATE`, "one game tick counts as one second") and the job timing need an owner decision on the intended real-time pace.

Measured at 1x on the starting machine (`game.test.ts`, 30 seeds, bot with 2 s reaction per manual step): power-on to the first payout **45-48 s**, first payout about **$5.50** (a `cli.log` job: 22 ticks at $0.20, the full speed bonus). A new campaign starts with $600, so the first parts do not wait for the pay. Plugging the key to its result: `cli.log` 35 s, `cli.scan` (scale 4) 182 s.

## CPU vs RAM

The starting traffic (`LEVELS[0].mix`) is `cli` only (log/calc/checksum). `cli.scan` scale 4 comes at level 5. **Onboarding ramp:** scan has `rampTicks: 300`, its weight rises linearly from 0 over 300 ticks (`jobMix` takes the tick). Scan walks a RAM table with a 64 or 128 byte stride, so **every load misses** the data cache: its time is mostly RAM latency. Log/calc/checksum have no cacheable loads, so RAM does nothing for them. The boot ROM touches no RAM through the cache (its copies are device loads and write-through stores), so boot time is pure CPU.

RAM specs: `ram0` latency 200 (RAM ticks; doubled from 100 when the boot made jobs CPU-heavier, so RAM stays a real choice), `ram1` 12 at twice the RAM clock, `ram2` 4. The miss penalty is `ceil(latency * cpuClock / ramClock)`: a fast CPU on slow RAM waits twice as many cycles per miss (`cpu1` on `ram0`: 400 cycles), so a faster CPU alone barely helps scan.

Measured time from plugging the key to its result (seconds, nothing else running):

| job                | base | +cpu1 | +ram1 | +cpu1+ram1 |
| ------------------ | ---- | ----- | ----- | ---------- |
| `cli.log`          | 35   | 7     | 35    | 7          |
| `cli.scan` scale 4 | 182  | 105   | 95    | 19         |

CPU is the big win for log (and shortens the boot of every job), RAM is the big win for scan, and scan needs both to really fly. Which first purchase pays more over time depends on the mix (`tradeoff.test.ts`, 800 ticks, mean of 6 seeds, bot player with 2 s reaction per manual step, income = money earned, without the $600 start money; the bot installs what it buys with a power cycle):

| mix                            | nothing | cpu1 only ($200) | ram1 only ($30) | both |
| ------------------------------ | ------- | ---------------- | --------------- | ---- |
| log only                       | $179    | $345             | $186            | $371 |
| starting (`cli` until level 5) | $165    | $229             | $172            | $323 |
| scan heavy (80% scan, no ramp) | $56     | $88              | $138            | $413 |

The start money pays for both parts at once, so their order does not matter. Log-heavy traffic and the starting mix: the CPU is the better single part, and the tutorial and NEXT name it. Scan-heavy: the RAM is better. The two together beat each one alone.

### While the next CPU waits

The next CPU is often locked by the level, or too dear. Some other parts earn clearly more at once, and NEXT names them in this order (`SIDES` in `partNext.ts`):

| part                           | income              | when                                   |
| ------------------------------ | ------------------- | -------------------------------------- |
| `ram1` for `ram0`, with `cpu1` | +40%                | levels 1 to 4                          |
| `ssd1` for `hdd0`              | +21% to +78%        | levels 4 and 5                         |
| `cache1`                       | +19% to +37%        | with `cpu1`; +5% to +8% with `cpu2`    |
| `nvme2` for `ssd1`             | +7% to +9%          | levels 7 to 9, and +9% to +14% clients |
| `os2`                          | none alone, or less | it wakes the second core of `cpu2d`    |

A CPU can also need a better board first: the used `cpu3u` loads the regulator of `board1` to 139%, and the PC then crashes all the time. NEXT names the board (or the supply) before such a part.

A bot that does only what NEXT says (2 s reaction, 1x speed, seeds 1 to 4, 60 minutes at most) comes to these levels, in minutes:

| start       | rule   | level 5      | 6            | 7            | 8            | 9            | 10           |
| ----------- | ------ | ------------ | ------------ | ------------ | ------------ | ------------ | ------------ |
| tutorial    | before | 12.4 to 12.8 | 24.0 to 26.5 | never        | never        | never        | never        |
| tutorial    | now    | 11.6 to 12.2 | 19.2 to 23.6 | 23.6 to 31.7 | 30.8 to 37.9 | 38.5 to 44.6 | 46.4 to 51.5 |
| "I know it" | before | 1.1 to 1.6   | 3.3 to 5.2   | 7.9 to 11.5  | 16.3 to 22.2 | 29.0 to 35.2 | 43.9 to 48.5 |
| "I know it" | now    | 1.1 to 1.6   | 4.8 to 6.3   | 11.8 to 14.7 | 20.1 to 22.1 | 25.8 to 28.8 | 34.1 to 38.7 |

The second start is up to 7 minutes later at level 7, because it pays for the network there, and 5 to 14 minutes earlier at level 10.

## Overclock and heat

`setCpuClock` raises throughput until the stock cooler cannot keep up: on `cpu2` + `psu1` + stock cooler, clock 3 (base) settles ~75 C with light throttling and is the best performer; clock 4.5 runs hot, makes errors (each one reboots the machine and restarts the job) and burns the CPU within about 100 ticks, after which the machine sits in phase `error` until the player powers off and swaps the CPU (tested). The throttle only trims 20%, so the machine can settle at the unstable edge on a moderate overclock and errors are then rare; the idle phases (the cold-boot wait, halted) cool the CPU, so heat is less severe than when it was always busy; the thermal tests set `coldBootTicks: 0` to keep the CPU busy.
