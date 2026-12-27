// What the program on a core is, for the timing map (features/cpu/sim/pace): the job behind its address space, read from the kernel's own words in RAM.

import { KSLOT, KSLOT_BYTES, NET_KEY } from '@/core/sim/memmap';
import type { Game } from '@/worker/game/game';
import type { Key } from '@/worker/game/internal';
import type { Core } from '../../cpu/sim/core';
import type { Workload } from '../../cpu/sim/pace/table';
import { leWord } from '../../memory/sim/leword';
import { CUR, CUR1, SETS_AT, SET_BYTES, jobTableFor } from './kernel/layout';
import { placesFor } from './kernel/places';

/** The boot ROM's loader, and a program that no job stands behind. */
const OTHER: Workload = { name: 'other', run: 0, enough: 1000 };
/** A long part of a job's run, in instructions. */
const LONG = 30_000;

/** Where the job of the program on core `c` is in the kernel's job table, or 0. */
function slotOf(g: Game, tier: number, c: Core): number {
  const { ram } = g.machine;
  if (tier < 3) {
    return leWord(ram, c.index === 0 ? CUR : CUR1);
  }
  const set = (c.mmu.table - SETS_AT) / SET_BYTES,
    { contexts, setOwners } = placesFor(true, g.osWide(tier));
  const owner = Number.isInteger(set) && set >= 0 && set < contexts ? leWord(ram, setOwners + 4 * set) : 0;
  return owner === 0 ? 0 : jobTableFor(tier).base + (owner - 1) * KSLOT_BYTES;
}

function jobOn(g: Game, c: Core): Key | undefined {
  if (!g.os || !g.pch.osMode) {
    return g.plugged ?? undefined;
  }
  const slot = slotOf(g, g.os.spec.tier, c);
  if (slot === 0) {
    return undefined;
  }
  const id = (leWord(g.machine.ram, slot + KSLOT.KEY) & ~NET_KEY) >>> 0;
  return g.plugged?.id === id ? g.plugged : g.spool.find((k) => k.id === id);
}

/** The kind and the size of the job that core `c` of machine `g` runs. */
export function workloadOf(g: Game, c: Core): Workload {
  const k = jobOn(g, c);
  if (k === undefined) {
    return OTHER;
  }
  return { name: `${k.template} ${k.type} ${k.scale}`, run: k.id, enough: LONG };
}
