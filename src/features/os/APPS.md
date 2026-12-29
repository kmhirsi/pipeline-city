# OS apps that re-route work

The OS window has an **Apps** tab (`ui/apps/AppsPage.tsx`). The page takes the snapshot and the machines as props, so another window can hold it.

## Rules for all apps

- The player buys an app once and installs it on one machine (the **host**). A move costs nothing.
- An app takes memory and processor time on its host, and it works only while its host is on the network.
- The tab shows for each app what it does now and what it did in the last minute. For an app to get it shows the price, the needs and the gain.
- All rules live in `sim/`.

## Built

| App               | What it does                                                                               | Needs                                             |
| ----------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------- |
| **Load balancer** | Gives each client to the machine that ends the job first, and copes with one that stops.   | level 11, $300, OS 2, 32K of memory, two machines |
| **Drain**         | The machine takes no new clients and ends its jobs, then says "Empty: safe to switch off". | nothing: it is a part of every OS                 |

- The rules of both are in [`docs/SERVER_RACK.md`](../../../docs/SERVER_RACK.md) "Sharing the work" and "A machine that takes no clients".
- What the load balancer brings against the free sharing of the router is in [`GAME.md`](../economy/GAME.md) "The load balancer against the free sharing".
- The first design gave the load balancer 48K. With that a PC with 128K loses the Data job, which needs 96K. So it takes 32K, and 80K from OS 3 to follow more jobs.
- Least busy by the count of open jobs was not better than the free sharing. So the app learns how long each kind of job takes on each machine.

## Later

- **Fill PC 1 first**: a third way for the load balancer. It keeps the strong machine busy, and the others take what is over.
- **Batch splitter**: cuts one large order into parts for several machines. It needs a new kind of order.
- **Programs that the player writes**, in the same tab.

## Dropped

- **Job mover** (sends a waiting job from a long queue to a free machine). A test moved 5 jobs in 32 runs, with no change of the income. The router and the load balancer pick the machine when the client comes, so few jobs wait at the wrong place. The jobs of a machine that stops or drains go to the others without it.
