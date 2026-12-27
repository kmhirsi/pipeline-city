# The helper slot

One slot beside the CPU, on the Basic and the Mainstream board (`helper0`). It takes one of two modules, so the player chooses. Both unlock at level 5 and cost $260.

| part                      | what it does                                             | who it is for                                                                   |
| ------------------------- | -------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `cache1` Cache module 32K | keeps copies of the lines that the CPU read from the RAM | memory jobs (scan, index, pointer chase, hash table), most of all with old RAM  |
| `fpu1` Maths coprocessor  | adds, multiplies and divides numbers with a fraction     | calculation jobs (loan plan, curve plot, orbit); it does nothing for other jobs |

Real PCs had both: the "cache on a stick" of the 1990s and the x87 chip of the 1980s. The Enthusiast board has no slot: by then the CPU has its own L2 cache.

## How it works

**The cache** (`sim/modcache.ts`). 2,048 lines of 16 bytes, 2 ways, the line used longest ago goes out. `MemSystem.ramCost` (memory/sim/memsys.ts) asks it on each miss of the CPU's own caches. A hit costs `latency` (1 tick of a CPU at clock 1); a miss costs what the DRAM costs, and the line stays in the module. It writes through: a store goes to the RAM as before, and the module keeps the word (a valid bit for each word), so a later read of a word that the CPU wrote is a hit. It holds tags and valid bits only; the data always comes from the RAM, so it can never give a wrong value.

**The coprocessor** (`sim/fpu.ts`). A device on the bus at `FPU_BASE` (`core/sim/memmapHelper.ts`): a stack of eight 32-bit numbers and one unit. A program pushes two numbers, writes a command and pops the answer. An add takes 6 CPU cycles, a multiply 8, a division 24. The CPU goes on while the unit works; if it touches the chip too early, the bus holds it (`Bus.stallCycles`). Each address space has its own stack, so two programs that take turns do not mix their numbers. Too many or too few numbers set the error bit.

**The programs** (`jobs/sim/gen/softfloat.ts`, `floatcode.ts`, `tasks.maths.ts`). The CPU knows whole numbers only. Each calculation job looks at the chip's status register first: with a chip it uses it, without one it calls routines that do the same sum with whole numbers (40 to 300 instructions). Both ways give the same bits: the tests compare them. The pay comes from the reference run without a chip, so the chip gives more jobs a minute, not more pay for each.

**Power and heat.** 1 W idle; 4 W (cache) and 6 W (coprocessor) at full load, in step with the accesses or the busy cycles since the last look (`takeBusy`, `takeLoad`). Each heats as other parts do.

**Taken out.** With no module a read of the chip gives 0, so a program that starts then uses the routines.

## The proof

`sim/choice.test.ts` runs a fixed list of jobs on one machine. Each module is over 15% faster at its own work and gives almost nothing at the other's. Measured in the whole game (6,000 ticks, 5 seeds, the same arrivals, 2026-12-27):

| machine             | empty slot       | cache module            | maths coprocessor       |
| ------------------- | ---------------- | ----------------------- | ----------------------- |
| level 5, cpu1, DDR3 | $67.4k, 107 jobs | $85.6k (+27%), 114 jobs | $97.8k (+45%), 116 jobs |
| level 7, cpu2, DDR3 | $204.8k          | $240.5k (+17%)          | $224.8k (+10%)          |
| level 7, cpu2, DDR4 | $220.6k          | $242.9k (+10%)          | $249.2k (+13%)          |

Ticks for one job at level 5 (empty slot, then the module): index 69 to 55 and scan 29 to 25 with the cache; loan plan 78 to 29 and curve plot 110 to 37 with the coprocessor. So the coprocessor leads first, the cache leads with a faster CPU on old RAM, and a player who buys DDR4 needs the cache less.

## The parts

`render/helpergeo.ts` places all of it, in the board's units (23 a millimetre); the 3D model, the dies, the copper and the hover ids read the same numbers.

- **The slot** (`layout/pins.ts`, `three/helper3d.ts` `helperSocket`): a flat 2-row connector and two posts, west of the CPU, under the CPU fan's header. The module rect is clear of every cooler and fan (the fit test in `board/render/three`), so it goes in and comes out with the cooler on.
- **A module**: 22.8 x 24 mm, flat over the board on the connector. The cache has four data chips and a small tag chip; the coprocessor has one square ceramic chip with a gold lid.
- **The copper** (`wiring/ioBuses.ts` `helperBus`): eight lanes from the CPU's west edge. A hit lights these lanes only; a miss lights them and the RAM's.

## What you see

`render/helperview.ts` draws the dies over the 3D chips (`DEVICE_LOD.helper`); `helperStills` are the still pictures where no live view runs (Build my PC, the gallery).

1. **From afar**: the board with its chips and the lanes that light up.
2. **Near**: the lids open. Packets run on the module's own copper: address to the tag chip, data to and from the data chips.
3. **Nearer**: the die's blocks with their names. Tag chip: the address splits into tag, set and word; both ways are compared; the way used longest ago goes out. Data chips: a dot for each line in use. Coprocessor: the stack, the unpack, align, add, multiply, divide and round steps with the real digits of the sum that runs.

An access takes a few cycles, far less than a picture, so `render/replay.ts` plays the newest one in slow motion. The numbers are the simulation's own.

Overlays: Performance shows how much the cache module found, or the sums a second and how long the CPU waited (`board/render/perf/helperReading.ts`). Power and Airflow show it as other small parts.
