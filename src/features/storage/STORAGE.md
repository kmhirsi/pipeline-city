# The drives of a server

What a server does with its drives, and how its parts wear out. The drives themselves, the file system and the RAID module of a PC are in [`OS.md`](../os/OS.md). A PC has none of this: its numbers do not change.

## Hot swap

- A drive goes into a `drive-bay`, or comes out, while the server runs (`hotSwap` in `boardPower.ts`; the fans and the supplies too). The bus and the OS follow in the same tick (`drivesChanged`). A new drive is unformatted. Each start formats the drives that hold nothing and were never formatted (`formatBlank` in `os.ts`), and so does a press that fits one into a server that runs; one that goes in by hand into a running server waits for the player. A drive with anything on it is never touched.
- `pullOf(device)` says what a pull does: `why` it must stay, or what it `loses`. A pull that loses datasets is refused until the message has `confirm`. The card of the part asks with a second press. A drive of a PC with files of clients asks in the same way (`StorageSnap.pull`), also when its OS is taken off, and no swap takes its place. The OS drive stays, and so does the last good drive of the set that the OS is on.
- A dead part, or one that wears out, does not go back on the shelf: it is scrapped (`shelve`).

## Drive sets

The storage controller of the server board makes one drive of several. `SetDisk` (`sim/setDisk.ts`) is a `Disk` with a ledger of its own, so the OS, the contracts, the spool and the bus port use a set as they use a drive. Its id is `set0` to `set3`, and it sits on the port of one of its bays. The drives must be of one model.

| Set    | Drives    | Room            | Can lose | Reads for clients at a time | Write                                     |
| ------ | --------- | --------------- | -------- | --------------------------- | ----------------------------------------- |
| Mirror | 2         | 1 drive         | 1 drive  | 2                           | as one drive                              |
| Parity | 3 or more | all but 1 drive | 1 drive  | one for each drive          | slow: old data and old parity first (2 x) |

- The queue of a set is the drive's own queue times the drives that work.
- **Make one** (`makeDriveSet`): a mirror takes over what the OS drive (or the fullest one) holds, while the server uses it, and copies it to the other drive. Parity starts empty, so the OS cannot be on one of its drives. Datasets on a drive that is wiped need `confirm`.
- **States** (`SetState`): `ok`; `degraded` (a drive is gone: it works, nothing protects it, a mirror reads as one drive and parity as half of its drives); `rebuilding`; `failed` (one drive too many went: the data is lost, and a new drive does not bring it back).
- **Rebuild** (`rebuildTick`): a new drive in the bay fills up from the others. The rebuild takes a quarter of the drives' time (`REBUILD_SHARE`), so clients get three quarters. It needs power, not the OS. A SATA SSD of 64 KB takes 2,048 ticks (8.5 minutes at 1x), an NVMe drive of 128 KB 598 ticks.
- **Hot spare** (`setSpareBay`): the drive in that bay waits, unused. When a drive of any set dies, the spare takes its place in the same tick, and the dead one's bay is the spare bay from then on.

Measured: the share of missed reads with six busy contracts on one drive or set (`missedShare` in `sim/drives.testkit.ts`; 3,000 ticks). The reads do not depend on the model of the drive.

|                | Healthy | One drive dead | Rebuilding |
| -------------- | ------- | -------------- | ---------- |
| One drive      | 57 %    | all            |            |
| Mirror         | 10 %    | 57 %           | 74 %       |
| Parity, 4 bays | 0 %     | 57 %           | 74 %       |

Web clients read from the OS drive: its limit (`DISK_NET_MBPS`) goes up by the same number, so a mirror of SATA SSDs gives 800 Mbit/s in the place of 400. The player sees it only when the plan and the network card are faster than the drive.

## Parts that wear out

All the numbers are in `src/features/board/sim/serverWear.ts`; `game/serverCare.ts` runs them. **The rate is one number: `MEAN_TICKS`** (28,800 ticks with power: 8 hours of game time, 2 hours at 1x).

- Each server has one clock with its own random stream, from its seed. The wait is half of the mean to one and a half of it. Only the first wait of the first server is shorter (`FIRST_WAIT`, 40 to 55 minutes at 1x): the player sees the first sign at about minute 90 to 110 of levels 12 to 18, before the room is full.
- One part at a time. The clock stands still while a part wears out, and no drive is chosen while a set has no protection. More drives do not mean more events: the kind comes first (drive 3, fan 2, supply 2, memory 1 of 8).
- A part with `life: n` (KAME) lets the event pass n - 1 of n times: the wait starts again (`nextWorn`).
- From the first sign to the end it takes `WARN_TICKS` (30 minutes at 1x with power). `InstalledDevice.worn` goes from 0 to 1. The part works until then, and it says so:

| Part         | The sign                              | At the end                                         |
| ------------ | ------------------------------------- | -------------------------------------------------- |
| Fan          | it turns slower, to half of its air   | dead: the others turn faster                       |
| Supply       | its ripple goes up to the limit       | dead: the other one takes the load                 |
| Drive        | new bad cells, first where no file is | dead: a set goes on, a single drive loses its data |
| Memory stick | more and more errors, all corrected   | dead: the server starts again without it           |

- The worst case for a player who does nothing is a server that runs on less. A supply or a fan alone does not stop it, if it had two supplies and all fans.
- A new part ends the trouble. A part that wore out has `burnt` and `worn`; a part that heat killed has `burnt` alone.
- Sandbox: `failPart {deviceId, stage}` with `warn` (halfway), `dead` or `ok`. The buttons are on the card of the part. `repairAll` mends everything.

## The snapshot

All of it is absent on a PC, and on a server that does not have it.

- `devices[]`: `burnt`, `worn` (0 to 1) and `sign` (the words of the sign).
- `storage[]`: the fitted drives first, each with `bay {role, set?, state, built, pull}`. `role` is `loose`, `member` or `spare`; `state` is `ok`, `worn`, `rebuilding`, `unfit` or `dead` (the light of a caddy). A member's `busy` and `bytesRead` are its share of the set's. Then one entry for each set: its `deviceId` and `slot` are the set's id, and `members` lists its bays.
- `driveSets[]`: `id`, `kind`, `name`, `state`, `rebuilt` (0 to 1), `port`, `bays`, `capacityBytes`, `readRate`, `hasOs`. `spareBays`: the bays kept for a spare.
- `MachineWarning` has the kinds `wear` (a part dies soon) and `raid` (a set with no protection, or no data). The alerts are `wearing`, `burnt`, `set-degraded` and `set-failed` (`board/sim/alerts/serverRun.ts`, `server.ts`).

Messages: `makeDriveSet {kind, bays, confirm?}`, `dropDriveSet {id, confirm?}`, `setSpareBay {bay, on}`, `uninstall {deviceId, confirm?}`, `failPart {deviceId, stage}`. The player finds the sets on the OS window's disk page (`ui/DriveBays.tsx`).

The save: [`SAVE.md`](../../worker/SAVE.md) "Parts of a server".

## Tests

`sim/setDisk.test.ts` (what is lost, by kind and state), `sim/driveSets.test.ts` (hot swap, sets, spares, contracts), `sim/driveSnap.test.ts` (snapshot, alerts, messages), `board/sim/serverWear.test.ts`, `board/sim/game/serverCare.test.ts`, `worker/game/saveServer.test.ts`.
