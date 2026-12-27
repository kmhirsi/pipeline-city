// Game feature: the drives as the OS sees them. On a PC they are the fitted drives. On a server a drive set is one drive in the place of its members, and a hot
// spare is none (../STORAGE.md). Every export is a `Game` method (see game.ts).

import { clockToRate, deviceSpec, isServer } from '@/features/board/sim';
import type * as boardSimTypes from '@/features/board/sim';
import { placeName } from '@/features/board/sim/serverWear';
import type { Game } from '@/worker/game/game';
import { driveSpec, setLabel, volumeOf } from './driveSet';
import type * as driveSetTypes from './driveSet';

type Dev = boardSimTypes.InstalledDevice;

/** The drive in a bay that a set can use: alive, plain, and with room for its part. */
function usableIn(g: Game, bay: string | undefined, spec: string): Dev | undefined {
  const d = g.board.devices.find((x) => x.slot === bay && x.burnt !== true),
    s = d && deviceSpec(d),
    want = driveSpec(spec);
  return s?.kind === 'storage' && s.mirror !== true && s.capacityBytes >= want.capacityBytes ? d : undefined;
}

/** The set that a bay belongs to. */
export function setOfBay(this: Game, bay: string): driveSetTypes.DriveSet | undefined {
  return this.driveSets.find((s) => s.bays.includes(bay));
}

/** Every drive that the OS sees, dead ones too. */
export function osDrives(this: Game): Dev[] {
  const fitted = this.board.devices.filter((d) => deviceSpec(d).kind === 'storage');
  if (this.driveSets.length === 0 && this.spareBays.length === 0) {
    return fitted;
  }
  const own = fitted.filter((d) => !this.setOfBay(d.slot) && !this.spareBays.includes(d.slot));
  return [...this.driveSets.map((s) => volumeOf(s)), ...own];
}

/** The drive with this id, as the OS sees it: a fitted drive or a set. */
export function osDrive(this: Game, id: string): Dev | undefined {
  const set = this.driveSets.find((s) => s.id === id);
  return set ? volumeOf(set) : this.board.devices.find((d) => d.id === id);
}

/** What the player calls a drive: its spec's name, or the set's. */
export function driveName(this: Game, d: Dev): string {
  const set = this.driveSets.find((s) => s.id === d.id);
  return set ? setLabel(set) : deviceSpec(d).name;
}

/** A dead or missing member gives its place to the first hot spare, and its bay is the spare's from now on. */
function takeSpare(g: Game, set: driveSetTypes.DriveSet): void {
  for (const [k, m] of set.disk.members.entries()) {
    const n = m.disk ? -1 : g.spareBays.findIndex((bay) => usableIn(g, bay, set.spec) !== undefined),
      spare = g.spareBays[n],
      dead = set.bays[k],
      dev = usableIn(g, spare, set.spec);
    if (spare !== undefined && dead !== undefined && dev) {
      g.spareBays[n] = dead;
      set.bays[k] = spare;
      set.disk.place(k, g.diskFor(dev));
      g.note('install', `${setLabel(set)}: the spare in ${placeName(spare)} takes the place of ${placeName(dead)}`);
    }
  }
}

/** Says the new state of a set. */
function sayState(g: Game, set: driveSetTypes.DriveSet): void {
  const name = setLabel(set),
    { state } = set.disk;
  if (state === 'degraded') {
    g.note('fault', `${name} lost a drive: it runs on, but the next one that goes takes the data with it`);
  } else if (state === 'failed') {
    g.note('fault', `${name} lost more drives than it can: its data is gone`);
  } else if (state === 'rebuilding') {
    g.note('install', `${name} puts its data on the new drive`);
  } else {
    g.note('install', `${name} is whole: the new drive is installed`);
  }
}

/** Compares each set with the drives that are in its bays now: a drive that went, a new one, a spare that steps in. */
function syncSets(g: Game): void {
  for (const set of g.driveSets) {
    const was = set.disk.state;
    let gone = false;
    for (const [k, bay] of set.bays.entries()) {
      const dev = usableIn(g, bay, set.spec),
        disk = dev ? g.diskFor(dev) : null,
        before = set.disk.members[k]?.disk ?? null;
      if (disk !== before) {
        set.disk.place(k, disk);
        gone ||= before !== null;
      }
    }
    if (gone) {
      set.disk.settle();
    }
    if (!set.disk.failed) {
      takeSpare(g, set);
    }
    if (set.disk.state !== was) {
      sayState(g, set);
    }
  }
}

/** Attach each working drive to its port (a burnt or removed drive drops off the bus). A burnt drive loses every dataset on it. */
export function syncStorage(this: Game): void {
  syncSets(this);
  const drives = this.osDrives();
  for (const d of drives) {
    if (d.burnt === true) {
      this.disks.get(d.id)?.fs.loseKind('dataset');
    }
  }
  for (const port of this.ports) {
    const d = drives.find((x) => x.slot === port.name && x.burnt !== true);
    port.attach(d ? this.diskFor(d) : null);
  }
}

/** The clock of a set is the slowest of its drives', whatever sits in the bay of its port. */
export function setClock(this: Game, set: driveSetTypes.DriveSet, useThermal: boolean): number {
  const clocks = set.bays
    .map((bay) => usableIn(this, bay, set.spec))
    .filter((d) => d !== undefined)
    .map((d) => (useThermal ? this.thermal.effectiveClock(d.id) : (d.clock ?? 0)));
  return set.disk.failed || clocks.length === 0 ? 0 : Math.min(...clocks);
}

export function syncSetRates(this: Game, useThermal: boolean): void {
  for (const set of this.driveSets) {
    this.machine.clock.setRate(set.port, clockToRate(this.setClock(set, useThermal)));
  }
}

/** One tick of the sets' rebuilds: the controller works on them while the server has power. */
export function rebuildTick(this: Game): void {
  const work = this.powered ? this.driveSets.filter((s) => s.disk.state === 'rebuilding') : [];
  for (const set of work) {
    const rate = this.baseRates.get(set.port);
    set.disk.rebuild(rate ? (rate.mul * this.cfg.cpuCyclesPerClock) / rate.div : 0);
    if (set.disk.working === set.bays.length) {
      sayState(this, set);
    }
  }
}

/** Drives of a server came or went: the bus and, while it runs, the OS follow at once. A PC changes its drives only while it is off. */
export function drivesChanged(this: Game): void {
  if (!isServer(this.board)) {
    return;
  }
  this.syncStorage();
  const drives = this.osDrives();
  for (const id of this.mounts.keys()) {
    if (!drives.some((d) => d.id === id && d.burnt !== true)) {
      this.mounts.delete(id);
    }
  }
  if (!this.powered || !this.osPort()) {
    return;
  }
  for (const d of drives.filter((x) => x.burnt !== true && !this.mounts.has(x.id))) {
    const phase = this.diskFor(d).mount === 'unformatted' ? 'unmounted' : 'mounted';
    this.mounts.set(d.id, { phase, scanTicks: 0, repairTicks: 0, left: 0 });
  }
}
