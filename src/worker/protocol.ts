// Messages between the main thread and the sim worker. Keep this file
// free of DOM and Pixi imports: it is shared by both sides.

/* oxlint-disable import/max-dependencies -- the messages gather one type from each feature */

import type { MachineSummary, Snapshot } from './game/game';
import type { Save } from './game/save';
import type { PlaceId } from './game/site/places';
import type { GearKind, RackId } from './game/site/racks';
import type { AcceptRule, RuleId } from '../features/economy/sim/acceptBook';
import type { Balancing } from '../features/network/sim/balancer';
import type { RemoteAct } from '../features/network/sim/controller';
import type { ClientType } from '../features/network/sim/ports';
import type { UplinkPart } from '../features/network/sim/uplink';
import type { SetKind } from '../features/storage/sim/setDisk';
import type { CircuitId, Outlet } from '../features/site/sim/types';
import type { FitPart } from '../features/board/sim/game/partsSwap';
import type { AirConOrder } from '../features/site/sim/siteCommands';
import type { CrashReport } from './crash';

export type { MachineSummary, Snapshot } from './game/game';
export type { CrashReport } from './crash';
export type { FitPart } from '../features/board/sim/game/partsSwap';
/** The current save shape (older versions are migrated on load). The old name is kept for the main thread. */
export type SaveV1 = Save;

/**
 * Speed as a multiplier of base ticks per second (0 = paused). The player sees it divided by 4: the pace the game is
 * designed around (4 ticks a second) is "1x", so 1, 2, 4, 8, 12 read as 0.25x, 0.5x, 1x, 2x, 3x.
 */
export type Speed = 0 | 1 | 2 | 4 | 8 | 12 | 16 | 64;
export const SPEEDS: Speed[] = [0, 1, 2, 4, 8, 12];
/** The sandbox also offers 4x and 16x on screen (the host refuses 64 in a campaign game). */

type Command =
  /** Start (or restart) the sim, from a save if given, else a new game with `seed`. */
  | {
      type: 'init';
      save?: SaveV1 | null;
      seed?: number;
      sandbox?: boolean;
      preassembled?: boolean;
      maxed?: boolean;
    }
  | { type: 'setSpeed'; speed: Speed }
  /** While paused: run the machine for this many CPU cycles (1 to 100000) or for one whole base tick. Replies with a snapshot. */
  | { type: 'step'; cycles: number }
  | { type: 'stepTick' }
  /** While paused: tick the card in a PCIe slot (`pcie0`...) for this many of its cycles (1 to 100000). Replies with a snapshot. */
  | { type: 'stepGpu'; slot: string; cycles: number }
  /** Follow a logical core of a multicore CPU: the snapshot's `pipe` (the die's detail, the Trace panel) is its hardware core's. Replies with a snapshot. */
  | { type: 'viewCore'; core: number }
  /** Buy a part: it goes to the inventory, not into the machine. A whole PC (`pc2`) or a rack waits there too, off, for `placePc` or `placeRack`. */
  | { type: 'purchase'; id: string; n?: number | undefined }
  /** `more`: other parts of the same kind, sold in the same go. */
  | { type: 'sell'; invId: string; more?: string[] | undefined }
  /** Sell the machine that the message names, or a rack with its servers: with all the parts, or with the parts kept in Parts (`keep`). */
  | { type: 'sellWhole'; rack?: RackId | undefined; keep: boolean }
  /** Take the last purchase or sale back (for some seconds). */
  | { type: 'undoDeal' }
  /** Take a part out of the queue of installs waiting for the running job (all of them without `invId`). */
  | { type: 'cancelSwap'; invId?: string | undefined }
  /** Fit the parts that wait now: the jobs at work start over (`Snapshot.swapWait`). */
  | { type: 'hurrySwap' }
  | { type: 'setCpuClock'; clock: number }
  | { type: 'setRamClock'; deviceId: string; clock: number }
  | { type: 'powerCycle' }
  // Assembly and keys (docs/ASSEMBLY.md). Each replies with a snapshot, plus an error message if it was refused.
  | { type: 'install'; invId: string; slotId?: string | undefined }
  /** Several parts in one go: one power cycle for all. */
  | { type: 'fitParts'; parts: FitPart[] }
  /** The next step in one press: buys the part (`id`: its spec; not when one lies in Parts) and fits it, or takes the part of a place out. The machine starts again by itself. */
  | { type: 'buyFit'; id: string; slotId?: string | undefined }
  | { type: 'takeOut'; slotId: string }
  /** `confirm` accepts losing the datasets on a drive. */
  | { type: 'uninstall'; deviceId: string; confirm?: boolean | undefined }
  /** `port` is for the ethernet cable ("lan"): "board" or a network card's device id (default: the board jack). The lan cable can be plugged while the machine is on. */
  | { type: 'connectCable'; cable: string; port?: string | undefined }
  /** `off`: a machine that runs on the cable is switched off first. */
  | { type: 'disconnectCable'; cable: string; off?: boolean | undefined }
  | { type: 'powerButton' }
  | { type: 'plugKey'; keyId: number }
  | { type: 'ejectKey' }
  /** Decline a waiting job (a tray key, or an ingested key that has not started): small reputation cost, free in the sandbox. */
  | { type: 'declineKey'; keyId: number }
  /** Decline an OS queue row (by key id); the network phase adds offers. */
  | { type: 'declineJob'; id: number }
  // Storage and the OS (docs/OS.md). Installing a drive or an OS uses `install` (an OS takes the storage slot id as slotId).
  | { type: 'uninstallOs'; confirm?: boolean | undefined }
  /** Format a data drive with the OS's filesystem (off only); `confirm` accepts losing datasets. */
  | { type: 'formatDrive'; deviceId: string; confirm?: boolean }
  /** The storage controller of a server (features/storage/STORAGE.md): make a set of the drives in these bays, take one apart (`confirm` accepts losing datasets), keep a bay for a hot spare. */
  | { type: 'makeDriveSet'; kind: SetKind; bays: string[]; confirm?: boolean | undefined }
  | { type: 'dropDriveSet'; id: string; confirm?: boolean | undefined }
  | { type: 'setSpareBay'; bay: string; on: boolean }
  /** OS menu: the most queue slots wanted (null: as many as the OS allows), and whether a drive may hold spool slots. Both apply at the next power-on. */
  | { type: 'setSpoolSlots'; slots: number | null }
  | { type: 'setSpoolDrive'; deviceId: string; on: boolean }
  | { type: 'setSpoolAlloc'; deviceId: string; slots: number | null }
  | { type: 'setDataReserve'; deviceId: string; blocks: number | null }
  /** Accept a cloud-storage contract offer (docs/JOBS.md "Contracts") on the machine that the message names; `deviceId` picks the drive, else the best that qualifies. Ignoring just removes the offer. */
  | { type: 'acceptContract'; offerId: number; deviceId?: string | undefined }
  | { type: 'ignoreContract'; offerId: number }
  /** The data of a contract goes to a drive of the machine that the message names, or stays after all. */
  | { type: 'moveContract'; id: number; deviceId: string }
  | { type: 'cancelMove'; id: number }
  /** A rule that accepts offers for the player: on or off, the least pay, the most at once. */
  | ({ type: 'setAcceptRule'; rule: RuleId } & Partial<Pick<AcceptRule, 'on' | 'least' | 'most'>>)
  /** The page shows the drives of every machine: the next `DRIVE_VIEWS` snapshots carry them (`ContractsSnap.drives`). It asks again while it shows them. */
  | { type: 'showDrives' }
  /** Client orders (docs/MID_GAME.md): take an offer, or give the running order back. */
  | { type: 'acceptOrder'; id: string }
  | { type: 'stopOrder' }
  /** The laptop (features/business): the price for a type of client, a campaign for it (which of the budgets and lengths on offer; one that runs is changed), and its end. */
  | { type: 'setPrice'; client: string; price: string }
  | { type: 'promote'; client: string; budget: number; length: number }
  | { type: 'stopPromotion'; id: number }
  /** Who hands the clients out: all of them are shared (`on`; `balancer`: by the load balancer, else by the router alone), or the player splits the types by hand; `applySplit` splits them as the snapshot suggests. */
  | { type: 'setSharing'; on: boolean; balancer?: boolean | undefined }
  | { type: 'applySplit' }
  /** The router's port table: clients of this type go to the machine the message names, by hand from now on. */
  | { type: 'setPort'; client: ClientType }
  /** The same for one machine or more: more of them share the clients through the load balancer. Then the program itself: put it on the machine that the message names, take it off, and how it shares. */
  | { type: 'setGroup'; client: ClientType; machines: number[] }
  | { type: 'installBalancer' }
  | { type: 'removeBalancer' }
  | { type: 'switchBalancer'; on: boolean }
  | { type: 'setBalancing'; how: Balancing }
  /** The message's machine takes no new clients (`on`), so that the player can change it with no lost job, or takes them again. */
  | { type: 'setDrain'; on: boolean }
  /** The room's power (features/site): switch the breaker of a circuit, plug a supply of the message's machine or the battery supply of a rack into another outlet, set the air conditioner. */
  | { type: 'setBreaker'; circuit: CircuitId; on: boolean }
  | { type: 'setFeed'; supply: number; outlet: Outlet }
  | { type: 'setBatteryCircuit'; rack: RackId; circuit: CircuitId }
  | ({ type: 'setAirCon' } & AirConOrder)
  /** The places of the room (docs/ROOM_PLACES.md): the message's PC, or a rack with all that is in it, goes to a place, or to Parts (null). Only while it is off. */
  | { type: 'placePc'; place: PlaceId | null }
  | { type: 'placeRack'; rack: RackId; place: PlaceId | null }
  /** All the cords of the message's PC that go to the room (the wall, the monitor, the router), in one press. */
  | { type: 'plugRoom' }
  /** The racks (docs/SERVER_RACK.md): buy gear and put it in one (the first free place without `unit`), move gear (a server only while it is off), sell it. */
  | { type: 'rackAdd'; kind: GearKind; rack: RackId; unit?: number | undefined }
  | { type: 'rackMove'; id: number; rack: RackId; unit?: number | undefined }
  | { type: 'rackRemove'; id: number }
  /** A faster uplink for the switch with this gear id. */
  | { type: 'buyUplink'; id: number; part: UplinkPart }
  /** The laptop asks the management controller of the server that the message names: also while the server is off. */
  | { type: 'remote'; act: RemoteAct }
  | { type: 'requestSave' }
  /** The page shows the bytes of the memory: the next `MEMORY_VIEWS` snapshots carry them (`RamMap.image`). It asks again while it shows them. */
  | { type: 'showMemory' }
  // Sandbox tools (docs/SANDBOX.md): refused with a reason outside a sandbox game. Each replies with a snapshot.
  | { type: 'spawnKey'; template: string; scale?: number | undefined }
  | { type: 'clearQueue' }
  | { type: 'repairAll' }
  /** Sandbox: a part of a server starts to wear out (`warn`: it is halfway), is dead, or is good again. */
  | { type: 'failPart'; deviceId: string; stage: 'warn' | 'dead' | 'ok' }
  | { type: 'setReputation'; value: number }
  /** Pin the sandbox rules level (patience, payout, demand, job mix), 1 to 18. */
  | { type: 'setLevel'; level: number }
  /** Sandbox: the job classes that stop arriving on their own (empty = all arrive). */
  | { type: 'setJobClasses'; off: string[] }
  /** Sandbox: the kinds of job (job dex ids) that stop arriving on their own (empty = all arrive). */
  | { type: 'setJobKinds'; off: string[] }
  /** Show this machine: from now on it is the one that sends the full snapshot. Replies with a snapshot. */
  | { type: 'focus'; machine: number }
  /** One machine in full, once, with no change of focus: what a machine out of view is drawn from. Replies with `machine`. */
  | { type: 'readMachine'; machine: number }
  /** Give the machine that the message names a new name. */
  | { type: 'nameMachine'; name: string }
  /** Buy and build one more machine like the one that the message names. It is the machine in view then. */
  | { type: 'copyMachine' }
  /** Start or stop every machine: what cannot start, or would trip a breaker, stays off, and the reply says which and why. */
  | { type: 'powerAll'; on: boolean };

/** A message to the sim. `machine` is the id of the machine it is for: the first one without it. The messages about the whole business do not read it. */
export type ToSim = Command & { machine?: number | undefined };

/** What the worker posts in place of the full `snapshot` message: what is not the same as in the last one (`viewSender.ts`, `app/viewReader.ts`). */
export interface ViewMessage {
  type: 'view';
  machine: number;
  parts: Partial<Snapshot>;
  /** The parts that the snapshot has no more. */
  gone: string[];
  /** The short accounts that changed. */
  machines: MachineSummary[];
  /** The ids of all machines in their order, or null while the list is the same. */
  order: number[] | null;
}

export type FromSim =
  | { type: 'ready' }
  /** `snapshot` is of the machine in view (`machine`, see `focus`); `machines` is the short account of every machine of the business, that one too. */
  | { type: 'snapshot'; snapshot: Snapshot; machine: number; machines: MachineSummary[] }
  | ViewMessage
  /** The answer to `readMachine`: that machine as it stands now. */
  | { type: 'machine'; machine: number; snapshot: Snapshot }
  | { type: 'saved'; save: SaveV1 }
  | { type: 'error'; message: string }
  /** The sim threw while running: it is paused, and the report says where and why (docs/ARCHITECTURE.md "Crash report"). */
  | { type: 'crash'; report: CrashReport };
