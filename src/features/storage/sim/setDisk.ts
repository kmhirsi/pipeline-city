// A drive set: several drives that a server's storage controller shows as one (docs: ../STORAGE.md "Drive sets"). It is a `Disk` with a ledger and a queue of its
// own, so the OS, the contracts and the bus port use it as they use a drive. Its media are the members' (each a `Disk` too): a write wears the drives it lands
// on, and a block is lost only when no member can give it back. The RAID module of a PC is the small case with both members in one part (`Disk.twin`). Pure.

import { BLOCK_BYTES } from '@/core/sim/memmap';
import { Disk, GROUP_BLOCKS } from './disk';

/** `mirror`: every drive has all the data. `parity`: the data runs over the drives, with one drive's worth of parity between them. */
export type SetKind = 'mirror' | 'parity';

/** `degraded`: it works with a drive less, so nothing protects it. `rebuilding`: a new drive takes the data. `failed`: more drives went than it can lose. */
export type SetState = 'ok' | 'degraded' | 'rebuilding' | 'failed';

export interface Member {
  /** The drive in this place (null: none, or a dead one). */
  disk: Disk | null;
  /** The first blocks of the drive that hold the set's data; all of them once it is in step. */
  built: number;
}

/** What the set takes from the spec of its drives. */
export interface MemberSpec {
  capacityBytes: number;
  latencyTicks: number;
  blockTicks: number;
  queueDepth: number;
}

/** The share of the drives' time that a rebuild takes from the clients. */
const REBUILD_SHARE = 0.25;

/** The drives' worth of data that a set of `n` drives holds. */
export const dataDrives = (kind: SetKind, n: number): number => (kind === 'mirror' ? 1 : n - 1);

export class SetDisk extends Disk {
  readonly members: Member[];
  /** More drives went than the set can lose. It stays failed: what it held is gone. */
  failed = false;
  /** The blocks of one drive. */
  readonly depth: number;
  /** Rebuild time not spent yet, device ticks. */
  private credit = 0;
  /** Every member is in step and has no bad block: no block can be lost. */
  private sound = false;

  constructor(
    readonly kind: SetKind,
    size: number,
    private readonly part: MemberSpec,
  ) {
    super(part.capacityBytes * dataDrives(kind, size), part.latencyTicks, part.blockTicks);
    this.depth = Math.floor(part.capacityBytes / BLOCK_BYTES);
    this.members = Array.from({ length: size }, () => ({ disk: null, built: 0 }));
  }

  private readonly inStep = (m: Member): boolean => m.disk !== null && m.built >= this.depth;

  /** The drives that hold all of their part. */
  get working(): number {
    return this.members.filter(this.inStep).length;
  }

  /** The fewest drives that still give all the data. */
  get needs(): number {
    return dataDrives(this.kind, this.members.length);
  }

  get state(): SetState {
    if (this.failed) {
      return 'failed';
    }
    if (this.members.some((m) => m.disk !== null && m.built < this.depth)) {
      return 'rebuilding';
    }
    return this.working < this.members.length ? 'degraded' : 'ok';
  }

  /** How far the rebuild is, 0 to 1 (1 with none). */
  get rebuilt(): number {
    const m = this.members.find((x) => x.disk !== null && x.built < this.depth);
    return m ? m.built / this.depth : 1;
  }

  override get redundant(): boolean {
    return !this.failed && this.working > this.needs;
  }

  /** The drives that a read can be spread over: parity gives up most of it to put a missing drive's blocks together from the others. */
  private get lanes(): number {
    const { working } = this,
      whole = working === this.members.length;
    return this.kind === 'mirror' || whole ? working : Math.max(1, Math.floor(working / 2));
  }

  /** What the clients keep of the drives' time. */
  private get share(): number {
    return this.state === 'rebuilding' ? 1 - REBUILD_SHARE : 1;
  }

  override get queueDepth(): number {
    return this.part.queueDepth * Math.max(1, this.working);
  }

  /** How many reads of clients the set works on at once. */
  get readRate(): number {
    return this.failed ? 0 : this.lanes * this.share;
  }

  override get badTotal(): number {
    return this.members.reduce((n, m) => n + (m.disk?.badTotal ?? 0), 0);
  }

  override get wearPct(): number {
    return Math.max(0, ...this.members.map((m) => m.disk?.wearPct ?? 0));
  }

  /** Wear by group of the set's own blocks: the worst drive under them. */
  override wearGroups(): number[] {
    const drives = this.members.flatMap((m) => (m.disk ? [m.disk.wearGroups()] : []));
    return Array.from({ length: this.groups }, (_, g) => {
      const at = Math.floor(this.stripe(g * GROUP_BLOCKS) / GROUP_BLOCKS);
      return Math.max(0, ...drives.map((d) => d[at] ?? 0));
    });
  }

  /** The block of each drive that block `b` of the set lies on. */
  private stripe(b: number): number {
    return Math.floor(b / this.needs);
  }

  /** The members that a write to block `b` lands on: of a mirror all; of parity the data's drive first, then the parity's, which moves on by one each stripe. */
  private under(b: number): Member[] {
    if (this.kind === 'mirror') {
      return this.members;
    }
    const n = this.members.length,
      parity = this.stripe(b) % n,
      k = b % (n - 1);
    return [this.members[k < parity ? k : k + 1], this.members[parity]].filter((m) => m !== undefined);
  }

  /** The member can read its block `at`. */
  private static reads(m: Member | undefined, at: number): boolean {
    return m !== undefined && m.disk !== null && at < m.built && !m.disk.isBad(at);
  }

  override blockLost(b: number): boolean {
    if (this.sound) {
      return false;
    }
    const at = this.stripe(b);
    if (this.kind === 'mirror') {
      return !this.members.some((m) => SetDisk.reads(m, at));
    }
    const [own] = this.under(b);
    return !SetDisk.reads(own, at) && this.members.some((m) => m !== own && !SetDisk.reads(m, at));
  }

  override noteWrite(lba: number): void {
    const at = this.stripe(lba);
    for (const m of this.under(lba)) {
      if (m.disk && at < m.built) {
        SetDisk.writeTo(m.disk, at);
      }
    }
  }

  private static writeTo(disk: Disk, at: number): void {
    disk.bytesWritten += BLOCK_BYTES;
    disk.noteWrite(at);
  }

  override seekTicks(from: number, lba: number): number {
    return Math.ceil(super.seekTicks(from, lba) / this.share);
  }

  /**
   * A read in a row comes from all the drives at once. A block whose drive is gone is put together from the others, which takes a second pass. A write to parity
   * first reads the old data and the old parity, then turns the head back to write both.
   */
  override xferTicks(lba: number, write: boolean): number {
    if (write) {
      const own = this.kind === 'mirror' ? this.blockTicks : 2 * this.blockTicks + this.latencyTicks;
      return Math.ceil(own / this.share);
    }
    const direct = this.kind === 'mirror' || SetDisk.reads(this.under(lba)[0], this.stripe(lba)),
      ways = this.kind === 'mirror' ? this.lanes : Math.max(1, this.lanes - 1);
    return Math.max(1, Math.ceil((direct ? this.blockTicks / Math.max(1, ways) : 2 * this.blockTicks) / this.share));
  }

  /** Puts a drive in place `k` (null: it is gone). `built`: what it already holds of the set's data; a new drive holds nothing and is rebuilt. */
  place(k: number, disk: Disk | null, built = 0): void {
    const m = this.members[k];
    if (!m) {
      return;
    }
    m.disk?.heldBy(null);
    m.disk = disk;
    m.built = disk ? built : 0;
    disk?.heldBy((first, len) => {
      this.check();
      this.fs.loseBlocks(first * this.needs, len * this.needs);
    });
    this.check();
  }

  /** After a drive went: what no member has any more is lost, and with too few drives the whole set. */
  settle(): void {
    this.failed ||= this.working < this.needs;
    this.check();
    this.fs.loseBlocks(0, this.blocks);
  }

  private check(): void {
    this.sound = !this.failed && this.members.every((m) => this.inStep(m) && m.disk?.badTotal === 0);
  }

  /** Works `ticks` device ticks of the drives on the rebuild: each block is read from the others and written to the new drive. */
  rebuild(ticks: number): void {
    const m = this.failed ? undefined : this.members.find((x) => x.disk !== null && x.built < this.depth);
    if (!m?.disk) {
      this.credit = 0;
      return;
    }
    const cost = this.latencyTicks + 2 * this.blockTicks;
    this.credit += ticks * REBUILD_SHARE;
    while (this.credit >= cost && m.built < this.depth) {
      this.credit -= cost;
      m.built++;
      SetDisk.writeTo(m.disk, m.built - 1);
    }
    this.check();
  }

  /** Takes over all that a drive holds, with its ledger: the drive becomes the first member of a new mirror while its data stays in use. */
  adopt(from: Disk): void {
    this.data.set(from.data);
    this.fs.restore(from.fs.records(), from.fs.writtenOutsideFiles());
    this.mount = from.mount;
    this.queued = from.queued;
    this.bytesRead = from.bytesRead;
    this.bytesWritten = from.bytesWritten;
    from.format();
  }

  /** The members are drives of their own again. */
  letGo(): void {
    for (const m of this.members) {
      m.disk?.heldBy(null);
    }
  }
}
