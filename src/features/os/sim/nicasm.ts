// What the pieces of the kernel's network driver share (`nicdriver.ts` puts them together): its view of the kernel it is built into, and the addresses of the ring slots and header words.
import {
  NIC_RX_AT,
  NIC_RX_SLOT_BYTES,
  NIC_RX_SLOTS,
  NIC_TX_AT,
  NIC_TX_SLOT_BYTES,
  NIC_TX_SLOTS,
  NICA,
  NICK,
  OS_HEADER,
} from '@/core/sim/memmap';

import type { ManyWords } from './kernel/places';
import type { JobTable } from './kernel/shared';

/** What the driver needs from the kernel it is built into. */
export interface NicDriverEnv {
  /** The job table's address. */
  kd: number;
  /** How the job table is walked. */
  jt: JobTable;
  /** A paged kernel (OS 2 and up): it spools to the drive the block's top byte names (`spool_port`) and the drive reads the segments from RAM itself. OS 1 has its own drive only, and copies. */
  paged: boolean;
  /** The address of the job sequence counter (the queue order). */
  seqAt: number;
  /** The words of a server's kernel that spare it walks through the job table; null on a PC. */
  many: ManyWords | null;
}

export const word = (n: number): number => 4 * n;
export const nk = (k: keyof typeof NICK): number => NICA + NICK[k];
export const hdr = (k: keyof typeof OS_HEADER): number => 4 * OS_HEADER[k];

/** One more in a counter of the driver (clobbers `reg`). A server's kernel keeps none: it has no room for them. */
export const counted = (many: ManyWords | null, k: keyof typeof NICK, reg: string): string[] =>
  many === null ? [`  lw ${reg}, ${nk(k)}(zero)`, `  addi ${reg}, ${reg}, 1`, `  sw ${reg}, ${nk(k)}(zero)`] : [];

/** The network jobs in the table are `by` more (clobbers the two registers). One atomic step: the game counts too, when it takes a job back (`giveUpJob`). */
export const countJob = (by: 1 | -1, [at, n]: readonly [string, string]): string[] => [
  `  li ${at}, ${nk('JOBS')}`,
  `  li ${n}, ${by}`,
  `  amoadd ${n}, ${n}, (${at})`,
];

/** The ring sizes are powers of two: the slot of an index is `index & (slots - 1)`. */
if ((NIC_RX_SLOTS & (NIC_RX_SLOTS - 1)) !== 0 || (NIC_TX_SLOTS & (NIC_TX_SLOTS - 1)) !== 0) {
  throw new Error('NIC rings must have a power of two slots');
}

/** The lines that put the address of the receive slot of index `idx` into `out` (clobbers t3). */
export const rxSlot = (out: string, idx: string): string[] => [
  `  andi ${out}, ${idx}, ${NIC_RX_SLOTS - 1}`,
  `  li t3, ${NIC_RX_SLOT_BYTES}`,
  `  mul ${out}, ${out}, t3`,
  `  li t3, ${NIC_RX_AT}`,
  `  add ${out}, ${out}, t3`,
];

/** The lines that put the address of the transmit slot of index `idx` into `out` (clobbers t3). */
export const txSlot = (out: string, idx: string): string[] => [
  `  andi ${out}, ${idx}, ${NIC_TX_SLOTS - 1}`,
  `  li t3, ${NIC_TX_SLOT_BYTES}`,
  `  mul ${out}, ${out}, t3`,
  `  li t3, ${NIC_TX_AT}`,
  `  add ${out}, ${out}, t3`,
];
