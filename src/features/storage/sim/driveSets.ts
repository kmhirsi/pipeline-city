// Game feature: the storage controller of a server board. It makes drive sets, keeps hot spares, and says what is lost when a drive comes out (../STORAGE.md).
// Every export is a `Game` method (see game.ts).

import { deviceSpec, isServer } from '@/features/board/sim';
import type * as boardSimTypes from '@/features/board/sim';
import { placeName } from '@/features/board/sim/serverWear';
import { COPY_OWNER } from '@/features/economy/sim/contracts';
import type { Game } from '@/worker/game/game';
import type { Result } from '@/worker/game/types';
import { driveSpec, SET_IDS, setLabel } from './driveSet';
import type * as driveSetTypes from './driveSet';
import { SetDisk } from './setDisk';
import type * as setDiskTypes from './setDisk';

type Dev = boardSimTypes.InstalledDevice;

/** What a player loses with a drive: `why` refuses, `loses` asks for a second press. */
interface Pull {
  why: string | null;
  loses: string | null;
}
interface SetOrder {
  kind: setDiskTypes.SetKind;
  bays: readonly string[];
  /** The player accepts the loss of the datasets on the drives that are wiped. */
  confirm?: boolean | undefined;
}
const FREE: Pull = { why: null, loses: null };

const datasets = (n: number): string => `${n} dataset${n === 1 ? '' : 's'}`;

/** Files of clients that are still good on a drive or a set. (A copy that is not whole yet is no loss: the old drive has the data.) */
const heldOn = (g: Game, id: string): number =>
  (g.disks.get(id)?.fs.list('dataset') ?? []).filter((f) => !f.lost && !f.owner.startsWith(COPY_OWNER)).length;

const inBay = (g: Game, bay: string): Dev | undefined =>
  g.board.devices.find((d) => d.slot === bay && deviceSpec(d).kind === 'storage');

/** The OS boots from it, or its waiting jobs are on it while the server runs. */
const serverNeeds = (g: Game, id: string): boolean =>
  g.os?.deviceId === id || (g.powered && g.spoolPlan.some((p) => p.deviceId === id && p.slots > 0));

/** Why these bays cannot become a set, or null. */
function setBlock(g: Game, kind: setDiskTypes.SetKind, bays: readonly string[]): string | null {
  if (!isServer(g.board)) {
    return 'only the board of a server has a storage controller';
  }
  if (kind === 'mirror' ? bays.length !== 2 : bays.length < 3) {
    return kind === 'mirror' ? 'a mirror takes two drives' : 'parity takes three drives or more';
  }
  if (g.driveSets.length >= SET_IDS.length) {
    return `the controller keeps ${SET_IDS.length} sets at most`;
  }
  const drives = bays.map((bay) => inBay(g, bay)),
    [first] = drives;
  for (const [k, bay] of bays.entries()) {
    const d = drives[k];
    if (!d || d.burnt === true || bays.indexOf(bay) !== k) {
      return `${placeName(bay)} has no drive that works`;
    }
    if (g.setOfBay(bay) || g.spareBays.includes(bay)) {
      return `the drive in ${placeName(bay)} is a spare or in a set already`;
    }
    if (d.spec !== first?.spec || driveSpec(d.spec).mirror === true) {
      return 'the drives of a set must be of one model, and no RAID modules';
    }
  }
  return kind === 'parity' && drives.some((d) => d?.id === g.os?.deviceId)
    ? 'the OS is on one of these drives, and a parity set starts empty: mirror the OS drive'
    : null;
}

/** The drive whose data a new mirror takes over: the OS drive, else the one with the most datasets, else one that is formatted. */
function leadOf(g: Game, drives: readonly Dev[]): Dev | undefined {
  return (
    drives.find((d) => d.id === g.os?.deviceId) ??
    drives.filter((d) => g.diskFor(d).mount !== 'unformatted').toSorted((a, b) => heldOn(g, b.id) - heldOn(g, a.id))[0]
  );
}

/** What was on the drive `from` is on the set `to` now: the OS, the contracts and the OS menu's settings follow it. */
function rename(g: Game, from: string, to: driveSetTypes.DriveSet): void {
  if (g.os?.deviceId === from) {
    g.os.deviceId = to.id;
  }
  for (const c of g.contracts.filter((x) => (x.machine ?? 1) === g.id && x.deviceId === from)) {
    c.deviceId = to.id;
    c.drive = setLabel(to);
  }
  for (const { move } of g.contracts) {
    if (move?.deviceId === from && (move.machine ?? 1) === g.id) {
      move.deviceId = to.id;
    }
  }
  for (const table of [g.osCfg.spoolAlloc, g.osCfg.dataReserve]) {
    const had = table[from];
    if (had !== undefined) {
      table[to.id] = had;
      Reflect.deleteProperty(table, from);
    }
  }
  g.osCfg.spoolOff = g.osCfg.spoolOff.map((id) => (id === from ? to.id : id));
  g.spoolPlan = g.spoolPlan.map((p) => (p.deviceId === from ? { ...p, deviceId: to.id } : p));
  const mount = g.mounts.get(from);
  if (mount) {
    g.mounts.set(to.id, mount);
  }
}

/** Fills a fresh set: a mirror takes over the lead's data while the server uses it, and the other drives are wiped. */
function fill(g: Game, set: driveSetTypes.DriveSet, drives: { all: readonly Dev[]; lead: Dev | undefined }): void {
  const { disk } = set,
    { lead } = drives,
    old = lead && g.diskFor(lead);
  if (lead && old) {
    const port = g.ports.find((p) => p.media === old);
    disk.adopt(old);
    if (port) {
      port.media = disk; // (the drive stays on the bus: a command in flight ends on the set)
    }
    rename(g, lead.id, set);
  } else {
    disk.mount = (g.os?.spec.fsTier ?? 0) >= 2 ? 'clean' : 'unformatted';
  }
  for (const [k, d] of drives.all.entries()) {
    const member = g.diskFor(d);
    member.format();
    disk.place(k, member, !lead || d === lead ? disk.depth : 0);
  }
}

/**
 * Make a set of the drives in these bays, at any time. A mirror keeps what one of them holds (the OS too) and copies it to the other; parity starts empty.
 * Datasets on a drive that is wiped need `confirm`.
 */
export function makeDriveSet(this: Game, { kind, bays, confirm = false }: SetOrder): Result<{ id: string }> {
  const why = setBlock(this, kind, bays);
  if (why !== null) {
    return { ok: false, reason: why };
  }
  const all = bays.map((bay) => inBay(this, bay)).filter((d) => d !== undefined),
    lead = kind === 'mirror' ? leadOf(this, all) : undefined,
    lost = all.filter((d) => d !== lead).reduce((n, d) => n + heldOn(this, d.id), 0),
    id = SET_IDS.find((x) => !this.driveSets.some((s) => s.id === x)),
    [first] = all;
  if (lost > 0 && !confirm) {
    return { ok: false, reason: `${datasets(lost)} on these drives would be lost: confirm to make the set` };
  }
  if (id === undefined || !first) {
    return { ok: false, reason: 'no room for another set' };
  }
  const { spec } = first,
    set: driveSetTypes.DriveSet = {
      id,
      kind,
      spec,
      port: (lead ?? first).slot,
      bays: [...bays],
      disk: new SetDisk(kind, bays.length, driveSpec(spec)),
    };
  fill(this, set, { all, lead });
  this.disks.set(id, set.disk);
  this.driveSets.push(set);
  this.note('install', `${setLabel(set)} installed on ${bays.length} drives`);
  this.drivesChanged();
  return { ok: true, id };
}

/** Take a set apart: its drives are single and empty again. Datasets on it need `confirm`; the server's own data refuses. */
export function dropDriveSet(this: Game, id: string, confirm = false): Result<{ lost: number }> {
  const set = this.driveSets.find((s) => s.id === id);
  if (!set) {
    return { ok: false, reason: 'no such set' };
  }
  if (this.os?.deviceId === id) {
    return { ok: false, reason: `the OS is on ${setLabel(set)}: uninstall the OS first` };
  }
  if (serverNeeds(this, id) && !set.disk.failed) {
    return { ok: false, reason: `jobs wait on ${setLabel(set)}: power the server off first` };
  }
  const lost = heldOn(this, id);
  if (lost > 0 && !confirm) {
    return { ok: false, reason: `${datasets(lost)} on ${setLabel(set)} would be lost: confirm to take it apart` };
  }
  set.disk.letGo();
  this.driveSets = this.driveSets.filter((s) => s !== set);
  this.disks.delete(id);
  this.note('install', `${setLabel(set)} removed: its drives are single again`);
  this.drivesChanged();
  return { ok: true, lost };
}

/** Keep the drive in this bay (now or later) as a hot spare for every set, or not. */
export function setSpareBay(this: Game, bay: string, on: boolean): Result<{ on: boolean }> {
  const dev = inBay(this, bay);
  if (!this.ports.some((p) => p.name === bay) || !isServer(this.board)) {
    return { ok: false, reason: `no drive bay "${bay}"` };
  }
  if (on && this.setOfBay(bay)) {
    return { ok: false, reason: `the drive in ${placeName(bay)} is in a set` };
  }
  if (on && dev && (this.os?.deviceId === dev.id || heldOn(this, dev.id) > 0)) {
    return { ok: false, reason: `the drive in ${placeName(bay)} holds data: a spare must be empty` };
  }
  const user = this.driveSets.find((s) => s.port === bay);
  if (!on && user) {
    return { ok: false, reason: `${placeName(bay)} is a spare bay while ${setLabel(user)} exists` };
  }
  this.spareBays = [...this.spareBays.filter((b) => b !== bay), ...(on ? [bay] : [])];
  if (on && dev) {
    this.diskFor(dev).format();
  }
  this.drivesChanged();
  return { ok: true, on };
}

/** A member comes out: nothing is lost while the others still have it all. */
function pullMember(g: Game, set: driveSetTypes.DriveSet, disk: setDiskTypes.Member['disk']): Pull {
  const { working, needs, depth, failed, members } = set.disk,
    inStep = members.some((m) => m.disk === disk && m.built >= depth);
  if (failed || !inStep || working > needs) {
    return FREE;
  }
  const name = setLabel(set);
  if (serverNeeds(g, set.id)) {
    return {
      why: `the server runs from ${name}, and this drive has the last copy: let the set rebuild first`,
      loses: null,
    };
  }
  const n = heldOn(g, set.id);
  return n === 0 ? FREE : { why: null, loses: `${name} cannot lose one more drive: ${datasets(n)} would be lost` };
}

/** What is lost when this drive (or set) is wiped or leaves, in words, or null: the files that clients keep on it. */
export function lossOn(this: Game, id: string): string | null {
  const n = heldOn(this, id);
  return n === 0 ? null : `${datasets(n)} on this drive would be lost`;
}

/** What happens to the data when the player takes this drive out of a machine. */
export function pullOf(this: Game, dev: Dev): Pull {
  if (deviceSpec(dev).kind !== 'storage' || dev.burnt === true) {
    return FREE;
  }
  const set = this.setOfBay(dev.slot);
  if (set) {
    return pullMember(this, set, this.disks.get(dev.id) ?? null);
  }
  return { why: null, loses: this.lossOn(dev.id) };
}

/** Why this drive does not come out now, or null. `confirm`: the player accepts the loss. */
export function pullBlock(this: Game, dev: Dev, confirm: boolean): string | null {
  const { why, loses } = this.pullOf(dev);
  return (
    why ?? (loses === null || confirm ? null : `${loses}. To take it out all the same, press Take out on its card`)
  );
}
