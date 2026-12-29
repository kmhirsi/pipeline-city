// The work of a set-up order on a machine that is off: the OS goes on its drive and the files of clients stay (../OS.md "Set up in one restart").
// Plain functions, not `Game` methods.
import * as boardSim from '@/features/board/sim';
import { reachableRamBytes } from '@/features/board/sim/sockets';
import type { Disk } from '@/features/storage/sim/disk';
import type { FsFileRecord } from '@/features/storage/sim/fs';
import { BLOCK_BYTES } from '@/core/sim/memmap';
import type { Game } from '@/worker/game/game';
import type { FitPart } from '@/features/board/sim/game/partsSwap';
import * as specs from './specs';
import type { SetUpBuy, SetUpOrder } from './setupOrder';

type Os = NonNullable<SetUpOrder['os']>;

const KIB = 1024;

const lengthOf = (r: FsFileRecord): number => r.extents.reduce((n, [, len]) => n + len, 0);

const clientFiles = (disk: Disk | undefined): FsFileRecord[] =>
  (disk?.fs.records() ?? []).filter((r) => r.kind === 'dataset');

/** The blocks at the start of a drive that an OS takes: its own, and one waiting job at least. */
const homeBlocks = (os: specs.OsSpec): number => Math.ceil(os.diskBytes / BLOCK_BYTES) + specs.SPOOL_BLOCKS_PER_JOB;

/** The OS that an order means. */
function osOf(g: Game, { invId }: Os): specs.OsSpec | undefined {
  const spec = invId === null ? g.os?.spec : specs.getOsSpec(g.inventory.find((i) => i.id === invId)?.spec ?? '');
  return spec?.later === true ? undefined : spec;
}

/** The board as it is once the parts are in, the ones to buy too, or the first reason that keeps one out. */
export function boardWith(g: Game, parts: readonly FitPart[], buy: readonly SetUpBuy[]): boardSim.Board | string {
  const board = boardSim.boardFromJson(boardSim.boardToJson(g.board)),
    specOf = (invId: string): string => g.inventory.find((i) => i.id === invId)?.spec ?? '';
  for (const { id: specId, slotId } of [...parts.map((p) => ({ id: specOf(p.invId), slotId: p.slotId })), ...buy]) {
    const r = g.placeInto({ board, specId, slotId });
    if (!r.ok) {
      return r.reason;
    }
  }
  return board;
}

/** What the processor and the memory of this board lack for the OS, or null. */
function boardLacks(g: Game, os: specs.OsSpec, board: boardSim.Board): string | null {
  const ram = Math.max(0, reachableRamBytes(board) - g.balancerRam()),
    cpu = boardSim.findDevices(board, 'cpu').find((d) => d.burnt !== true),
    cpuSpec = cpu && boardSim.deviceSpec(cpu);
  if (ram < os.minRamBytes) {
    return `${os.name} needs ${os.minRamBytes / KIB}K of RAM, only ${ram / KIB}K installed`;
  }
  return os.needsMmu === true && (cpuSpec?.kind !== 'cpu' || (cpuSpec.mmu?.tlb ?? 0) === 0)
    ? `${os.name} needs a CPU with an MMU (virtual memory): Tiny-5F or better`
    : null;
}

/** The drive or the set that the OS sees in this place of the board. */
function driveAt(g: Game, board: boardSim.Board, slotId: string): boardSim.InstalledDevice | undefined {
  return (
    g.osDrives().find((d) => d.slot === slotId) ??
    board.devices.find((d) => d.slot === slotId && boardSim.deviceSpec(d).kind === 'storage')
  );
}

/** Why the drive has no room for the OS beside the files of clients on it, or null. */
function roomLacks(g: Game, os: specs.OsSpec, dev: boardSim.InstalledDevice): string | null {
  const name = g.driveName(dev),
    spec = boardSim.deviceSpec(dev),
    fitted = g.osDrive(dev.id)?.slot === dev.slot ? g.disks.get(dev.id) : undefined,
    kept = clientFiles(fitted).reduce((n, r) => n + lengthOf(r), 0),
    home = homeBlocks(os);
  if (dev.burnt === true) {
    return `${name} is burnt out`;
  }
  if (spec.kind !== 'storage' || spec.mirror === true) {
    return `${os.name} cannot boot from a RAID module: it holds data volumes only`;
  }
  if (fitted?.hasLostBlocks(0, home) === true) {
    return `${name} has bad blocks where ${os.name} must go`;
  }
  const blocks = fitted ? goodBlocks(fitted).length : Math.floor(spec.capacityBytes / BLOCK_BYTES);
  return home + kept > blocks
    ? `${name} has no room for ${os.name}${kept > 0 ? ' beside the files of clients on it' : ''}`
    : null;
}

function osLacks(g: Game, ask: Os, board: boardSim.Board): string | null {
  const os = osOf(g, ask),
    dev = driveAt(g, board, ask.slotId);
  if (!os) {
    return ask.invId === null ? 'no OS is installed' : `no inventory item "${ask.invId}"`;
  }
  if (!dev) {
    return `no storage drive in ${boardSim.placeName(ask.slotId)}`;
  }
  if (g.os?.deviceId === dev.id && g.os.spec.id === os.id) {
    return `${os.name} is on this drive already`;
  }
  if (os.fsTier < 2 && [...g.disks.values()].some((d) => clientFiles(d).some((f) => f.lost !== true))) {
    return `${os.name} cannot keep the files of clients: Paged OS 2.0 or better`;
  }
  return boardLacks(g, os, board) ?? roomLacks(g, os, dev);
}

/** Why the order cannot be done with these parts, or null. Asked before the machine goes off, and before money is spent. */
export function setUpBlock(g: Game, order: SetUpOrder, board: boardSim.Board): string | null {
  const gone = (order.drives ?? []).find((d) => !driveAt(g, board, d.slotId));
  if (gone) {
    return `no storage drive in ${boardSim.placeName(gone.slotId)}`;
  }
  return order.os ? osLacks(g, order.os, board) : null;
}

function goodBlocks(disk: Disk): number[] {
  return Array.from({ length: disk.blocks }, (_, b) => b).filter((b) => !disk.blockLost(b));
}

/** The files of clients go to the end of the drive, one after the other, so that the start is free for the OS. Each keeps its id: the contract knows it by that. */
function repack(disk: Disk, files: readonly FsFileRecord[]): FsFileRecord[] {
  const good = goodBlocks(disk),
    total = files.reduce((n, r) => n + lengthOf(r), 0);
  let at = good.length - total;
  return files.map((r) => {
    const extents: [number, number][] = [];
    for (const b of good.slice(at, at + lengthOf(r))) {
      const last = extents.at(-1);
      if (last && last[0] + last[1] === b) {
        last[1]++;
      } else {
        extents.push([b, 1]);
      }
    }
    at += lengthOf(r);
    return { ...r, extents };
  });
}

/** Clears the drive for an OS and puts the files of clients back on it. */
function makeRoom(disk: Disk): void {
  const files = clientFiles(disk),
    bytes = new Map(files.map((r) => [r.id, disk.fs.read(r.id)]));
  disk.format();
  disk.mount = 'clean';
  disk.fs.restore(repack(disk, files));
  for (const [id, data] of bytes) {
    if (data) {
      disk.fs.write(id, data);
      disk.bytesWritten += data.length;
    }
  }
}

/** The OS leaves this drive: the files of clients stay on it, and without one the drive is blank again. */
function leave(disk: Disk): void {
  for (const f of [...disk.fs.list('os'), ...disk.fs.list('spool')]) {
    disk.fs.remove(f.id);
  }
  if (clientFiles(disk).length === 0) {
    disk.format();
  }
}

/** Puts the OS on its drive. The one it replaces goes to Parts. */
function placeOs(g: Game, ask: Os): string | null {
  const why = osLacks(g, ask, g.board),
    spec = osOf(g, ask),
    dev = driveAt(g, g.board, ask.slotId),
    old = g.os;
  if (why !== null || !spec || !dev) {
    return why ?? 'no OS is installed';
  }
  const from = old && old.deviceId !== dev.id ? g.disks.get(old.deviceId) : undefined;
  if (from) {
    leave(from);
  }
  makeRoom(g.diskFor(dev));
  g.osCfg.spoolOff = g.osCfg.spoolOff.filter((id) => id !== dev.id);
  g.formatOs({ os: spec, deviceId: dev.id, keep: true });
  if (old) {
    g.returnSpool(); // (the jobs that waited on the old one go back to the line)
  }
  if (ask.invId !== null) {
    g.removeItem(ask.invId);
    if (old) {
      g.shelveSpec(old.spec.id);
    }
  }
  g.progress.osInstalled = true;
  g.note('install', `${spec.name} installed on ${g.driveName(dev)}`);
  return null;
}

function useDrive(g: Game, slotId: string, use: NonNullable<SetUpOrder['drives']>[number]['use']): string | null {
  const dev = driveAt(g, g.board, slotId);
  if (!dev) {
    return `no storage drive in ${boardSim.placeName(slotId)}`;
  }
  const r = use === 'spare' ? g.setSpareBay(slotId, true) : g.setSpoolDrive(dev.id, use === 'shared');
  return r.ok ? null : r.reason;
}

/** Does all that the order says, on a machine with its parts in. Gives the reasons for what it could not do. */
export function applySetUp(g: Game, order: SetUpOrder): string[] {
  const set = order.set ? g.makeDriveSet(order.set) : null,
    os = order.os ? placeOs(g, order.os) : null,
    drives = (order.drives ?? []).map((d) => useDrive(g, d.slotId, d.use));
  return [set?.ok === false ? set.reason : null, os, ...drives].filter((x) => x !== null);
}
