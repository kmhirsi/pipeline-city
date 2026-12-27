# Server processors: many cores, two sockets

Status: built, for the server of [`docs/SERVER_RACK.md`](../../../docs/SERVER_RACK.md). The shared cache, the coherence rule and the threads are the PC's ([`MULTICORE.md`](MULTICORE.md)); the kernels are in [`OS.md`](../os/OS.md); the die is in [`DIE.md`](DIE.md) "A server processor".

## The processors (`src/features/board/sim/serverCpuSpecs.ts`)

| Part    | Name    | Cores | Threads | Clock (base, top) | Shared cache | Idle, load  | Price    | Level |
| ------- | ------- | ----- | ------- | ----------------- | ------------ | ----------- | -------- | ----- |
| `cpus1` | Tiny-S4 | 4     | 8       | 2.5, 3            | 128 lines    | 20 W, 95 W  | $72,000  | 14    |
| `cpus2` | Tiny-S6 | 6     | 12      | 2.5, 3            | 256 lines    | 26 W, 130 W | $108,000 | 15    |
| `cpus3` | Tiny-S8 | 8     | 16      | 2.5, 3            | 256 lines    | 32 W, 165 W | $144,000 | 16    |

- **The same clock for all three.** Before, the larger ones were slower (2.4 and 2.2). Short jobs wait for the kernel, which runs on one core, so the dearest part lost to the cheapest one on them. Real processors of one family reach the same clock while few of their cores work.
- A server also has a steady rate that grows with its cores ([`SERVER_RACK.md`](../../../docs/SERVER_RACK.md) "A server's steady rate").
- The cores are the in-order cores of `cpu5s`: small, and two threads take turns on a miss.
- Each has four memory channels and takes error-corrected sticks only.
- For comparison: `cpu5s` takes 95 W and `cpu5h` 115 W.

## Two processors (`src/features/board/sim/sockets.ts`)

`socketCpus(board)` gives the processors that run together: the first that works, and the second when it is the same model. Another model in the second socket stays off. A server runs with one.

- **Numbers.** The hardware cores of both sockets are in one row, the first processor's before the second's. The logical cores are the first thread of every hardware core, then the second thread of every one. A kernel that uses the first few cores thus uses different hardware cores.
- **The limit is 32 logical cores** (two processors of eight cores with two threads). One interrupt mask holds them (`MANY_CORES`).

## Near and far memory (`src/features/memory/sim/socketMem.ts`, `socketLink.ts`)

Each socket has a memory system of its own (`SocketMem`): a shared cache with one port, and its sticks. The machine gives each core the memory system of its socket.

- **Home.** An address has one home, the socket whose sticks hold it. Blocks of 16K (`HOME_SHIFT`) go to the sockets in turn. The kernel gives memory in blocks of this size, so a block is near or far as a whole. If only one socket has sticks, it is the home of every address.
- **Near** memory costs what it costs on a PC.
- **Far** memory adds the link (`SocketLink`): the wait for its turn, and the way there and back. Without a queue it takes about 1.7 times as long as near memory. The link carries one line at a time and is busy for two cycles with each.
- **The cache of the socket that asks keeps the line**, near or far.
- **Coherence.** RAM is written through, so the data is always right and the rule is about time only. A store drops the line from the other cores of its socket, as on a PC, and from the shared cache and the cores of the other socket. The order goes over the link and nobody waits for it. The next load over there is a miss.
- **What the simulator does not have:** a directory, dirty lines, and a limit on the orders to drop.

`Ev.Link` in the engine's log and `Snapshot.cores.sockets` (homes, lines, drops) tell the renderer what crossed.

**Near memory for a program.** The kernel does not choose it. A program's memory comes from both sockets and its threads run on both, so half of its misses are far. Tried: with a link that costs nothing, two `cpus3` finish 0 to 3% more jobs, which is the luck of a seed. So a kernel that places memory near its program has nothing to win with today's jobs.

## The operating systems

| OS   | On a server                                                                       |
| ---- | --------------------------------------------------------------------------------- |
| OS 1 | One program, on one core                                                          |
| OS 2 | Two programs, on two cores                                                        |
| OS 3 | Two programs for each logical core, up to 32 (`cpus1` alone: 8)                   |
| OS 4 | The same, and programs with several threads; a program goes back to its last core |

OS 3 and 4 have images of their own for a server (`kernelSource({ wide })`, `Places.many`): longer tables, and queues in place of walks (`kernel/many.ts`). The PC's images are the same as before, byte for byte.

- **Queues.** The jobs that can start and the results to send are in two rings. A third table finds the slot of a network job by its key.
- **The queue on the drive** is as long as on a PC (12 jobs with OS 3, 16 with OS 4), unless the OS menu asks for another number. It had eight places more than there are programs: the jobs only waited longer there, and paid less. A `ssd1` holds four jobs beside OS 3: enough for `cpus1`, but `cpus3` does a quarter less than with a larger drive.
- **Threads count as programs.** All the threads of the jobs that run together stay within the program slots. A job of several threads also starts only when the machine has a logical core for each of them (`OS_HEADER.THREAD_SLOTS`). So on `cpus1` a job of 8 threads runs alone, as on a PC, and on `cpus3` two run together. Four on 16 logical cores took more than 1,200 ticks each. Two of them on 8 logical cores wait at their barriers for threads that have no core: before this rule they did not end in 3,000 ticks, and now each takes about 330.
- **The slice.** At the end of a slice a program goes on if a core is idle or another core holds the big lock. With more than 16 busy cores the switch at each slice held the lock 93% of the time.
- **The console.** A server has no monitor cable, and its programs still write to the display device (`Game.consoleLive`).

**Limits.** The kernel's work (start a job, send a result) runs in one context at a time, about 560 to 1000 cycles a job. Today's jobs keep about 8 to 10 cores busy with it. The kernel manages 1 MiB of memory: 32 programs that each want much of it wait for each other. The resident kernel of OS 4 has no bytes left, so a new feature needs room first.

## What a server processor earns

The table is in [`SERVER_RACK.md`](../../../docs/SERVER_RACK.md) "A server's steady rate": jobs a minute with a full queue, for each kind of client and for the mix.

- **Dearer is better, for each kind of client.** With the mix `cpus2` does 1.4 times the work of `cpus1`, `cpus3` 1.9 times, and two `cpus3` 3 times.
- **Most cores rest with short jobs.** The kernel starts them one by one, so about two programs run at once and 40 to 80 % of the cores are free. The steady rate makes up for it. Long jobs (`hpc`) and jobs that wait for memory use the cores themselves.

## What it costs to simulate

- Busy, 0.9 to 2.5 ms a tick for every one of these machines, as for `cpu5s` (1.0 to 1.3) and `cpu5h` (1.0 to 3.3), on a shared computer. A parked core costs next to nothing, so the cost follows the work and not the number of cores.
- All cores busy, for one CPU cycle: 0.25 µs with one core, 1.2 with 4 cores and 8 threads, 2.4 with 8 and 16, 4.9 with 16 and 32. A tick is about 1,000 cycles, so the worst case of two `cpus3` is about 5 ms a tick. At 64x (64 ticks a second) that is a third of one computer core. No mix of jobs came near it, because the kernel's one context keeps 8 to 10 cores busy.
- So the cost does not set the limit of 32 logical cores: the interrupt mask and the kernel do.
- Idle and out of view, 0.3 to 0.4 ms a tick (1.1 to 1.3 in view): the idle loop is counted (`core/sim/spin.ts`), for both sockets.

## What an OS for servers could add (for the owner to decide)

OS 4 already isolates programs, shares the cores and kills a job that hangs, so a hypervisor would only cost cycles: every job is a small program and no client asks for a machine of their own. What a server lacks is **work without a stop**. Today a new OS, a new part or a crash means a reboot, and each job on the machine is lost. An OS 5 should let the player see three things. (1) **Restart of a service:** when a part of the kernel or a driver fails, only that part starts again, and the jobs go on. (2) **A rolling update:** the server stops taking jobs, ends the ones it has while the other servers take the offers, updates, and comes back. This gives a reason to own two servers. (3) **More kernel at once:** one kernel context for each socket and a lock for each queue in place of the big one. This removes the limit above, so that the second processor pays with short jobs too. The third is the one that earns money by itself. It is a large change of the kernel, and it needs more room than the resident image has.
