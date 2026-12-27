// The MMU's TLB: fully associative, the least recently used entry goes. An entry maps a page (256 bytes), or a large page (16K).
// With it sits the page-walk cache: the last valid level 1 entry a table walk read. A walk that needs the same one again reads only the level 2 table.

import { PteBit } from '@/core/sim/memmap';

/** What a translation gives: the entry's flags and the page's frame. */
export interface Translation {
  flags: number;
  frame: number;
}

/** The bits of a virtual page number that an entry compares: all of them, or on a large page all but the page within it. */
const PAGE_MASK = -1;
const LARGE_MASK = ~63;

export class Tlb {
  /** The entry of the last `find` or `fill` (-1: a miss). */
  slot = -1;
  /** The last `level1` went to the table. */
  fresh = false;
  private walkAt = -1;
  private walkEntry = 0;
  private readonly vpn: Int32Array;
  private readonly mask: Int32Array;
  private readonly flags: Uint8Array;
  private readonly frame: Int32Array;
  private readonly used: Float64Array;
  private clock = 0;

  constructor(private readonly entries: number) {
    this.vpn = new Int32Array(entries).fill(-1);
    this.mask = new Int32Array(entries).fill(PAGE_MASK);
    this.flags = new Uint8Array(entries);
    this.frame = new Int32Array(entries);
    this.used = new Float64Array(entries);
  }

  flush(): void {
    this.vpn.fill(-1);
    this.mask.fill(PAGE_MASK);
    this.clock = 0;
    this.walkAt = -1;
  }

  /** The level 1 entry at physical address `at`, whose word in RAM is `word`. */
  level1(at: number, word: number): number {
    this.fresh = at !== this.walkAt;
    if (!this.fresh) {
      return this.walkEntry;
    }
    if (word & PteBit.Valid) {
      this.walkAt = at;
      this.walkEntry = word;
    }
    return word;
  }

  /** The virtual page and the frame of every entry (-1: empty). A large page shows its first page. */
  dump(): { vpn: number[]; frame: number[] } {
    return { vpn: [...this.vpn], frame: Array.from(this.frame, (f, i) => ((this.vpn[i] ?? -1) < 0 ? -1 : f)) };
  }

  /** The translation of page `vpn`, its entry marked used, or null on a miss. */
  find(vpn: number): Translation | null {
    for (let i = 0; i < this.entries; i++) {
      const mask = this.mask[i] ?? PAGE_MASK;
      if (this.vpn[i] === (vpn & mask)) {
        this.slot = i;
        this.used[i] = ++this.clock;
        return this.at(i, vpn);
      }
    }
    this.slot = -1;
    return null;
  }

  /** Put table entry `pte` of page `vpn` into an empty entry, else into the least recently used one. */
  fill(vpn: number, pte: number, large: boolean): Translation {
    const mask = large ? LARGE_MASK : PAGE_MASK;
    if (this.entries > 0) {
      const v = this.victim();
      this.vpn[v] = vpn & mask;
      this.mask[v] = mask;
      this.flags[v] = pte & 0xff;
      this.frame[v] = pte >>> 8;
      this.used[v] = ++this.clock;
      this.slot = v;
    }
    return { flags: pte & 0xff, frame: (pte >>> 8) + (vpn & ~mask) };
  }

  private at(i: number, vpn: number): Translation {
    return { flags: this.flags[i] ?? 0, frame: (this.frame[i] ?? 0) + (vpn & ~(this.mask[i] ?? PAGE_MASK)) };
  }

  private victim(): number {
    let v = 0,
      best = Infinity;
    for (let i = 0; i < this.entries; i++) {
      if ((this.vpn[i] ?? -1) < 0) {
        return i;
      }
      const used = this.used[i] ?? 0;
      if (used < best) {
        best = used;
        v = i;
      }
    }
    return v;
  }
}
