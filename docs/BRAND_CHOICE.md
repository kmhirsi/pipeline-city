# Brand choice: more than one maker (a proposal)

Status: a study, a design and a mock. The game has none of these parts. To see the mock: `VITE_BRAND_MOCK=1 npm run dev`, then the shop. Without that switch, nothing changes.

**Answer.** The game has enough parts and enough looks, but it does not have enough choice. Each kind of part has one maker, so a brand is a look. Three new makers with one clear character each, and 10 parts, are enough to repair that. Twelve rivals are not necessary.

## 1. The study

Each cell is the number of parts on sale at that level. `7/3` means: 7 on sale, 3 of them a real choice. A plain number means one ladder: the best part that you can pay for is the correct one.

A "real choice" is a part that no other part on sale beats in all its numbers (price and small differences in power do not count).

| Level         |   1 |   2 |   3 |   4 |   5 |   6 |   7 |   8 |   9 |  10 |   11 |   12 |   13 |   14 |   15 |   16 |   17 |   18 |
| ------------- | --: | --: | --: | --: | --: | --: | --: | --: | --: | --: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Processor     |   2 |   2 |   2 |   2 |   3 |   3 |   3 |   4 | 7/3 | 7/3 | 11/5 | 11/5 | 13/4 | 15/3 | 16/3 | 16/3 | 16/3 | 16/3 |
| Helper module |   0 |   0 |   0 |   0 | 2/2 | 2/2 | 2/2 | 2/2 | 2/2 | 2/2 |  2/2 |  2/2 |  2/2 |  2/2 |  2/2 |  2/2 |  2/2 |  2/2 |
| Drive         |   0 |   1 | 2/2 | 2/2 | 2/2 | 2/2 |   3 |   3 |   3 |   3 |    3 |    3 |    3 |    3 |    3 |  4/2 |  4/2 |  4/2 |
| Memory        |   2 |   2 |   3 |   3 |   4 |   4 |   4 |   4 |   5 |   5 |    6 |    6 |    7 |    7 |    7 |    7 |    7 |    7 |
| Cooler        |   2 |   2 |   2 |   2 |   2 |   3 |   3 |   3 |   3 |   3 |    3 |    3 |    3 |    3 |    3 |    3 |    3 |    3 |
| Radiator      |   0 |   0 |   0 |   0 |   0 |   1 |   2 |   2 |   2 |   2 |    3 |    3 |    3 |    3 |    3 |    3 |    3 |    3 |
| Fan           |   2 |   2 |   2 |   2 |   2 |   2 |   5 |   5 |   7 |   7 |    7 |    7 |    7 |    7 |    7 |    7 |    7 |    7 |
| Two VRM sinks |   1 |   3 |   3 |   3 |   4 |   4 |   6 |   6 |   6 |   6 |    6 |    6 |    6 |    6 |    6 |    6 |    6 |    6 |
| Power supply  |   2 |   2 |   2 |   2 |   2 |   3 |   3 |   3 |   3 |   4 |    4 |    4 |    4 |    4 |    5 |    5 |    5 |    5 |
| Motherboard   |   1 |   2 |   2 |   2 |   2 |   3 |   3 |   3 |   4 |   4 |    4 |    4 |    4 |    4 |    4 |    4 |    4 |    4 |
| Case          |   1 |   2 |   2 |   2 |   2 |   3 |   3 |   3 |   4 |   4 |    4 |    4 |    4 |    4 |    4 |    4 |    4 |    4 |
| Graphics card |   0 |   0 |   0 |   0 |   0 |   0 |   0 |   0 |   0 |   1 |    1 |    1 |    1 |    2 |    2 |    3 |    3 |    3 |
| AI card       |   0 |   0 |   0 |   0 |   0 |   0 |   0 |   0 |   0 |   0 |    0 |    1 |    1 |    1 |    1 |    2 |    2 |    2 |
| Network card  |   0 |   0 |   0 |   0 |   0 |   0 |   1 |   1 |   1 |   1 |    2 |    2 |    2 |    2 |    2 |    2 |    3 |    3 |
| Router        |   0 |   0 |   0 |   1 |   1 |   1 |   2 |   2 |   2 |   2 |    3 |    3 |    3 |    3 |    3 |    3 |    4 |    4 |
| Secure module |   0 |   0 |   0 |   0 |   0 |   0 |   0 |   0 |   1 |   1 |    1 |    1 |    2 |    2 |    2 |    2 |    2 |    2 |

The parts of a server start at level 14.

| Level               |  14 |  15 |  16 |  17 |  18 |
| ------------------- | --: | --: | --: | --: | --: |
| Processor           |   1 |   2 | 3/2 | 3/2 | 3/2 |
| Drive               |   0 | 2/2 | 3/3 | 3/3 | 3/3 |
| Memory              |   0 |   1 |   1 |   2 |   3 |
| Heatsink            |   1 |   2 |   2 |   2 |   3 |
| Fan                 |   1 |   2 |   2 |   3 |   3 |
| Power supply        |   1 |   2 |   2 |   3 |   3 |
| Server board        |   1 |   1 |   1 |   2 |   2 |
| Graphics, AI (each) |   0 |   0 |   1 |   1 |   2 |
| Network             |   0 |   0 |   1 |   2 |   3 |

**Where the player has nothing to decide:**

| Where                                                              | Why                                                           |
| ------------------------------------------------------------------ | ------------------------------------------------------------- |
| Levels 1 to 8, all but the drive (3 to 6) and the helper (5 on)    | one ladder for each kind; the tutorial needs that up to 4     |
| Cooler, radiator, fan, sinks, supply, board, case, memory, network | one ladder at all levels                                      |
| Graphics and AI cards                                              | more lanes win each time; one new card each 2 to 4 levels     |
| Server fan, supply, heatsink, memory                               | one ladder, in the one machine where parts wear out           |
| Processors at 15 and later                                         | 16 on sale, 3 worth it: the list is long, the choice is short |

## 2. The design

### Three makers, not twelve rivals

A maker with one character over several kinds of part is easy to learn. A rival for each kind gives the player twelve characters to learn, and most of them would be a new paint. The 12 makers of today stay the standard line.

| Maker      | Character      | The player learns                                   | In the simulation                                     | On the model                            |
| ---------- | -------------- | --------------------------------------------------- | ----------------------------------------------------- | --------------------------------------- |
| **suzume** | small and many | "takes more jobs for each watt; each job is longer" | more cores or lanes, low clock, low watts             | satin grey, no light, many small blocks |
| **KAME**   | made to last   | "costs more now, fails less"                        | `life`: 3 of 4 wear events pass it by; no pump        | thick grey metal, one gold plate        |
| **HANABI** | fast and hot   | "quickest at one job; bring power and cooling"      | high clock, few cores, watts and heat over the ladder | black and copper                        |

All 11 neons of the palette have a maker. A maker over several kinds of part lights a metal in place of a neon (gold, copper, or white on grey), so it never looks like the present makers on the same board. This is one new line in the brand rules.

They come one at a time: KAME at level 6, suzume at 9, HANABI at 11. None before 6.

### The 10 parts, in the order to build them

| #   | Part                  | Level |    Price | Against (level, price)             | What differs                                                                      | Why take it                                                |
| --- | --------------------- | ----: | -------: | ---------------------------------- | --------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| 1   | suzume **Flock 4**    |     9 |  $18,000 | Tiny-5F x2 (9, $13,000)            | 4 cores not 2, clock 2.2 not 3, 52 W not 70 W                                     | many small jobs; a weak regulator, supply or cooler        |
| 2   | HANABI **Flare**      |    11 |  $21,000 | Tiny-5F x2 SMT (11, $22,000)       | 1 core not 2, one job 1.8 times as quick, 95 W not 80 W                           | jobs with a short deadline                                 |
| 3   | KAME **Rock tower**   |     6 |   $2,600 | Liquid loop + radiator (6, $3,600) | 1.2 W/°C not 1.8, no pump, no 6 W, no radiator place, its air cools the regulator | about the same temperature with a 50 W processor, for less |
| 4   | KAME **Shell S 256K** |    15 |   $9,500 | Server SATA 192K (15, $6,500)      | 256K not 192K, `life`                                                             | drives wear out most often in a server                     |
| 5   | suzume **Wing 32**    |    15 |  $30,000 | GPU 32 lanes (16, $35,000)         | clock 2 not 4, 75 W not 180 W, no power lead                                      | no lead left, or a full circuit                            |
| 6   | HANABI **Flare S4**   |    17 | $125,000 | Tiny-S8 (16, $120,000)             | 4 fast cores not 8, clock 2.6, 230 W not 165 W                                    | web and database jobs                                      |
| 7   | suzume **Flock S10**  |    16 | $104,000 | Tiny-S8 (16, $120,000)             | 10 small cores, no second threads, clock 1.6, 105 W not 165 W                     | calculation jobs when the room has no power left           |
| 8   | KAME **Anvil 800 W**  |    15 |  $12,500 | Server PSU 1 kW (15, $11,000)      | `life`; 800 W not 1,000 W, loses a little more                                    | a server that you do not want to open                      |
| 9   | KAME **Tide 80**      |    15 |     $900 | 80 mm fast fan (15, $700)          | `life`; air 1.1 not 1.5, 15 W not 28 W                                            | the same; five of them save 65 W                           |
| 10  | HANABI **Burst 32**   |    17 |  $37,000 | GPU 32 lanes (16, $35,000)         | clock 5.5 not 4, 290 W not 180 W, 3 power leads not 2                             | the most graphics work, if you have the 1 kW supply        |

### What each model needs

| Part                | Reuses                                                            | New to see                                                        |
| ------------------- | ----------------------------------------------------------------- | ----------------------------------------------------------------- |
| Flock 4             | the processor package; the die view draws its cores from the spec | four small cores in a line, the grey lid                          |
| Flare               | the same                                                          | one large core, a copper lid                                      |
| Rock tower          | the tower heatsink                                                | two towers with a gap, a gold cap plate, thicker fins             |
| Shell S             | the server drive and its tray                                     | more flash chips than its size needs, a gold line on the tray     |
| Wing 32             | the 32 lane card                                                  | a half-height heatsink with no fan, no power plug, 32 small lanes |
| Flare S4, Flock S10 | the server processor                                              | 4 large or 10 small cores on the die                              |
| Anvil 800 W         | the server supply                                                 | fewer, larger capacitors, a gold handle                           |
| Tide 80             | the server fan                                                    | a wide hub with an open bearing, a gold ring                      |
| Burst 32            | the 32 lane card                                                  | a copper cold plate, three power plugs, two large fans            |

### Only noise: no second maker

| Kind                    | Why not                                                                                                               |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Memory                  | measured: a fast stick with no error correction earned less than the present ladder (secure jobs need the correction) |
| PC drive, long life     | measured: the SATA drive of level 3 lasts about 6 hours of play at 1x, and the player has a better one before that    |
| PC power supply         | it loses nothing and never wears, so two of them can only differ in price                                             |
| AI and network cards    | the processor or the internet line is the limit, so a faster card brings no more                                      |
| Fans, radiators, sinks  | "quiet" changes only the sound today, never a number                                                                  |
| Case, router, plan, TPM | a step, or a key that opens a kind of job                                                                             |
| Motherboard             | a real idea (a large regulator, fewer slots), but the code uses a board's tier as its index. Later                    |

### What the code needs

- `maker` on a part; `MAKER` of the kind stays the default.
- `life` on a part: `nextWorn` (serverWear.ts) picks a part as it does now; for a KAME part, 3 of 4 times the event passes and the wait starts again. A server with KAME drives, fans and supplies then has a worn part about each 6 hours in place of 2 (at 1x).
- A `tier` stays a strength (clients and rules read it). A new part takes the tier of the part that it stands against.
- New ids only, so old saves load, and a game that buys none of these parts plays as before.

### Measured

Whole game runs, 4 seeds, 4,000 ticks, the same machine but for the part. Income in $/min, the mean power of the machine.

| Level | Standard                                                  | suzume Flock 4 | HANABI Flare |
| ----: | --------------------------------------------------------- | -------------- | ------------ |
|     9 | Tiny-5F2: 472, 62 W                                       | 437, 36 W      | not on sale  |
|    10 | Tiny-5F x2: 706, 66 W                                     | 539, 39 W      | not on sale  |
|    14 | Tiny-5F x4 SMT: 1,861, 98 W. Tiny-5F x2 SMT: 1,372, 112 W | 1,482, 76 W    | 1,081, 124 W |

Full of one kind of job, one seed, jobs each minute:

| Jobs              | Standard                                 | suzume               | HANABI              |
| ----------------- | ---------------------------------------- | -------------------- | ------------------- |
| graphics          | 16 lanes 1.3, 218 W. 32 lanes 2.1, 253 W | Wing 32 1.4, 204 W   | Burst 32 2.3, 292 W |
| server, web + db  | Tiny-S6 6.0, 207 W. Tiny-S8 4.2, 197 W   | Flock S10 4.4, 150 W | Flare S4 7.9, 309 W |
| server, calculate | Tiny-S6 3.3, 225 W. Tiny-S8 4.0, 250 W   | Flock S10 4.1, 191 W | Flare S4 4.4, 330 W |

What the numbers say: the characters show, but **Flare is weak at level 14** (it earns as much as the level 13 Tiny-OoO+I, 1,081, and less than a processor with more cores). Its reason must come from clients with a deadline, or its price must go down. Burst 32 is only 10 % better than the card of level 16, for 110 W: build it last. Prices follow the present band (4 to 16 minutes of income). Not measured: the KAME parts of the server, and all of this over a full campaign.

## 3. How the shop lets one choose

| The player asks             | Today                                 | Proposed (in the mock)                                                                       |
| --------------------------- | ------------------------------------- | -------------------------------------------------------------------------------------------- |
| Who makes it?               | only the print on the model           | the maker's mark over its parts with one line of character, and on the part's card           |
| Show me one maker           | no                                    | one button for each maker, only in a category with two or more                               |
| This one or that one?       | bars against the **fitted** part only | Compare on each tile, then two parts back to back, the better number lit                     |
| Does it work in my machine? | a lock or a warning after the pick    | a "Works in my PC" switch; in the comparison: regulator, supply and power leads, in numbers  |
| What is best for my jobs?   | no                                    | "One job", "All at once" and "Work for a watt" for the jobs of this level; tags on the tiles |
| What can I ignore?          | all 16 processors stay in the list    | the parts that yours beats go behind one switch                                              |

The bars of a PC processor today are those of **one core**: Tiny-5F x2, x2 SMT and x4 SMT show the same bars. That hides the largest choice in the game, so "All at once" and the count of cores are the first thing to build, also with no new maker.

Order: 1. cores and "All at once" on the card. 2. Compare. 3. "Works in my PC" and the hidden older parts. 4. The makers' marks and filter, with the first new part.

## 4. The mock

- `src/features/board/sim/brandSpecs.ts`: the 10 made-up parts. `src/features/economy/ui/shop/brandmock/`: the list and the comparison. `src/core/render/brands/{suzume,kame,hanabi}.ts`: the marks.
- The numbers in the comparison are real: the game's own `cpuProfile` on the made-up parts.
- The models are the present ones. The new shapes of section 2 are not modelled.
- The mock writes nothing to the simulation. `life` is not in the code. Buy in the comparison does nothing.
- The names had no hit as a hardware maker in a short web search. That is not a trademark search.
