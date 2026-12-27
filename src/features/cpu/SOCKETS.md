# Server processors: many cores, two sockets

Status: built, for the server of [`docs/SERVER_RACK.md`](../../../docs/SERVER_RACK.md). The shared cache, the coherence rule and the threads are the PC's ([`MULTICORE.md`](MULTICORE.md)); the kernels are in [`OS.md`](../os/OS.md); the die is in [`DIE.md`](DIE.md) "A server processor".

## The processors (`src/features/board/sim/serverCpuSpecs.ts`)

| Part    | Name    | Cores | Threads | Clock (base, top) | Shared cache | Idle, load  | Price   | Level |
| ------- | ------- | ----- | ------- | ----------------- | ------------ | ----------- | ------- | ----- |
| `cpus1` | Tiny-S4 | 4     | 8       | 2.6, 3            | 128 lines    | 12 W, 105 W | $30,000 | 14    |
| `cpus2` | Tiny-S6 | 6     | 12      | 2.4, 2.8          | 256 lines    | 16 W, 135 W | $33,500 | 15    |
| `cpus3` | Tiny-S8 | 8     | 16      | 2.2, 2.6          | 256 lines    | 20 W, 165 W | $37,000 | 16    |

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

**Near memory for a program.** The kernel does not choose it. A program's memory comes from both sockets and its threads run on both, so half of its misses are far.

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
- **The slice.** At the end of a slice a program goes on if a core is idle or another core holds the big lock. With more than 16 busy cores the switch at each slice held the lock 93% of the time.
- **The console.** A server has no monitor cable, and its programs still write to the display device (`Game.consoleLive`).

**Limits.** The kernel's work (start a job, send a result) runs in one context at a time, about 560 to 1000 cycles a job. Today's jobs keep about 8 to 10 cores busy with it. The kernel manages 1 MiB of memory: 32 programs that each want much of it wait for each other. The resident kernel of OS 4 has 8 bytes left, so a new feature needs room first.
