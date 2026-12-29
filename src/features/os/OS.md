# Storage and the OS (v1)

The drive bays, drive sets and worn parts of a server: [`STORAGE.md`](../storage/STORAGE.md).

Code: `src/features/storage/sim/storage.ts` (block device), `src/features/os/sim/` (OS ladder data, kernel in toy-ISA asm, shared block-I/O asm), `src/features/board/sim/pch/` (ROM boot path, USB timers), `src/features/os/sim/os.ts` (install, format) with `osspool.ts`, `osjobs.ts`, `osmount.ts` and `ossnap.ts` (queue view), `memory.ts` (RAM map, faults), `snapshot.ts`. Tests: `src/features/os/sim/os.test.ts`, `src/features/storage/sim/storage.test.ts`. All numbers are placeholders.

## Storage devices

Storage is a device kind (`storage`) with a tier ladder (details in [`BOARD.md`](BOARD.md)): `hdd0` HDD 96K (SATA), `ssd1` SATA SSD 64K, `nvme2` NVMe SSD 128K (M.2). A drive is installed into a typed `sata` or `m2` slot like any part. The board has fixed bus windows for the three possible storage slots (`sata0`, `sata1`, `m20`, `STORAGE_PORTS`); installing a drive attaches its media to the port of its slot.

A port is a **memory-mapped block device** (`StoragePort`, window `STORAGE_BASE + k * 0x1000`), blocks of 256 bytes (64 words):

| Offset | Name   |                                                                                         |
| ------ | ------ | --------------------------------------------------------------------------------------- |
| 0x00   | STATUS | ro: bit0 busy, bit1 error (bad block, no media, command while busy), bit2 media present |
| 0x04   | LBA    | rw: block address (written byte-wise, so a full word store works)                       |
| 0x08   | CMD    | wo: 1 read LBA into the buffer, 2 write the buffer to LBA. Fires on the write           |
| 0x0C   | BLOCKS | ro: capacity in blocks                                                                  |
| 0x100  | buffer | 256-byte data window                                                                    |

Timing is simulated in the drive's **own clock domain** (named after the slot): a command is busy for `latencyTicks` (skipped when the block is the one right after the previous command, i.e. sequential access) plus `blockTicks`. The domain runs at the part's (thermally throttled) clock times `cpuCyclesPerClock` (36), like the CPU, so a device tick is about one toy-CPU cycle. Reads/writes only happen when the busy count runs out; the CPU polls STATUS. Stats (`bytesRead`, `bytesWritten`, used blocks, busy ticks) are counted from real commands. Measured sequential read of 8 blocks: HDD roughly 36 s, SATA SSD 5 s, NVMe 1 s (the HDD's seek alone is 20 s).

Power and heat: the drive's `idleW/loadW` count against the PSU rated load at install time and in the thermal model (load follows port activity). **SATA power/data rule (kept simple):** a SATA drive only needs a free `sata` slot and PSU watts; there is no separate connector count. NVMe needs the `m2` slot (ATX+ board). A burnt drive drops off the bus; if it holds the OS the machine goes to `error`.

## The filesystem ledger (`src/features/storage/sim/fs.ts`)

Every `Disk` has a `fs` (`DiskFs`): which files own which blocks. It is the media layer, so it exists with or without an OS, and the art reads it (`StorageSnap.fs.runs`). A file has an owner (`os` or a client id), a kind (`os`, `spool`, `program`, `dataset`, `meta`) and extents. `create(..., {at})` takes a fixed range (boot image, spool area); without `at` it allocates first-fit and may split over runs, so free space fragments. A `soft` file (the spool) owns its blocks, but the `used` bitmap fills only as the kernel writes. Blocks written outside any file show as `meta`. `format()` clears the ledger.

Only an OS may allocate on a drive. The kernel asm keeps raw LBAs and does not use the ledger; `formatOs` records the boot image and the spool area. Wear, bad blocks and the RAID mirror are below.

### Filesystem tiers and mount states

`OsSpec.fsTier` follows the OS tier: `os1` 1 (fixed boot and spool only, no datasets), `os2` 2 (allocation, datasets allowed, no journal), `os3` 3 (journal), `os4` 4 (checksums and mirrored volumes; used later).

`Disk.mount` is the superblock verdict and stays with the drive: `clean`, `dirty`, `damaged`, `unformatted`. A new or formatted-away drive is `unformatted`; `formatOs` sets `clean`. A power cut (power button, crash reboot, drive dropping off the bus) while the `StoragePort` has a write in flight (`cutPower`) sets `dirty`. A lost `os` or `meta` block sets `damaged` (see wear, below).

The OS side is runtime state on `Game.mounts` (`unmounted`, `scanning`, `repairing`, `mounted`), not saved. After POST, `startMountScan` probes every drive on the bus. The CPU waits for the slowest drive (`mountTicksLeft`). `mountCost` (`fs.ts`) gives device ticks: scan = one bitmap block per `SCAN_SPAN` (64) used blocks times `blockTicks`, plus `latencyTicks` for each extra data run; a `dirty` drive adds a repair pass: every used block (tier 1-2) or `JOURNAL_BLOCKS` plus one seek (tier 3+). Base ticks = device ticks / `cpuCyclesPerClock`. A finished repair sets `clean`; a power cut during it keeps `dirty`. Unformatted drives stay `unmounted`. Without an OS nothing mounts. The kernel asm does not change.

Gate: `canHold(disk, kind)` (media) lets a dataset in only on a `clean` drive; `DiskFs.create` enforces it. `Game.driveCanHold(deviceId, kind)` adds: the OS is up with the drive mounted, and `fsTier >= 2` for datasets. `StorageSnap.mount` carries `{ state, phase, progress }`. While the probe runs the machine phase is `mounting` (after POST, before `booting-os`; `bootProgress` 0..0.4 follows the slowest drive; the HUD chip reads "Checking drives").

**Format.** `Game.formatDrive(deviceId, confirm)` (message `formatDrive`) writes a fresh filesystem on a data drive: the ledger is wiped and the drive turns `clean`, so the next boot mounts it. `formatBlock` gives the refusal: the machine must be off, an OS with `fsTier >= 2` must be installed, and the drive must not hold the OS. A drive with datasets needs `confirm` (the picker's second press). The format is instant, like an install; it has no time cost yet. `StorageSnap.format` carries `{ why, datasets }` for the picker's "Format drive" action.

### Wear, bad blocks, burn, unservable data, RAID mirror

All numbers are placeholders (`specs.ts`).

- **Wear.** `StorageSpec.enduranceBlocks` is the writes one 8-block group (`GROUP_BLOCKS`) takes. Each group varies by +-20% from the drive's seed (`Disk.limitOf`). `StoragePort` calls `Disk.noteWrite(lba)` for every write. Past its limit, a group turns bad (`failGroup`). There is no wear levelling, so a hot group wears out first. `hdd0` 40000 (and a rare mechanical fault, `mechBadRate`, per write), `ssd1` 6000, `nvme2` 20000. A `format()` keeps wear and bad groups: they are the media's.
- **Command log.** `StoragePort.cmds` keeps the last 16 commands (`StorageCmd`: seq, op, lba, seek and transfer ticks, queued). `StorageSnap.cmds` carries them; the drive views replay them (docs/render/live.md).
- **Lost data.** Bad blocks lose the extents on them: the file stays in the ledger with `lost: true` (until removed). Runs show `lost` for such files and `bad` for bad free blocks; a bad group is never allocated. A lost `os` or `meta` file (or a used block outside any file) sets the mount state `damaged`; a lost spool or dataset does not.
- **Burn.** `syncStorage` marks every dataset on a burnt drive lost (`DiskFs.loseKind`).
- **Seek by distance.** `seekByDistance` (the HDD) scales the seek by the LBA distance from the head (`Disk.seekTicks`, 0.3x to 1.7x of `latencyTicks`). A sequential block still skips it. SSD and NVMe stay flat.
- **Unservable.** `Game.canServe(deviceId, fileId)` is false when the drive is burnt or off the bus, the OS is down, the drive is not mounted, the file is gone or lost, or the queue ahead (`StoragePort.queueLoad()` = `Disk.queued` + the command on the bus) is above `StorageSpec.queueDepth` (`hdd0` 2, `ssd1` 4, `nvme2` 16).
- **RAID mirror (`raid2`, level 16).** A storage module with two member drives (`Disk.twin`). Every write wears both. A block is lost only when it is bad on both members, so one member can fail. A burnt module loses everything. It needs `fsTier` 4 to mount (`os4`), holds data only (not the OS) and shows the same ledger.
- **Records and save.** `DiskFs.records()` and `restore()` move the ledger as logical records (no bytes); `write` and `read` move a file's bytes through its extents without bus traffic; a dataset keeps a `seed` its bytes are regenerated from. See [`SAVE.md`](SAVE.md) "Disks and contracts".
- **Snapshot.** `StorageSnap` adds `wearPct` (the most worn group, 0..100), `badGroups`, `lostBlocks`, `queueDepth`, `queued`, `mirror`.

## The OS ladder

`OS_SPECS` in `src/features/os/sim/specs.ts` is data: `{id, tier, name, description, price, minRamBytes, diskBytes, programSlots, queueSlots, later?}`.

| id                      | tier | state                                                          | RAM  | disk | programSlots | queueSlots |
| ----------------------- | ---- | -------------------------------------------------------------- | ---- | ---- | ------------ | ---------- |
| `os1` Resident OS 1.0   | 1    | **implemented**                                                | 32K  | 12K  | **1**        | 4          |
| `os2` Paged OS 2.0      | 2    | **implemented** (needs a CPU with an MMU)                      | 64K  | 24K  | **1**        | 8          |
| `os3` Preemptive OS 3.0 | 3    | **implemented** (needs a CPU with an MMU)                      | 64K  | 48K  | **4**        | 8          |
| `os4` Multicore OS 4.0  | 4    | **implemented** (needs a CPU with an MMU; unlocks at level 14) | 256K | 96K  | **8**        | 8          |

An OS is bought into the inventory like a part, then **installed onto a storage device** (`install(invId, slotId)` where `slotId` is the storage slot, or omitted for the first drive that qualifies). Requirements (checked at install, and shown as `blocked` reasons on the purchase): installed RAM >= `minRamBytes`, a working drive with `diskBytes` plus one job's spool area free. Install is instant and only while the machine is off; it writes the boot image and reserves `diskBytes` of the drive (capacity used, `bytesWritten`). One OS at a time. `uninstallOs()` (off only) wipes the drive's OS and returns the item to the inventory. A drive that holds the OS cannot be uninstalled or swapped. Progress flags: `storageInstalled`, `osInstalled`, `firstOsJob`.

**Slot seam:** the number of concurrent programs is the data field `programSlots` (always 1 for v1). It is written into the boot header and the kernel checks it before starting a job. The queue bound is `queueSlots` further limited by free disk (`queueSlotsFor`, each job reserves a 4 KiB spool area) and by the kernel table (8). **Spool on other drives (os2 and up):** the OS drive's own room fills the first slots (`homeSlots`); `layoutSpool` (run at install and at every power-on, `refreshBootImage`) adds the free room of the other clean, unburnt, non-RAID data drives, fastest first, up to the tier's slots, as soft `spool` files. The boot header carries a spool map (word `OS_SPOOL_MAP`, one word per slot): the first spool block, with the drive in the top byte (0: the OS drive, k: storage port k-1). The kernel's `spool_port` turns that byte into the port base; the drive ignores the byte in its LBA register. A drive that is added, wiped, burnt or left dirty is picked up at the next power-on. `os1` keeps its spool on its own drive.

**What the player is told:** jobs that wait do not count as a full drive (`filesShare`). OS 4 takes 96K of the largest PC drive (128K), so eight waiting jobs fill it, and that is what the room is for. When the job line itself is full, the alert names what helps (`roomFor`, `board/sim/alerts/facts.ts`): a second drive while the OS has slots without room, else a bigger OS, else a faster processor.

## OS menu (`OsPanel.tsx`, `osui.ts`)

A modal (like the almanac and the log) opened from the bottom-bar OS button, the HUD chip `OS used/slots` or the menu. Three tabs. **Resources**: `resourceRows` reads the whole machine out of the snapshot (CPU load and clock, board regulator, RAM fill, each drive's fill, queue and wear, the network ladder, the job queue, the power supply), each with a bar, a level and advice; `bottleneck` names the worst part (bad before warn, then the most loaded). A machine that is off shows no problem. **Spool**: the old slider and checkboxes (`setSpoolSlots`, `setSpoolDrive`; `null` is the tier's automatic number); `OsSnap.config` carries the settings, each drive's slots now and why it cannot hold any (`spoolDriveWhy`). Settings are saved (`osConfig` in the save, additive) and apply at once while off, else at the next power-on. **Disk allocation** (replaces the Spool tab): per drive a bar (system, files, spool, free) and a slider for the spool slots that drive holds (`setSpoolAlloc`, `osCfg.spoolAlloc`, saved as `osConfig.spoolAlloc`); a drive without a value takes its share of the target (automatic); the total stays under the OS's slot limit and each drive under what fits (`maxSlots`). A second slider per drive reserves room for cloud-contract datasets (`setDataReserve`, `osCfg.dataReserve` in blocks, saved as `osConfig.dataReserve`): `contractDriveWhy` accepts a dataset on a drive with a reserve only while datasets stay inside it, and the spool layout (`spoolDriveMax`, `layoutSpool`) leaves the unfilled reserve alone. No reserve: datasets and spool share the free room as before. **Apps**: the load balancer and Drain ([`APPS.md`](APPS.md)).

The kernel job table has 16 slots (`KDATA_SLOTS`); the tiers allow 4, 8, 12 and 16 queue slots (`os1` to `os4`).

## Set up in one restart

`Game.setUp(ask)` (`sim/setup.ts`) does a whole change at once: parts from Parts, parts to buy, the place of the OS, the use of each drive and a drive set of a server.

- **All or nothing.** `askBlock` checks the whole order on a trial board (`boardWith`) before it takes money or power.
- **One restart.** The order joins `pendingSwaps` and `setUpWaits` (`joined`: the later word for a place wins). All that waits is done in one stop, after the job at work. `now` does not wait, and those jobs start over. A running server takes drives and sets with no restart.
- **Nothing is lost.** An OS upgrade keeps the files of clients (`makeRoom`, `repack`) and the drive that the OS leaves keeps its files. The old OS goes to Parts. Jobs that wait in the drive go back to the line. A drive that is too small refuses the order.
- **Saved** as `waiting` ([`SAVE.md`](../../worker/SAVE.md) "Changes that wait").

## The Set up sheet

`ui/setup/`: a drawer that asks the one real question about a new drive or OS. `setupModel.ts` is pure: `setupOf(s, thing)` gives the needs, the question, the choices and the suggested one; `planOf` gives the restart, its steps and what happens to the job at work; `askFor` gives the message for the sim. `setupDrive.ts` and `setupOs.ts` hold the choices.

- **Opens** with `openSetup(thing, machine?)`, from any screen. It opens by itself when a drive or OS comes to Parts and there is a question (`setupOpen.ts`), but not in a lesson. "Not now" leaves the thing in Parts.
- **Buttons that fit a part** call `fitOrAsk` or `installOrAsk` (`fitOrAsk.ts`): these open the sheet when there is something to choose, else they fit the part.
- **Later**: the adviser names a thing that is not set up (`setupWaits.ts`), and the line of a waiting change has "Change".

## Boot: the PCH ROM loads the kernel

POST is unchanged (a failed POST waits out the cold-boot wait before its text, see [`ASSEMBLY.md`](ASSEMBLY.md)). Then the ROM reads `PCH_REG.BOOT_DEV` (the port base of the OS drive, or 0). With 0 the ROM runs the per-key loader exactly as before (`ASSEMBLY.md`). Otherwise phase `OsBoot` ("BOOTING OS"): the ROM reads **block 0 (boot header)** with real loads/stores on the block device, checks the magic, then reads the remaining blocks sequentially into RAM at `OS_HEADER_BASE` 0xC000 (header) / `KERNEL_BASE` 0xC100 (kernel image), sets `OS_MODE` and jumps to the kernel. Boot time therefore depends on the CPU (copy loops), the drive (seek once, then per block) and the clock. Measured (kernel 276 words, 6 blocks): cpu1 boots in 74 s from HDD, 46 s from SATA SSD, 43 s from NVMe; cpu2: 52, 24, 21 s. Tested ordering NVMe < SSD < HDD.

Boot header (block 0, words): magic `OVS1`, total blocks, queue slots, program slots, spool start block, spool blocks per job, OS tier.

## The kernel (`src/features/os/sim/kernel/`)

The code is split by part: `index.ts` (the assembled images, `kernelImageFor`, `bootImage`), `source*.ts` (`kernelSource` and its parts), `preempt*.ts` (OS 3 and up), `paging.ts` (OS 2 tables and page faults), `smp2.ts` and `smp3.ts` (the other cores), `layout.ts` (the kernel's data in RAM), `cards.ts` (the driver of the GPU and the NPU), `shared.ts` (asm helpers) and `types.ts`.

Written in toy-ISA asm, assembled at import. The boot of OS 3 and 4 (`kmain`) comes last in the image and is used once: it may lie in the network card's area (`NICA`), which the resident part clears first. Vectors: `KERNEL_BASE+0` boot, `+4` job-done (the ROM epilogue jumps there when `OS_MODE` is set, so jobs still end with the usual jump to `ROM_DONE_VECTOR`). It keeps a **job table in RAM** at `KDATA_BASE` 0xE200: 16 slots (OS 3 and up: 56, at `JT_BASE`) of 64 bytes (`state, key id, length in words, spool block, 8 result words, sequence`). States: free (0), receiving (1, a network job whose segments are still coming in), queued (2), running (3), result (4), sending (5, a network result in the NIC's transmit ring). The key id of a network job has its top bit set (`NET_KEY`). Loop, forever:

1. A key is plugged and **enumerated** (USB latency, see below): if its id has a slot with a result and the flash has not landed, **flash** it (copy result to the PCH result window, write DONE); if the flash landed (STATUS bit1), free the slot. A key with a slot that is queued/running is left alone. An unknown key without a result is **ingested**: if a slot is free and the queue is under its bound, the kernel copies the key's program from the PCH key window into the **spool on disk** (`blk_write` per block), then fills the slot and queues it. If the key is pulled during the copy, nothing is queued. If the queue is full, the key waits in the port and the kernel goes on with step 2: the jobs in the queue start, and the key comes in when a slot is free (`fullQueue.test.ts`).
2. Otherwise run the **oldest queued job** (lowest sequence) if fewer than `programSlots` jobs run: read its blocks from the spool into RAM at `USER_BASE`, clear the job's output row, `jalr` into it. Non-preemptive: **one program at a time**; ingest and flash wait until it ends (a long job delays ingest, which is the cost of a single-task OS).
3. `kdone` saves the job's output line (display row `JOB_ROW`) into the slot as the result, state = result.

**Taking a job back** (`Game.giveUpJob`, `sim/osjobs.ts`; Decline uses it). The game frees the slot of a job that waits, between two instructions of the kernel, so the kernel may be starting that job. These rules make it safe on every tier:

- The kernel **claims** a job in one atomic step (`claimJob`: state to running, and the old state comes back). When the old state is free, it starts nothing, gives the memory back and looks for the next job. OS 3 and up claim it after the program is read, so a job can be declined until it runs.
- The game writes with `Bus.poke32`. On OS 1 the protection unit guards the table while a job runs, and a plain store would leave the slot as it is and kill that job.
- Copies of the job's segments on the wire and in the NIC are thrown away, or one would open a slot for the job again.
- A server's ring keeps its entry for the slot. The mark `SEQ_LEFT` stops the next job in that slot from adding a second one.
- A job that runs, has a result, is uploaded, or is read back after a start is refused with a reason. Declining an offer also takes it out of the queue of a kernel that has it all the same (`dropOrphans`).

`giveUpJob` returns the key and costs nothing: the caller says what becomes of it. Tests: `giveUp.test.ts`, `giveUp.long.test.ts` (random, every kernel).

**The NIC driver** (`src/features/os/sim/nicdriver.ts`, the routine `knic`; docs/NETSTACK.md). The kernel sets up the NIC at boot (`nicRings`, `nicStart`: its two rings in RAM at `NIC_RX_AT` / `NIC_TX_AT`, enable) and keeps its own counters in the NIC area (`NICA`, words `NICK`: the reclaim index, the last link state, network jobs in the table, segments taken, drops, results sent, the event flag).

- **OS 1 and 2 poll.** They run a job to the end with interrupts off (OS 1 has no privilege levels: a handler's stores would hit the memory protection of the job it interrupted), so `knic` runs at the top of every pass of the loop, between jobs. A segment that comes while a job runs waits in the ring and the NIC's FIFO; a full FIFO loses it (the sender sends it again).
- **Decision (ticket #69): OS 2 keeps polling; no kernel change.** The NIC DMAs each segment into the ring without the CPU, so the ring buffers segments during a job. The kernel enables the interrupt line only in the OS 3 and up branch (`kt3Asm` in `kernel/source.start.ts`; OS 2 leaves it off). OS 2 never enables the line (that is the only enable, in the pre branch) and gives each program an address space (`kmap` in `kernel/source.run.ts`). Revisit only if a measured job length overflows the ring.
- **OS 3 and up take the interrupt.** The NIC raises `IRQ.NIC` (core 0 takes the line) when a segment is in the ring, a packet is sent or the link changes. `ktimer`, the kernel's one interrupt entry, acknowledges the line and sets the flags `NICK.EV` and `KWORK` (OS 3 "The kernel's turn" below); the kernel's own context is the bottom half. Its loop runs `knic` only when it finds the flag set and clears it first, so an event that comes while the driver runs is seen on the next pass. The end of a network job (`kfinish`, after the slot is marked done) and the first pass after boot set the flag too. With no traffic the driver never runs. The handler acknowledges the NIC line only when it sees it pending, so a line that rises later is taken again.
- **Receive.** The NIC has DMA'd a segment (one spool block of the job's program, with a header: key, segment number, count, words, total, flags) into the next slot of the receive ring. The driver finds the job's table slot by key, or opens one (state receiving) when it has a free slot, room under the queue bound and a spool area long enough; it writes the segment's payload to the job's spool block with `blk_write` and moves its ring index on. Segments are taken in order (a segment the job does not want, an old copy of one already taken or one that jumped ahead, is not taken and is acknowledged again with the one the job wants; a copy of segment 0 never restarts a job, as the copies a sender's timeouts leave in the ring would undo its progress). When the last segment is in, the slot is queued like a key's job. With no free slot, no room under the bound or no spool room, the segment is dropped (no acknowledgement): the sender times out and sends it again. The ring never holds up the segments behind it, and the NIC drops what finds its input full (`NETSTACK.md` 3.7).
- **Acknowledge.** For each segment it takes, the driver posts an acknowledgement into the transmit ring: a slot with no result words, whose argument is the next segment the job wants in the low byte and, above it, the stamp the segment carried in its flags word (the sender's clock: it times its round trip by it, `NETSTACK.md` 3.7). A late copy of a segment of a finished job and a segment out of order get the same acknowledgement again (and count a drop). A full transmit ring skips the acknowledgement; the next one covers it. A segment with the abort flag (`NIC_FLAG_ABORT`, the sender gave up) frees the receiving slot of that key and its spool blocks.
- **Transmit.** A network job that has finished (state result, `NET_KEY` set) is put into the next slot of the transmit ring by the kernel's own stores (key, the result words, status ready), the job goes to state sending, and the doorbell register `TX_TAIL` rings. The NIC reads the slot by DMA and writes status done back; the next pass sees it, and frees the job's table slot.
- **Link.** The driver reads the link bit before every segment. On a dead link every job still receiving is dropped from the table and the ring is emptied (what the NIC had is stale); the host gives the key back to the offers. A job that was queued whole before the cable went stays and runs.

The kernel writes the PCH `PHASE` register (`OsBoot 7, OsIdle 8, OsIngest 9, OsRun 10, OsFlash 11`), which the game maps to the phases below. The kernel table lives in RAM: **the table is RAM, but the jobs are spooled on the drive** (changed with the network phase, [`NETWORK.md`](NETWORK.md) "Power loss"): network jobs the OS ingested stay spooled through a power-off or a crash, and at the next boot the game replays them in order through the NIC (segments with the replay flag, nothing crosses the wire), so the queue is rebuilt without the player; a running job restarts from its beginning and a finished result that was only in RAM is produced again.

## The output step (the rule chosen)

**The key stays in while the OS works (2026-10-24: held keys are gone).** The player plugs a key; the OS ingests it (enumerate and copy to disk), runs the job and flashes the result back onto the same key; `autoEject` then pops the key out by itself a few ticks after the flash, the client collects it and **payout and reputation are applied then**. The machine stays on and takes the next key as soon as it is plugged. `ejectKey` is refused while the OS has the job (`the OS is working on this job`); with the machine off the key can be pulled and returns to the tray, and its job runs again later. There is no rack of held keys and no second plug, and `Snapshot.held` and the rack art are gone. The single port means one USB job at a time; the queue slots are for network jobs (`WorkSource`), which need no key.

**Unrunnable jobs and declining** (src/features/economy/PROGRESSION.md): a key whose `needs` are not met (a `db` job needs an OS and a SATA SSD or better; the placeholder classes need devices that do not exist) is refused at the port by `plugKey` (`cannot run this job: ...`), which is the refusal at ingest; it waits in the tray and expires. A key the OS has ingested but not started (`queued`) can be declined (`declineKey` / `declineJob` by key id): the kernel's slot is freed and the OS goes on. A running job and a result waiting for collection cannot be declined. The OS behaviour itself is unchanged by levels. The spool survival rule is above; the network feed reaches the same queue through the NIC driver (above), see NETWORK.md "Built".

**USB latency** (what the network unlock removes): a plugged key needs `usbEnumTicks` (1 tick) to enumerate before the kernel may read it; a flash takes `usbFlashTicks` (1 tick) to land, and `osEjectTicks` (1 tick) later the key is out. Both are 0 without an OS. LED: snapshot `keyActivity` = `none | enumerating | ingesting | flashing | done`.

**The pace of a key.** OS 1 is the first big purchase, and a play test found that it made each key slower: 27 ticks from the plug to the pay (6.8 s), 10 without an OS. The job itself took 2 of them. The kernel read it from the hard disk block by block at the pace of a job, and the USB waits took 8. Since 2026-12-28 a key takes 7 ticks (`cpu1` and `hdd0`; 4 with `cpu2` and `ssd1`):

- **`PchPhase.OsLoad`** is the kernel's part of a run: it reads the job, or keeps its result, and no program runs. For a key it has the pace of the kernel's other work (`firmwareBoost`, 12 times): the kernel still has the blocks that it has just copied. A job from the network waited on the drive, so it is read at the drive's pace, as before: the later game does not change. The program itself always has its own pace. The phase shows as `running-os`. On a dual core and from OS 3 on another program can run at that time, so there the phase stays `OsRun`.
- **USB waits** are 1 tick each (enumerate 3, flash 2 and eject 3 before).
- **The sandbox** reads a key's job at the drive's pace, and the benchmark keeps the old USB waits (`BENCH_USB`): the scores stay as they were.
- With `cpu0` a key still takes 22 ticks (19 without an OS): the tutorial fits `cpu1` before the OS.

`keypace.test.ts` holds it: a key takes less than 0.8 of the time without an OS.

## Phases (OS mode)

`booting-os` (ROM loading the kernel; `bootProgress` 0.4..1 by blocks read), `idle-os` (kernel polling), `ingesting`, `running-os`, `flashing`. Plus `off`, `posting`, `error`. The no-OS phases (`loading`, `running`, `writing`, `halted`) only occur without an OS; there the ROM looks at the USB port once at boot and halts after the job (see [`ASSEMBLY.md`](ASSEMBLY.md)). With an OS the machine boots once; there is no reboot per job. A key already plugged when an OS machine is powered on is enumerated and ingested at idle like a hot-plugged one (`os.test.ts`). **Why buy the OS**: it removes the per-job cold boot (`ECONOMY.coldBootTicks`), the manual power cycle and the one-key-at-boot rule; the patience schedule (GAME.md) makes the manual loop unsustainable later.

## Snapshot and API additions

- `purchase("hdd0"|"ssd1"|"nvme2"|"os1")` (+ the locked `os4` in `purchases` with `later: true`, `description`, `blocked`). `PurchaseSnap.kind` may be `storage` or `os`.
- `install(invId, slotId?)`: storage into `sata`/`m2` slots as usual; for an OS item `slotId` is a storage slot id. `InventorySnap.kind` may be `storage` or `os`; for an OS, `freeSlots` are the storage slots it can go on. New `Game.uninstallOs()`; worker/store message `uninstallOs`.
- `Snapshot.storage[]`: `{deviceId, slot, spec, name, burnt, capacityBytes, usedBytes, bytesRead, bytesWritten, busy, latencyTicks, blockTicks, bytesPerSecond, hasOs}`.
- `Snapshot.os`: `null` or `{spec, tier, name, deviceId, slot, programSlots, queueSlots, up, queue[], runningKeyId}`; `queue[]` rows `{slot, keyId, label, state: queued|running|result, ahead}` in run order (running, queued by ingest order, results awaiting delivery with `ahead: -1`).
- `KeySnap.stage` (`tray | ingesting | queued | running | result | flashing | done`), `Snapshot.keyActivity`, new `phase` values, new `progress` flags.

## Test coverage

`os.test.ts`: buying/installing gating, boot by tier and by CPU, kernel image in RAM, no-OS flow unchanged with a drive installed, ingest/run/flash/deliver, boot once, ingest time by tier, key pulled mid-ingest, result pulled mid-flash, one-at-a-time and FIFO and queue bound, power loss, determinism, save round trip. `storage.test.ts`: registers, latency, sequential access, errors, tier ordering of latency and throughput.

## What the renderer and UI still need (next phase)

Renderer (`src/core/render`): drive art for `hdd`, `ssd-sata`, `ssd-nvme` (visual keys on the specs) in the `sata0`/`sata1`/`m20` slots of both board tiers (the slot ids now exist in `Snapshot.slots` with types `sata` and `m2`); activity on `storage[].busy` (platter spin / flash LEDs) and the SATA/M.2 traces to the chipset; the new boot flow on the monitor (`BOOTING OS`, `OS READY`, `INGESTING`, `RUNNING JOB`, `FLASHING` lines are real display text); USB port LED from `keyActivity` (enumerating, ingesting, flashing, done); bus flow for phases `booting-os` (drive to RAM), `ingesting` (key to drive), `running-os`, `flashing` (drive to key).

UI (`src/core/ui`): shop and inventory rows for kinds `storage` and `os` (OS rows have `later`, `description`, `blocked`; show `os4` locked with its description); drop targets for an OS are the storage slots in `InventorySnap.freeSlots` (drag an OS onto a drive); picker/stats for storage (capacity, used, latency, throughput `bytesPerSecond`, read/written) from `Snapshot.storage`; status chip texts for the five new phases (stubbed); an OS panel from `Snapshot.os` (name, tier, `programSlots`, `queueSlots`, the queue rows with state/`ahead`, which job runs); an "uninstall OS" action (`uninstallOs`); tutorial steps for the three new progress flags; hints for a full queue (a plugged key stays `stage: "tray"` while the queue is at `queueSlots`).

## Memory protection

A small **MPU** (`src/features/memory/sim/mpu.ts`, registers at `MPU_BASE`, `src/features/cpu/CPU.md` map) keeps jobs out of the OS. The kernel programs two protected ranges at boot (the boot ROM `[0, USER_BASE)`, and the OS header, kernel and job table `[OS_HEADER_BASE, end of the table)`) and switches the unit on just before it jumps to a job; it is off while the kernel runs (`kdone` and `kfault` switch it off first). A store into a protected range is **dropped** and trips the unit; the machine stops fetching, lets the pipeline drain (what the job still has in flight does not land either), and sends the CPU to `KERNEL_FAULT` (`KERNEL_BASE + 8`). `kfault` ends the job the way an OS kills a process: the slot's result becomes `SEGFAULT`, the state is `Result`, and the kernel loop goes on (the result is flashed to the key like any other, and does not match the expected output, so the client is not paid). The game counts the fault (`Snapshot.faults`, this session only: not saved) and logs it. Everything else a job writes is its own: it claims memory by writing it (src/features/cpu/DIE.md "Memory"). Generated jobs never fault (tested); `fault.test.ts` runs a job that scribbles over the kernel.

## OS 2: paged

`os2` ("Paged OS 2.0", level 8) gives every program an address space and needs a CPU with an MMU (src/features/memory/VM.md): the kernel builds the page tables before it runs a job, the heap and the stack are claimed by page faults, the OS is mapped read-only, and a program that touches what it may not is killed with `SEGFAULT` like on OS 1. It replaces the memory protection unit; `programSlots` is 1 (several programs at once is OS 3), or 2 on a dual-core CPU.

**On a dual core (`cpu2d`)** `os2` boots the multicore image (`KERNEL_IMAGE_SMP`, `kernelSource` with `paged` and `smp`, chosen by `kernelImageFor(tier, smp)`; the boot area on the drive is refreshed at every cold boot, so swapping the CPU swaps the kernel). Core 0 is the kernel core: it ingests, loads programs from the spool and runs the first job itself. When a job is queued and core 1 is free it loads the second into **core 1's arena** (physical `ARENA1` = 0x10000 up, a copy of the paged layout shifted by that), builds core 1's tables (`kmap1`; the 16K blocks of the big heap come from one pool for both cores, `blocks.ts`), writes the mailbox and sends core 1 an **IPI** (`kdispatch`). Core 1 wakes in `k2entry` (the secondary vector, `KERNEL_SECONDARY`), switches its translation on and runs the job; a job's end (`kdone`) or fault (`kfault`) branches on `CORE_ID` to `kdone1`/`kfault1`, which keep the result and park the core again (`k2idle`). The kernel data is guarded by one **big kernel lock** (`klock`/`kunlock`, `amoswap`) around the state writes; core 1 never touches a drive or the display's status line, its page-fault handler (`kpf1`) is its own. It needs 128K of RAM (`SMP_MIN_FRAMES`); with less, `SMPON` stays 0 and jobs run one after the other on core 0 with core 1 asleep. `os1` stays on core 0 alone. Test: `src/features/cpu/sim/multicore/smp.test.ts`.

## OS 3: preemptive

`os3` ("Preemptive OS 3.0", level 13, **needs 256K of RAM**: its frame map and kernel table sit above 64K) runs up to `programSlots` = 4 programs at once, each in its own address space (src/features/memory/VM.md), and shares the CPU between them with a timer interrupt. Code: `preemptive()` in `src/features/os/sim/kernel/preempt.ts` (`kernelSource` with `pre`), the interval timer `src/core/sim/hw/timer.ts`. Test: `src/features/cpu/sim/multicore/preempt.test.ts`.

**The timer** is a device (`TIMER_BASE`, src/features/cpu/CPU.md): `INTERVAL` CPU cycles between interrupts on line 0 (0 = off), `COUNT`, and `KICK` (raise the line now). It counts CPU cycles, so it is deterministic. The kernel sets a slice of 5000 cycles (`sliceFor`, about 46 ticks of a cpu2) when it gives a core to a program and switches the timer off when it runs itself or the core idles. At the end of a slice the program goes on, without a switch, when no other one waits.

**Contexts.** There are nine: eight for programs and the kernel's own. A job that starts takes the first free one (`PCB.SLOT` names its job slot, 0: free) and gives it back at its end, because the job table has more slots than there are contexts. Each has a **process control block** at `PCBS` (128 bytes: the 15 registers, the pc, its page table, a copy of its output row, and in one cache line what the scheduler looks at: its job slot, the core that has it, the slices it has used up, the core that ran it last). `ktimer` saves the registers and the pc (from the interrupt controller's EPC) in the running PCB, `kpick` takes the ready program that has used the fewest slices, writes its page table to the MMU (which empties the TLB), arms translation for the `iret` (bit 2 of the MMU's CONTROL) and restores its registers. A program that was only interrupted goes on before any other. A program that ends (`kdone`) or is killed (`kfault`) gives its memory back and goes straight to `kpick`.

**The kernel's turn.** The kernel's context runs only when it has something to do: `KWORK` is set by the NIC's and the USB port's lines and by the end of a job, and cleared at the top of the kernel's loop. It then goes before the programs, begins at the top of its loop each time (so it has no registers to save) and is never sent away: it stops by itself (`kidle`). It runs with physical addresses, translation off, so it fills no TLB entry and needs no page table. On one core a device's line waits for the end of the job or of its slice; with an idle core the handler wakes that one by an IPI, and the program that was interrupted goes on after a few instructions. So a lone job pays for the scheduler only at its start and its end.

**The display row.** A program's result is the text on the display row `JOB_ROW`, which is a device and shared. The scheduler saves that row into the PCB when a program is switched out and restores it when it is switched in, so two programs never see each other's text.

**Frames.** Every 256-byte frame of RAM from page `FRAME_FIRST` (0x10) up (to 4096 frames, 1 MiB) is in the **frame map** `FMAP` (0x10000: the OS's own frames are marked `RESERVED_FRAME`): a word per frame, 0 free, else `next << 12 | kind << 8 | job slot + 1` (kind 0 the program's image, 1 its own memory; next is the frame the job took before, 0 for none; `FRAME_OWNER` masks the link off). `kstart` takes frames for the image (`kalloc`) with interrupts off, writes them into a set of page tables and has the drive read the program into them. The page-fault handler `kpf` takes the frames for the heap or stack pages a program touches in one walk of the map from `HINT`; how many a fault maps follows OS 2's rule (src/features/memory/VM.md), from the job's last fault (`FAULT_RUNS`) and the count of free frames (`FREE_FRAMES`). The frames of a job are a list from `JOB_FRAMES` (a word per owner), so `kfreeown` gives them back by the list, about 10 cycles a frame, and does not walk the map. Every frame of a program goes back to the map when it ends, once (`src/features/cpu/sim/multicore/frames.test.ts`). The RAM view and the CLI memory table read the map (`ramregions.ts`).

**Table sets.** Eight sets of page tables (`SETS_AT`, 1 KiB each: the level 1 table and the level 2 tables of the program, of the OS with the stack, and of the heap), one for each program that can run (`SET_OWNERS`). The boot writes the entries that every program has; a start writes only the program's pages, an end clears only what the program used.

**Big blocks.** The RAM above the OS's tables is a pool of 16K blocks (`preempt.blocks.ts`, `POOL3`, as on OS 2: src/features/memory/VM.md), mapped as one large page when a program first touches a 16K part of its big heap. The idle kernel clears them ahead (state `Cleaning` while it does, without the lock). When the small frames run out, a free block is split. Free blocks are `FREE_BLOCK_FRAME` in the frame map.

**Memory runs out.** A program that needs a frame or a block when none is free waits (`MEM_WAIT` in `PCB.WAIT`), its core takes another one, and `kmwake` wakes it when a job ends or a block is clean. A job is not started while others run and fewer than three blocks are free, so the programs that run seldom all end up waiting. When they do, the last one to wait gives its memory back and goes to the queue again (`REQUEUED` in `KSLOT.DEAD`); it starts again when it has the machine to itself. Only a program that has the machine to itself and still finds no memory is killed.

**An idle core does not spin.** With nothing to run it notes itself in `IDLE` and parks with its timer off; the core that makes a program ready wakes the lowest idle one by an IPI (the first threads of the cores come first).

**Costs (measured, a lone network job from offer to pay, level 13 parts).** `cli.log` 9 ticks on several cores; the overhead over OS 2 is 1 to 2 ticks a job. What each OS earns is in "What an OS earns" below.

**Limits.** Four programs on one core (the job table has 56 slots); programs share nothing; no priorities; the TLB is flushed on every switch (no address-space ids yet).

### Preemption on every core (multicore `os3`)

A CPU with more than one logical core (`cpuLogicalCores()` = cores x threads, up to `MAX_LCORES` = 8) boots a different image, `KERNEL_IMAGE_PRE_SMP` (`kernelSource` with `pre` and `smp`; the single-core image is byte-identical to before). Program slots become `max(programSlots, min(8, 2 x logical cores))`. Test: `src/features/cpu/sim/multicore/smp3.test.ts`.

- **One ready list under one lock.** The contexts are the same nine PCBs; `PCB.CORE` holds the core running it plus one, 0 when none does (`MEM_WAIT`: none may take it). The scheduler (`kpick`) takes the big kernel lock `LOCK3` (`klk`/`kuk`: read until free, then `amoswap`), takes the kernel's context when `KWORK` is set and no core has it, else the program that ran last here if it was only interrupted (`PC_NEXT`), else the free one with the fewest slices used, one that ran here last before the others. Nothing claimable: the core notes itself in `IDLE` and parks.
- **The kernel's context runs on any core.** `ROW_BASE` is 0 for it and the core number for a program, so each core's program writes its own display row and the row copy to and from the PCB follows. `kalloc` and `kfreeown` take the lock inline (interrupts are off wherever they run).
- **Per-core entry points.** Each core has its own interrupt vector words (`KERNEL_TVEC + 4c`, `KERNEL_PVEC + 4c`) and a block of scratch words (`PCORE + 64c`: the handlers' borrowed registers, the running PCB, the program to go on with). Core 0 sends an IPI to the others once it is up (`kmain`); a parked core wakes into `k3entry`, sets its vectors, MMU and timer and idles. A fault kills the program on whichever core it ran.
- **Contention.** A lock spinner must not use `amoswap` in its loop (the atomics go to the shared L2 port and starve the holder). On a switch-on-miss CPU a spinner never misses, so the in-order engine hands the pipeline to another ready thread after `THREAD_TIMEOUT` (24) cycles (src/features/cpu/ENGINES.md).

On a server OS 3 and OS 4 run up to 32 programs, with kernel images of their own: [`SOCKETS.md`](../cpu/SOCKETS.md) "The operating systems".

## OS 4: threaded programs (`KERNEL_IMAGE_THR`)

`os4` is the multicore `os3` (above) plus programs that run on several cores at once (src/features/cpu/MULTICORE.md section 7). `kernelSource({ paged, pre, smp, thr })` with `thr` builds `KERNEL_IMAGE_THR`; `kernelImageFor(4)` returns it on any CPU. Program slots are `max(8, ...)`: 8 jobs at once, at most 8 contexts in all (`MAX_THREADS_PER_JOB`).

- **The header.** A program that wants T > 1 threads starts with the nop `addi zero, zero, T` (`Built.threads`, `GenMeta.threads`, src/features/jobs/GEN.md). `kstart` reads T from the first image word (the nop's immediate), stores it in `KSLOT.LIVE`, and takes T free contexts (fewer free: the job waits in the queue). Every context's `PCB.SLOT` is the job's slot record, so the contexts of one job share the set of page tables (`PCB.TABLE`). The contexts are made first and thread 0's `PCB.SLOT` last, so the scheduler never runs half a job.
- **Thread k** starts at the program's entry with `a0 = k`, `a1 = T` and its stack top at `threadStackTop(k)` (thread 0: 0x10000, thread k: `0x80000 + k * 0x1000`, a mapped page demand-faulted like any other); `PCB.TIDX` is k. Threads share the address space, so they meet with `amoadd` and flags; the sync words sit at `THREAD_SYNC` (0x7f00) in the heap.
- **Ending.** A thread that ends (the hosted `jump ROM_DONE_VECTOR`, `kdone`) ends only its own context: `KSLOT.LIVE` is decremented under the lock, and the thread that brings it to 0 frees the frames, copies the display row of thread 0 into the result, and sets the slot to Result. The result text is thread 0's row (the other threads' rows are not copied).
- **Faults.** A fault in any thread (`kfault`) sets `KSLOT.DEAD`, counts one fault, writes SEGFAULT as the result, and ends every context of the job that is not running on another core; a running thread of a dead job ends itself at its next timer interrupt (`kthrdead`). The job is done when `LIVE` reaches 0, so contexts, frames and the claim are given back.
- **Affinity.** `PCB.LAST` is the core a context ran on last. At equal use `kpick` prefers a context whose `LAST` is this core or that never ran (`KMIGR` counts the others). A job wakes one idle core for a lone thread and all of them for several.
- **Second threads help, they do not take programs.** On a processor where a second thread only runs while the first one waits for memory (`cpu3t`, `cpu5s`), two programs on one core share 16 cache lines and one TLB, and both are slow. So a second thread there takes only the extra threads of a job of several (`JOB_CORES` in `kernel/shared.ts`, a mask in the boot header's `THREAD_SLOTS` word, from `CpuShape.good`). Measured on level 14 with a full queue, 4 seeds: `cpu5s` earns 19% more, `cpu3t` the same. On `cpu5h` both threads are in the pipeline at once, and there the rule costs 38%, so all its threads take programs. A server's kernel and OS 3 have no such rule.
- **The timer slice is longer on OS 4** (20000 cycles, against 5000 on OS 3): eight programs that all take the lock each slice keep it busy (level 14, `cpu5s`: 5000 cycles earn 14 percent less). `kfreeown` holds the lock only to move the allocator's hint down: the list of an ended job is nobody else's, so other cores do not wait for it. The hpc kinds (src/features/jobs/JOBS.md) run on this kernel.
- **The page-fault handler runs under the big lock** (two threads of one job may fault on the same page): it rechecks the PTE after taking the lock and goes on if the other thread mapped it (`kalloc_nl`, the allocator without its own lock).
- **Tests:** `src/features/cpu/sim/multicore/threads4.test.ts` (two threads on a dual core, threaded and plain jobs together, more threads than cores, determinism, a fault kills the job), `src/features/cpu/sim/multicore/threadjob.test.ts` (bare cores on every engine), `src/features/cpu/sim/ref/threads.test.ts` (interleavings).

## The watchdog

A bit flip can turn a job into one that loops for ever. Every OS kills a job that runs far past its expected time, by the same path as a job that broke a rule: the result is `SEGFAULT`, the client does not pay, and the log says "timeout: ... ran far past its expected time and was killed by the OS". A PC without an OS has no watchdog.

**The limit** comes with the job, in CPU cycles (`jobLimit`, `src/features/economy/sim/jobLimit.ts`), as a volunteer-computing server sends one: the instructions of the client's own run, times what the slowest parts of this PC need for one, and more for a job that waits for a card or a TPM. The NIC's segment header (`NicRx.LIMIT`) or the key port (`PCH_REG.KEY_LIMIT`) brings it, and the kernel keeps it in `KSLOT.LIMIT`. 0 is no limit.

**OS 1 and 2** (`kernel/watchdog.ts`) set the interval timer to the limit when a job starts and take interrupts until it ends. The interrupt goes to `ktimeout`, which counts the timeout and falls into `kfault`. The handler never goes back to the job, so it saves nothing: OS 1 can do this too, after it switches the memory protection off. Each core of a dual core has its own timer.

**OS 3 and 4** have the timer for the slices already, so `ktimer1` compares the slices a program has used (`PCB.USED`) with its limit. A job is charged for its own time only, not for the time it waits for a core or a card. On OS 4 each thread is checked, and one timeout ends the job.

**`KFAULTS`** counts all kills in the low 15 bits and the timeouts above them (`KFAULT_LATE` each), so the host can log the right reason.

**No honest job comes near its limit.** Every kind of job ran alone and with others, at scales 1 to 16, with the watchdog off; the table has the job that came nearest on each PC. With the watchdog on, 65 shifts of 4,000 ticks at levels 4 to 14 had no timeout, and the income stayed within the luck of a seed.

| PC                                                              | Nearest            | Limit against its run |
| --------------------------------------------------------------- | ------------------ | --------------------- |
| OS 1, `cpu0` at its highest clock, `ram0`                       | `npu.deep` by CPU  | 3.9x                  |
| OS 1, `cpu0` at its highest clock, `ram1`                       | `npu.infer` by CPU | 3.7x                  |
| OS 1, `cpu0`, `ram3`                                            | `web.upload`       | 3.4x                  |
| OS 1, `cpu1` at its highest clock, `ram0`                       | `npu.deep` by CPU  | 4.5x                  |
| OS 1, `cpu2`, `ram3`, a graphics card                           | `gpu.render`       | 3.4x                  |
| OS 2, `cpu2`, `ram0`                                            | `gpu.render`       | 3.7x                  |
| OS 2, `cpu2d`, four jobs at once                                | `gpu.render`       | 4x                    |
| OS 3, `cpu3t` (two threads a core), six databases at once       | `db.index`         | 5.4x                  |
| OS 4, `cpu3t` (two threads a core), eight databases at once     | `db.index`         | 3.3x                  |
| OS 4, `cpu5s` and `cpu5h`, four jobs at once, with the hpc jobs | `db.index`         | over 5x               |

**Tests:** `src/features/os/sim/watchdog.test.ts` (loops and honest jobs on every image), `src/features/economy/sim/jobLimit.test.ts` (the limit is at least three times the run, on the slowest PCs).

## One card, one job

A GPU or an NPU has one memory and one engine, and a program copies its code and its data in through the card window. Two jobs at once on one card overwrite each other: the card then computes the wrong answer and nothing notices. So the kernel is the driver of the cards (`kernel/cards.ts`), as a real OS is.

- **One owner at a time.** A card has an `OWNER` register: the page table of the job that has it. The MMU stops a program that touches the card of another (`VmFault.Card`, `src/features/memory/VM.md`). A program asks for nothing: its first touch of a free card gives it the card.
- **The next job sleeps** until the card is free. On OS 3 and 4 it waits as one waits for memory, and its core runs other programs. On a dual core with OS 2 the core parks until the IPI of the other one. The time asleep does not count for the watchdog.
- **On a server the kernel hands the card over** (`passCardAsm`). A server runs many jobs at once, so several wait for one card. At the end of a job the oldest one that waits owns the card at once, and only its threads wake. A PC wakes all that wait, and the first one to touch the card gets it.
- **The end of a job, killed or not, resets the card** (`CardCmd.Reset`: the kernel on it stops) and gives it back. The end also closes the job's side of the TPM (`TPM_REG.CLOSE`). Only then does the memory of the job go to the next one.
- **A job has one card.** One that asks for a second is killed, so two jobs never wait for each other. No honest job uses two.
- **OS 1** has no MMU and runs one job at a time. It has no owners, but it resets all the cards and the TPM when it kills a job.
- **The TPM is shared, not owned.** Each program has registers of its own there, and the module runs the commands one after the other. It reads the words through the page table of the program that asked, whatever its core runs by then.

**The cost,** 24 seeds of 2,500 ticks. Before, the client paid for wrong answers too, and a kernel that a second job broke often ended early.

| Level | PC                    | Paid before | Of it for wrong answers | Paid now | For wrong answers |
| ----- | --------------------- | ----------- | ----------------------- | -------- | ----------------- |
| 13    | OS 3, `cpu2d`, `ram5` | $64,621     | $5,171                  | $58,988  | $0                |
| 14    | OS 4, `cpu5s`, `ram5` | $81,422     | $4,474                  | $74,081  | $0                |

**Tests:** `src/features/os/sim/cards.test.ts` (four jobs on one card, a job killed while its card works, two cards for one job, the core that sleeps).

## What an OS earns

Each OS must earn more than the OS before it on the machine it is meant for. Measured on the PC and the job mix of the level where the OS unlocks, with bit flips on and a player who answers each offer that fits; 12 seeds (24 for the first row), 2,500 to 4,000 ticks after the warm-up. Levels 13 and 14 were measured again (2,500 ticks) once a card worked for one job at a time: the PCs with several cores earn 4 to 23% less than with two jobs on one card, whose answers were often wrong. The luck of a seed moves an average by 2 to 5%.

| Level | CPU and RAM                 | OS 1    | OS 2    | OS 3    | OS 4    | Gain           |
| ----- | --------------------------- | ------- | ------- | ------- | ------- | -------------- |
| 8     | `cpu3`, `ram2`              | $30,335 | $33,116 |         |         | +9%            |
| 8     | `cpu2`, `ram2`              | $26,716 | $29,019 |         |         | +9%            |
| 9     | `cpu3`, `ram3`              | $38,129 | $43,977 |         |         | +15%           |
| 9     | `cpu2d` (2 cores), `ram3`   | $32,306 | $52,044 |         |         | +61%           |
| 13    | `cpu3t` (2 threads), `ram5` |         | $42,096 | $54,648 |         | +30%           |
| 13    | `cpu2d` (2 cores), `ram5`   |         | $45,573 | $60,752 |         | +33%           |
| 13    | `cpu4` (1 core), `ram5`     |         | $34,955 | $32,032 |         | -8%            |
| 14    | `cpu5s`, `ram5`             |         | $41,451 | $70,416 | $74,791 | +70%, then +6% |
| 14    | `cpu5h` at clock 2, `ram5`  |         | $35,003 | $61,452 | $66,427 | +76%, then +8% |

- **On one core OS 3 earns less than OS 2:** the slices and the switches cost cycles, and one core has nothing to share. The purchase text says so.
- **The hpc jobs need OS 4.** On OS 2 and OS 3 their offers run out, with no penalty. Such a job holds 2, 4 or 8 threads, and its pay (`payMul` 3) counts them: with 1.3 a machine earned about a tenth of what web jobs gave it in the same time, so the compute way fell behind. Measured after that change and the whole-core rule (`cpu5s`, `ram5`, level 14, 8 seeds, 3,000 ticks): OS 3 $2,343 a minute of play, OS 4 $3,179 (+36%; +13% with a `payMul` of 1.3). The rows of level 14 above are older.
- **The line for the player** is `OsSpec.gain` (the shop, the inventory card, the PC builder and the OS monitor). Measure again and correct it when a kernel, the pay or the job mix changes.
- **Test:** `src/features/os/sim/worth.test.ts` (heavy) checks the order on two seeds, on the PCs where the gain is well above the luck of a seed.
- **Tried, no gain:** shortest job first, NIC interrupts on OS 2, no transmit-done interrupts.
