// The slots of the NIC's two rings in RAM (docs/NETSTACK.md section 3.1): what its DMA engine writes and reads.

import {
  NIC_RX_HEAD_WORDS,
  NIC_SEG_WORDS,
  NIC_TX_HEAD_WORDS,
  NicRx,
  NicTx,
  NicTxSlot,
  PCH_RESULT_WORDS,
} from '@/core/sim/memmap';
import type * as nicTypes from './nictypes';

/** A number that no segment has. */
const NOT_FIRST = 0xff_ff;

/** Writes a segment into the slot of the receive ring at `at`. Returns the words written. */
export function putSegment(ram: DataView, at: number, seg: nicTypes.NicSegment): number {
  const w = (i: number, v: number): void => {
    ram.setUint32(at + 4 * i, v >>> 0, true);
  };
  const n = Math.min(seg.words.length, NIC_SEG_WORDS);
  w(NicRx.KEY, seg.key);
  w(NicRx.SEQ, seg.seq);
  w(NicRx.COUNT, seg.count);
  w(NicRx.NWORDS, n);
  w(NicRx.TOTAL, seg.total);
  w(NicRx.FLAGS, seg.flags);
  w(NicRx.LIMIT, seg.limit);
  for (let i = 0; i < NIC_SEG_WORDS; i++) {
    w(NIC_RX_HEAD_WORDS + i, i < n ? (seg.words[i] ?? 0) : 0);
  }
  return NIC_RX_HEAD_WORDS + NIC_SEG_WORDS;
}

/**
 * The segment in the slot of the receive ring at `at`, if it is one of `key`, opens no job: only the first segment does. The kernel may be busy with it, but it reads the number after it has
 * looked for the job, so it either found the job (the copy is late) or sees this number.
 */
export function spoilSegment(ram: DataView, at: number, key: number): void {
  if (ram.getUint32(at + 4 * NicRx.KEY, true) === key) {
    ram.setUint32(at + 4 * NicRx.SEQ, NOT_FIRST, true);
  }
}

/** The packet in the slot of the transmit ring at `at`, or null while the slot is not whole. */
export function takePacket(ram: DataView, at: number): nicTypes.NicPacket | null {
  const r = (i: number): number => ram.getUint32(at + 4 * i, true);
  if (r(NicTxSlot.STATUS) !== NicTx.Ready) {
    return null;
  }
  const words = new Uint32Array(Math.min(r(NicTxSlot.NWORDS), PCH_RESULT_WORDS));
  for (let i = 0; i < words.length; i++) {
    words[i] = r(NIC_TX_HEAD_WORDS + i);
  }
  return { key: r(NicTxSlot.KEY), words, arg: r(NicTxSlot.ARG) };
}
