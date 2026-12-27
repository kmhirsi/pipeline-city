import { describe, expect, it } from 'vitest';
import { KERNEL_BASE, KDATA_BASE, NIC_AREA_END, NICA } from '@/core/sim/memmap';
import {
  KERNEL_IMAGE,
  KERNEL_IMAGE_PAGED,
  KERNEL_IMAGE_PRE,
  KERNEL_IMAGE_PRE_SMP,
  KERNEL_IMAGE_SMP,
  KERNEL_IMAGE_THR,
  KERNEL_SYMBOLS,
} from './kernel';

/** Each image, and where it must end. */
const IMAGES: readonly { name: string; img: Uint32Array; limit: number }[] = [
  { name: 'os1', img: KERNEL_IMAGE, limit: NICA },
  { name: 'os2', img: KERNEL_IMAGE_PAGED, limit: NICA },
  { name: 'os2smp', img: KERNEL_IMAGE_SMP, limit: NICA },
  { name: 'os3', img: KERNEL_IMAGE_PRE, limit: KDATA_BASE },
  { name: 'os3smp', img: KERNEL_IMAGE_PRE_SMP, limit: KDATA_BASE },
  { name: 'os4', img: KERNEL_IMAGE_THR, limit: KDATA_BASE },
];

describe("the kernel's network driver", () => {
  it('no kernel image reaches the data of the kernel, and only the boot of OS 3 and 4 reaches the area the driver keeps for the NIC', () => {
    for (const { name, img, limit } of IMAGES) {
      const end = KERNEL_BASE + img.length * 4;
      expect(end, `for ${name}`).toBeLessThanOrEqual(limit);
    }
    expect(NIC_AREA_END).toBeLessThanOrEqual(KDATA_BASE);
  });

  it('the driver is in the image', () => {
    expect(KERNEL_SYMBOLS.has('knic')).toBe(true);
    expect(KERNEL_SYMBOLS.has('nc_rx')).toBe(true);
  });
});
