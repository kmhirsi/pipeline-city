// Toy-ISA subroutines for the block device, shared by the boot ROM (read) and the kernel (read and write).
// Calling convention: a0 = port base, a1 = block number, a2 = RAM (or window) address of the 256-byte data. They keep
// a0-a2, clobber t0-t3 and ra, and return when the device is idle again. Everything is real loads and stores, so the
// time a copy takes is the CPU's, and the time the wait takes is the drive's.

import { BLOCK_BYTES, STORAGE_BUF, STORAGE_REG } from '@/core/sim/memmap';

const copy4 = (n: string, from: string, to: string): string[] => [
  `${n}:`,
  `  lw t3, 0(${from})`,
  `  sw t3, 0(${to})`,
  `  lw t3, 4(${from})`,
  `  sw t3, 4(${to})`,
  `  lw t3, 8(${from})`,
  `  sw t3, 8(${to})`,
  `  lw t3, 12(${from})`,
  `  sw t3, 12(${to})`,
  `  addi ${from}, ${from}, 16`,
  `  addi ${to}, ${to}, 16`,
  `  bne ${from}, t2, ${n}`,
];

const wait = (n: string): string[] => [
  `${n}:`,
  `  lw t0, ${STORAGE_REG.STATUS}(a0)`,
  '  andi t0, t0, 1',
  `  bne t0, zero, ${n}`,
];

/** `blk_read`: read block a1 of the port at a0 into memory at a2. */
export const BLK_READ = [
  'blk_read:',
  `  sw a1, ${STORAGE_REG.LBA}(a0)`,
  '  li t0, 1',
  `  sw t0, ${STORAGE_REG.CMD}(a0)`,
  ...wait('blk_rwait'),
  `  addi t0, a0, ${STORAGE_BUF}`,
  '  mv t1, a2',
  `  addi t2, t0, ${BLOCK_BYTES}`,
  ...copy4('blk_rcopy', 't0', 't1'),
  '  ret',
].join('\n');

/** `blk_write`: write the 256 bytes at a2 to block a1 of the port at a0. `dma`: the kernel also uses the DMA routines below, so an earlier write may still run and a DMA address may be set. */
export const blkWrite = (dma: boolean): string =>
  [
    'blk_write:',
    ...(dma ? [...wait('blk_wfirst'), `  sw zero, ${STORAGE_REG.DMA}(a0)`] : []),
    `  addi t0, a0, ${STORAGE_BUF}`,
    '  mv t1, a2',
    `  addi t2, t1, ${BLOCK_BYTES}`,
    ...copy4('blk_wcopy', 't1', 't0'),
    `  sw a1, ${STORAGE_REG.LBA}(a0)`,
    '  li t0, 2',
    `  sw t0, ${STORAGE_REG.CMD}(a0)`,
    ...wait('blk_wwait'),
    '  ret',
  ].join('\n');

/**
 * The routines of the paged kernels (OS 2 and up), with the drive's DMA: the drive moves the block to or from RAM (a2) itself, so the CPU copies nothing. A read returns when
 * its block is in RAM. A write returns at once, as the drive has the block in its own cache: the wait comes before the next command. They keep a0-a2 and clobber t0 and ra.
 */
const dmaCommand = (name: string, cmd: number): string[] => [
  `${name}:`,
  ...wait(`${name}_free`),
  `  sw a1, ${STORAGE_REG.LBA}(a0)`,
  `  sw a2, ${STORAGE_REG.DMA}(a0)`,
  `  li t0, ${cmd}`,
  `  sw t0, ${STORAGE_REG.CMD}(a0)`,
];
/** `blk_read` by DMA. */
export const BLK_READ_DMA = [...dmaCommand('blk_read', 1), ...wait('blk_rwait'), '  ret'].join('\n');
/** `blk_dwrite`: `blk_write` by DMA, from RAM only (a USB key's window is not RAM: `blk_write` copies it). */
export const BLK_WRITE_DMA = [...dmaCommand('blk_dwrite', 2), '  ret'].join('\n');
