// The page tables as the RAM view shows them (docs/VM.md "Seen"): the mapping of an address space, read straight out of RAM the way the MMU walks it.

import { PteBit } from '@/core/sim/memmap';
import type { Bus } from '@/core/sim/hw/bus';
import { BLOCK_TABLE, FRAMES_PER_BLOCK, POOL } from '../../os/sim/kernel';
import { leWord } from './leword';

/** One mapped page: virtual page number (address >> 8), the frame it is in, and its Valid/Write/Exec bits. */
export interface Mapping {
  vpn: number;
  frame: number;
  flags: number;
}

const word = (ram: Uint8Array, a: number): number => (a + 4 <= ram.length ? leWord(ram, a) : 0);

/** Every valid page of the address space whose level 1 table is at physical `table`, in virtual order, and the frames of its tables. */
export function walkTable(ram: Uint8Array, table: number): { pages: Mapping[]; tables: number[] } {
  const pages: Mapping[] = [],
    tables: number[] = [table >>> 8];
  if (table <= 0 || table + 256 > ram.length) {
    return { pages, tables: [] };
  }
  for (let i = 0; i < 64; i++) {
    const e1 = word(ram, table + 4 * i);
    if (!(e1 & PteBit.Valid)) {
      continue;
    }
    if (e1 & PteBit.Large) {
      for (let j = 0; j < 64; j++) {
        pages.push({ vpn: (i << 6) | j, frame: (e1 >>> 8) + j, flags: e1 & 7 });
      }
      continue;
    }
    const l2 = (e1 >>> 8) * 256;
    if (l2 + 256 > ram.length) {
      continue;
    }
    tables.push(e1 >>> 8);
    for (let j = 0; j < 64; j++) {
      const e2 = word(ram, l2 + 4 * j);
      if (e2 & PteBit.Valid) {
        pages.push({ vpn: (i << 6) | j, frame: e2 >>> 8, flags: e2 & 7 });
      }
    }
  }
  return { pages, tables };
}

/** "RWX" with a dash for each bit that is off. */
export const flagText = (flags: number): string =>
  `${flags & PteBit.Valid ? 'R' : '-'}${flags & PteBit.Write ? 'W' : '-'}${flags & PteBit.Exec ? 'X' : '-'}`;

/** The pages of the 16K blocks that core 0's program has under OS 2 (the kernel's block table). */
export function bigBlockPages(bus: Bus): number[] {
  const held = bus.load32(POOL.HELD);
  if (held === 0) {
    return [];
  }
  const pages: number[] = [],
    end = bus.load32(POOL.END);
  for (let at = bus.load32(POOL.FIRST); at < end; at += 4) {
    if (bus.load32(at) === held) {
      const first = ((at - BLOCK_TABLE) / 4) * FRAMES_PER_BLOCK;
      pages.push(...Array.from({ length: FRAMES_PER_BLOCK }, (_, k) => first + k));
    }
  }
  return pages;
}
