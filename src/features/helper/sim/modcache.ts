// The cache module in the helper slot (docs: HELPER.md): static RAM chips on the memory bus, between the CPU and the memory sticks. It holds copies of lines
// of 16 bytes. A tag chip says which line each place holds; both ways of a set are compared at once. A valid bit per word lets it keep a word the CPU writes
// without reading the rest of the line first. Tags and valid bits only: RAM is always up to date (the module writes through), so data always comes from RAM.

import type * as viewTypes from './view';

export interface ModCacheSettings {
  /** Lines (a power of two) and lines per set. */
  lines: number;
  ways: number;
  /** CPU cycles a word the module holds costs. */
  penalty: number;
}

/** What the module did for one access. */
export const ModEvent = { Hit: 0, Miss: 1, Write: 2 } as const;
type ModEventKind = (typeof ModEvent)[keyof typeof ModEvent];

/** One access as the board view replays it. */
export interface ModAccess {
  seq: number;
  kind: ModEventKind;
  /** The address, the set and the way it looked at, and the valid words of the line after it (a bit per word). */
  addr: number;
  set: number;
  way: number;
  words: number;
  /** The line the access threw out (-1: none). */
  evicted: number;
  /** The lines the first two ways of the set held before the access (-1: none): what the comparators saw. */
  held: [number, number];
}

export interface ModCacheStats {
  hits: number;
  misses: number;
  writes: number;
}

/** Accesses kept for the view. */
const LOG = 16;
const LINE_SHIFT = 4;
const ALL_WORDS = 0b1111;

const isPow2 = (n: number): boolean => Number.isInteger(n) && n > 0 && (n & (n - 1)) === 0;

/** The words of its line that a store of `bytes` bytes at `addr` makes whole (a bit per word). */
function wordsOf(addr: number, bytes: number): number {
  if (bytes >= 1 << LINE_SHIFT) {
    return ALL_WORDS;
  }
  return bytes < 4 ? 0 : 1 << ((addr >>> 2) & 3);
}

export class ModCache {
  readonly lines: number;
  readonly ways: number;
  readonly sets: number;
  readonly penalty: number;
  /** The line number each place holds, and which of its words are valid (0: the place is empty). */
  private readonly tags: Uint32Array;
  private readonly valid: Uint8Array;
  private readonly used: Float64Array;
  private clock = 0;
  private seq = 0;
  private readonly ring: ModAccess[] = [];
  readonly stats: ModCacheStats = { hits: 0, misses: 0, writes: 0 };
  /** Accesses since the game last asked (the power model). */
  private busy = 0;

  constructor(s: Readonly<ModCacheSettings>) {
    if (!isPow2(s.lines) || !isPow2(s.ways) || s.ways > s.lines) {
      throw new RangeError('cache module: lines and ways must be powers of two');
    }
    if (!Number.isInteger(s.penalty) || s.penalty < 0) {
      throw new RangeError('cache module: penalty must be an integer >= 0');
    }
    this.lines = s.lines;
    this.ways = s.ways;
    this.sets = s.lines / s.ways;
    this.penalty = s.penalty;
    this.tags = new Uint32Array(s.lines);
    this.valid = new Uint8Array(s.lines);
    this.used = new Float64Array(s.lines);
  }

  /** Power-on: every place is empty. */
  invalidate(): void {
    this.valid.fill(0);
    this.used.fill(0);
    this.clock = 0;
  }

  private placeOf(line: number): number {
    const base = (line % this.sets) * this.ways;
    for (let i = base; i < base + this.ways; i++) {
      if ((this.valid[i] ?? 0) !== 0 && this.tags[i] === line) {
        return i;
      }
    }
    return -1;
  }

  /** The place a new line takes: an empty one of its set, else the one used longest ago. */
  private victim(line: number): number {
    const base = (line % this.sets) * this.ways;
    let v = base;
    for (let i = base; i < base + this.ways; i++) {
      if ((this.valid[i] ?? 0) === 0) {
        return i;
      }
      if ((this.used[i] ?? 0) < (this.used[v] ?? 0)) {
        v = i;
      }
    }
    return v;
  }

  /** The lines the first two ways of the set of `line` hold. */
  private heldAt(line: number): [number, number] {
    const base = (line % this.sets) * this.ways;
    const at = (way: number): number =>
      way < this.ways && (this.valid[base + way] ?? 0) !== 0 ? (this.tags[base + way] ?? -1) : -1;
    return [at(0), at(1)];
  }

  private note(kind: ModEventKind, addr: number, at: { i: number; evicted: number; held: [number, number] }): void {
    this.busy++;
    this.used[at.i] = ++this.clock;
    this.ring.push({
      seq: ++this.seq,
      kind,
      addr,
      set: Math.floor(at.i / this.ways),
      way: at.i % this.ways,
      words: this.valid[at.i] ?? 0,
      evicted: at.evicted,
      held: at.held,
    });
    if (this.ring.length > LOG) {
      this.ring.shift();
    }
  }

  private put(line: number, i: number, words: number): number {
    const old = this.valid[i] ?? 0;
    const same = old !== 0 && this.tags[i] === line;
    const evicted = old !== 0 && !same ? (this.tags[i] ?? -1) : -1;
    this.tags[i] = line;
    this.valid[i] = same ? old | words : words;
    return evicted;
  }

  /**
   * The CPU wants the line of `addr`. `hit`: the module has the word. `whole`: it has the rest of the line too (if not, the rest has to come from RAM behind
   * the word). Either way the whole line is in the module afterwards.
   */
  load(addr: number): { hit: boolean; whole: boolean } {
    const line = addr >>> LINE_SHIFT;
    const word = 1 << ((addr >>> 2) & 3);
    const at = this.placeOf(line);
    const have = at < 0 ? 0 : (this.valid[at] ?? 0);
    const hit = (have & word) !== 0;
    const i = at < 0 ? this.victim(line) : at;
    const held = this.heldAt(line);
    const evicted = this.put(line, i, ALL_WORDS);
    if (hit) {
      this.stats.hits++;
    } else {
      this.stats.misses++;
    }
    this.note(hit ? ModEvent.Hit : ModEvent.Miss, addr, { i, evicted, held });
    return { hit, whole: have === ALL_WORDS };
  }

  /** The CPU writes `bytes` bytes at `addr` to RAM and the module listens: a whole word or line is kept, a byte only changes a word that is already held. */
  write(addr: number, bytes: number): void {
    const line = addr >>> LINE_SHIFT;
    const at = this.placeOf(line);
    if (bytes < 4 && at < 0) {
      return;
    }
    const i = at < 0 ? this.victim(line) : at;
    const held = this.heldAt(line);
    const evicted = this.put(line, i, wordsOf(addr, bytes));
    this.stats.writes++;
    this.note(ModEvent.Write, addr, { i, evicted, held });
  }

  /** Accesses since the last call. */
  takeBusy(): number {
    const n = this.busy;
    this.busy = 0;
    return n;
  }

  /** The module as the board view draws it. */
  view(): viewTypes.CacheView {
    return {
      lines: this.lines,
      ways: this.ways,
      sets: this.sets,
      filled: this.filled(),
      map: this.map(),
      stats: { ...this.stats },
      recent: this.ring.map((a) => ({ ...a })),
    };
  }

  /** How full it is: places in use. */
  filled(): number {
    return this.valid.reduce((n, v) => n + (v === 0 ? 0 : 1), 0);
  }

  /** A bit per place, 32 to a word: is it in use? */
  private map(): number[] {
    const out = Array.from({ length: Math.ceil(this.lines / 32) }, () => 0);
    for (const [i, v] of this.valid.entries()) {
      if (v !== 0) {
        out[i >>> 5] = ((out[i >>> 5] ?? 0) | (1 << (i & 31))) >>> 0;
      }
    }
    return out;
  }
}
