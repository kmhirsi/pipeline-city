# Server processors: many cores, two sockets

Status: built, for the server of [`docs/SERVER_RACK.md`](../../../docs/SERVER_RACK.md). The shared cache, the coherence rule and the threads are the PC's ([`MULTICORE.md`](MULTICORE.md)); the kernels are in [`OS.md`](../os/OS.md); the die is in [`DIE.md`](DIE.md) "A server processor".

## The processors (`src/features/board/sim/serverCpuSpecs.ts`)

| Part    | Name    | Cores | Threads | Clock (base, top) | Shared cache | Idle, load  | Price    | Level |
| ------- | ------- | ----- | ------- | ----------------- | ------------ | ----------- | -------- | ----- |
| `cpus1` | Tiny-S4 | 4     | 8       | 2.5, 3            | 128 lines    | 20 W, 95 W  | $60,000  | 14    |
| `cpus2` | Tiny-S6 | 6     | 12      | 2.4, 2.8          | 256 lines    | 26 W, 130 W | $84,000  | 15    |
| `cpus3` | Tiny-S8 | 8     | 16      | 2.2, 2.6          | 256 lines    | 32 W, 165 W | $120,000 | 16    |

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
- **The queue on the drive** has eight places more than there are programs (`autoQueueSlots`), unless the OS menu asks for another number.
- **Threads count as programs.** All the threads of the jobs that run together stay within the program slots. So on `cpus1` a job of 8 threads runs alone, as on a PC. Two of them on 8 logical cores wait at their barriers for threads that have no core: before this rule they did not end in 3,000 ticks, and now each takes about 330.
- **The slice.** At the end of a slice a program goes on if a core is idle or another core holds the big lock. With more than 16 busy cores the switch at each slice held the lock 93% of the time.
- **The console.** A server has no monitor cable, and its programs still write to the display device (`Game.consoleLive`).

**Limits.** The kernel's work (start a job, send a result) runs in one context at a time, about 560 to 1000 cycles a job. Today's jobs keep about 8 to 10 cores busy with it. The kernel manages 1 MiB of memory: 32 programs that each want much of it wait for each other. The resident kernel of OS 4 has 8 bytes left, so a new feature needs room first.

## What a server processor earns

Measured at level 14 parts and OS 4, with a player who answers each offer that fits. The processors stood on a PC's harness with enough cooling, so heat is not in the numbers.

**One kind of client at a time**, more offers than any machine can take. Jobs a minute at speed 1x (1,500 ticks, one seed):

| Kind            | `cpu5s` | `cpu5h` | `cpus1` | `cpus2` | `cpus3` | two `cpus1` | two `cpus3` |
| --------------- | ------: | ------: | ------: | ------: | ------: | ----------: | ----------: |
| `cli.log`       |      44 |      39 |      45 |      42 |      39 |          44 |          38 |
| `cli.loan`      |      37 |      33 |      41 |      40 |      36 |             |          36 |
| `cli.scan` 4    |      30 |      28 |      29 |      30 |      28 |             |          28 |
| `cli.sort` 14   |      26 |      23 |      18 |      35 |      32 |          36 |          32 |
| `db.index`      |       9 |       7 |      15 |      16 |      26 |          28 |          26 |
| `web.page` 2    |      40 |      34 |      44 |      43 |      38 |             |          38 |
| `secure.sign`   |      40 |      33 |      45 |      44 |      40 |             |          40 |
| `gpu.render`    |     3.7 |     3.7 |     2.9 |     3.0 |     2.9 |             |         2.9 |
| `npu.infer` 4   |      28 |      28 |      28 |      28 |      27 |             |          27 |
| `hpc.reduce` 8  |      11 |      11 |      11 |      11 |      11 |             |          11 |
| `hpc.matmul` 14 |       9 |       6 |       5 |      10 |      10 |          11 |          10 |

**The real mix**, 2,500 ticks, the money and the jobs, the mean of two seeds. The two seeds are up to 20% apart, so a smaller gap says nothing:

| Offers     | `cpu5s`        | `cpu5h`        | `cpus1`        | `cpus2`        | `cpus3`        | two `cpus1`    | two `cpus3`    |
| ---------- | -------------- | -------------- | -------------- | -------------- | -------------- | -------------- | -------------- |
| as today   | $72,300 (104)  | $69,300 (100)  | $77,200 (118)  | $76,400 (112)  | $69,300 (106)  | $76,000 (111)  | $74,500 (111)  |
| four times | $113,700 (205) | $101,500 (194) | $150,300 (243) | $171,900 (280) | $163,000 (259) | $173,500 (281) | $140,000 (240) |

**One job alone**, ticks from the queue to its result:

| Job             | `cpu5s` | `cpu5h` | `cpus1` | `cpus2` | `cpus3` | two `cpus3` |
| --------------- | ------: | ------: | ------: | ------: | ------: | ----------: |
| `cli.sort` 14   |      51 |      54 |      60 |      62 |      68 |          69 |
| `db.index` 4    |     104 |     101 |     123 |     128 |     140 |         145 |
| `web.page` 4    |      23 |      24 |      26 |      27 |      30 |          31 |
| `hpc.matmul` 14 |     104 |     118 |      98 |     102 |     111 |         112 |

**A pile of long jobs**, ticks until the last one ends:

| Pile              | one `cpus1` | two `cpus1` | one `cpus3` | two `cpus3` |
| ----------------- | ----------: | ----------: | ----------: | ----------: |
| 8 `hpc.matmul` 14 |         631 |         383 |         462 |         277 |
| 40 `cli.sort` 14  |        1011 |         559 |         940 |         605 |

- **The choice:** a server processor wins when many jobs wait at once, and takes 13 to 39% longer than the best PC for one job of one thread.
- **One client's offers are not enough for it.** Today's offers at level 14 keep one to four cores busy, so there every processor earns the same within the luck of a seed. With four times the offers the servers earn 23 to 53% more than `cpu5s`.
- **More cores are not always better.** Short jobs wait for the kernel, which runs at the clock of one core: there the fast clock of `cpus1` beats the many cores of `cpus3`. `cpus3` pays for jobs that wait for memory (`db.index`) and for piles of long jobs. Two `cpus1` are the best buy for most work.
- **Which OS:** with four times the offers and one `cpus3`, OS 2 earns $20,300, OS 3 $138,800 and OS 4 $166,800 (one seed).

## What it costs to simulate

- Busy, 0.9 to 2.5 ms a tick for every one of these machines, as for `cpu5s` (1.0 to 1.3) and `cpu5h` (1.0 to 3.3), on a shared computer. A parked core costs next to nothing, so the cost follows the work and not the number of cores.
- All cores busy, for one CPU cycle: 0.25 µs with one core, 1.2 with 4 cores and 8 threads, 2.4 with 8 and 16, 4.9 with 16 and 32. A tick is about 1,000 cycles, so the worst case of two `cpus3` is about 5 ms a tick. At 64x (64 ticks a second) that is a third of one computer core. No mix of jobs came near it, because the kernel's one context keeps 8 to 10 cores busy.
- So the cost does not set the limit of 32 logical cores: the interrupt mask and the kernel do.
- Idle and out of view, 0.3 to 0.4 ms a tick (1.1 to 1.3 in view): the idle loop is counted (`core/sim/spin.ts`), for both sockets.

## What an OS for servers could add (for the owner to decide)

OS 4 already isolates programs, shares the cores and kills a job that hangs, so a hypervisor would only cost cycles: every job is a small program and no client asks for a machine of their own. What a server lacks is **work without a stop**. Today a new OS, a new part or a crash means a reboot, and each job on the machine is lost. An OS 5 should let the player see three things. (1) **Restart of a service:** when a part of the kernel or a driver fails, only that part starts again, and the jobs go on. (2) **A rolling update:** the server stops taking jobs, ends the ones it has while the other servers take the offers, updates, and comes back. This gives a reason to own two servers. (3) **More kernel at once:** one kernel context for each socket and a lock for each queue in place of the big one. This removes the limit above, so that the second processor pays with short jobs too. The third is the one that earns money by itself. It is a large change of the kernel, and it needs more room than the resident image has.
