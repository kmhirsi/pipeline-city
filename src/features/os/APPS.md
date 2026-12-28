# OS apps that re-route work (design, not built)

## Now

- The OS window has an **Apps** tab (`ui/OsViews.tsx`). It shows "Work in progress" and promises programs that the player writes: a scheduler, a cache, a watchdog.
- One program moves work: the **load balancer** (`network/sim/balancer.ts`, level 14, $900). It sends a new client of a shared type to one machine of a group. It does not move a job that already waits.

## Goal

The player sees where work waits, and installs a program that moves it.

## Rules for all apps

- The player buys an app once and installs it on one machine (the **host**), from the Apps tab.
- An app needs OS 3 or later. It takes memory and processor time on its host, as the balancer does.
- An app works only while its host is on the network.
- The Apps tab lists each app: host, memory, processor share, and what it did in the last minute ("moved 6 jobs").
- All rules live in `sim/`. All numbers are placeholders until a balance run.

## The apps

| App           | What it does                                                                                | Choices of the player                  | Needs             |
| ------------- | ------------------------------------------------------------------------------------------- | -------------------------------------- | ----------------- |
| Load balancer | As now. It moves into the Apps tab. The port table stays the place for groups.              | fewest open, in turn, **first choice** | 2 machines        |
| Job mover     | Sends a **waiting** job from a long queue to a machine with a free place that can do it.    | from which machines, to which          | 2 machines        |
| Drain         | The machine takes no new jobs, ends or hands over its queue, then tells the player "ready". | drain, resume                          | balancer or mover |

**First choice:** the balancer fills the first machine of the group, then the next. Use it to keep a strong machine busy and a weak one as overflow.

### Job mover rules

- Only a job that did not start moves. A job that runs stays.
- The job data crosses the network. The move takes time and fills the uplink.
- The target must have the part that the job needs and a free place in its queue.
- A job moves one time.
- Pay and reputation do not change: the client sees only a shorter wait.

### Drain

Drain lets the player change a part or an OS with no lost job.

## Order of work

1. Apps tab with the load balancer in it. Small: no new sim rule.
2. First choice. Small.
3. Job mover. Large. The kernel can give up a queued job (`Game.giveUpJob`, [`OS.md`](OS.md) "Taking a job back").
4. Drain. Medium after step 3.

## Open decisions (owner)

1. **Unlock level.** Proposal: Job mover at level 8, balancer stays at 14. This lets routing start before the servers.
2. **Ready apps or own code.** Proposal: ready apps now. Programs that the player writes come later, in the same tab.
3. **Price.** Set it from a balance run after step 3.
