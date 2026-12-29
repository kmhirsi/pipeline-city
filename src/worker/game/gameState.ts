// The part of `Game`'s state that starts the same on every machine: its counters and its side of the network. `game.ts` holds the rest and the
// constructor; the feature files share all of it, so none is private. What the machines share is in `business.ts`; its fields (`shared.ts`) read as the machine's own.

import type { WearClock } from '../../features/board/sim/serverWear';
import type { DriveSet } from '../../features/storage/sim/driveSet';
import type { RttEstimate } from '../../features/network/sim/transport';
import type { Business } from './business';
import { shareBusiness } from './shared';
import type * as shared from './shared';
import type * as gameInternal from './internal';

// oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type, typescript/no-unsafe-declaration-merging -- the merge types the accessors that `shareBusiness` puts on the prototype
export interface GameState extends shared.SharedState {}

// oxlint-disable-next-line typescript/no-unsafe-declaration-merging -- see above
export class GameState {
  /** The business this machine works for. */
  readonly biz: Business;

  /** Meters of this session for the machine's summary (summary.ts): what it earned lately, and how busy its cores are (0 to 1). Not saved. */
  recentPay: { tick: number; pay: number; programs: number }[] = [];
  loadAvg = 0;
  /** What it has done since the game was loaded: the jobs it delivered and the money they brought. Not saved: the page adds it to the player's story (site/ui/finale/story.ts). */
  readonly made = { jobs: 0, money: 0 };

  errors = 0;
  /** Memory faults the OS has handled, and how many the MPU had counted at the last check. */
  faults = 0;
  mpuSeen = 0;
  /** An instruction faulted with nobody to take it (`Machine.hub.onFault`): settled at the end of the machine's tick. */
  trap: string | null = null;
  /** Why the CPU of a machine without an OS stopped, until the next power-on or null. */
  halt: string | null = null;
  eccCorrected = 0;
  bitFlips = 0;
  powered = false;
  /** Base ticks until a machine that is off for a change of parts starts by itself (`partsSwap.ts`); 0: nothing starts it. Not saved: a game loads with its machines off. */
  startsIn = 0;
  /** It takes no new clients: the player wants to change it (`network/sim/drain.ts`). A start of the machine ends this. Saved with the fleet. */
  draining = false;

  /** The pages the running program has written to outside the OS and its own image, and the key it belongs to (memory.ts). */
  claimed = new Set<number>();
  claimKey = -1;
  /** Consecutive snapshots a health check has failed on (memory.ts). */
  leakSeen = 0;
  timerSeen = 0;

  // ---- network state (docs/NETWORK.md) ----
  /** Where the ethernet cable is plugged: "board", a NIC device id, or null. */
  lan: string | null = null;
  /** Where the video cable's PC end is plugged: "board" (the rear HDMI port) or the slot of a GPU card ("pcie1"). */
  video = 'board';
  downloads: gameInternal.Transfer[] = [];
  /** Finished downloads in the NIC rx window (RAM) waiting to be written to the spool. */
  rx: gameInternal.Key[] = [];
  /** Jobs written to the spool on the drive, in ingest order (survive power loss). */
  spool: gameInternal.Key[] = [];
  /** The OS menu's spool settings (docs/OS.md "OS menu"): most queue slots wanted (null: as many as the OS allows) and the drives that hold none. Saved. */
  osCfg: {
    spoolSlots: number | null;
    spoolOff: string[];
    spoolAlloc: Record<string, number>;
    dataReserve: Record<string, number>;
  } = { spoolSlots: null, spoolOff: [], spoolAlloc: {}, dataReserve: {} };
  /** Where the queue slots are now: per drive, how many (set by `layoutSpool` at power-on). Not saved. */
  spoolPlan: { deviceId: string; slots: number }[] = [];
  uploads: gameInternal.Transfer[] = [];
  /** Spooled jobs the kernel does not know (a boot wiped its table): the NIC replays their program from the spool, nothing crosses the wire. RAM: lost on power loss. */
  restores: gameInternal.Transfer[] = [];
  /** The wire between the senders and the NIC (RAM-like: lost with the link): segments on their way to the NIC's input, acknowledgements on their way back. */
  wireQ: gameInternal.WireSegment[] = [];
  wireAcks: gameInternal.WireAck[] = [];
  /** What the senders have done since the game started (the transport's counters, not saved): segments put on the wire, the resends among them, segments the wire lost, timeouts. */
  netWire = { sent: 0, resent: 0, lost: 0, timeouts: 0 };
  /** The round trip the senders have measured to this machine (the smoothed time and its deviation), shared by the downloads of the link; null until the first download. RAM-like: lost with the link. */
  netRtt: RttEstimate | null = null;
  link: gameInternal.Link = {
    state: 'no-device',
    reason: 'no ISP plan',
    port: { kind: null, deviceId: null, mbps: 0 },
    router: null,
    isp: null,
    bw: { downMbps: 0, upMbps: 0, clients: 0, binding: null },
  };
  netCount = { delivered: 0, downloaded: 0, uploaded: 0, lost: 0 };
  /** The frames the uplink port has received and sent since the game started (fractions kept; counted from the bytes the transfers move, `network.ts` `countFrames`). Not saved. */
  netFrames = { rx: 0, tx: 0 };

  /** The drive sets of a server's storage controller, and the bays whose drive waits as a hot spare (features/storage/STORAGE.md). */
  driveSets: DriveSet[] = [];
  spareBays: string[] = [];
  /** When the next part of a server starts to wear out (serverWear.ts); null until it runs, and always on a PC. */
  wear: WearClock | null = null;

  constructor(biz: Business) {
    this.biz = biz;
  }
}

shareBusiness(GameState.prototype);
