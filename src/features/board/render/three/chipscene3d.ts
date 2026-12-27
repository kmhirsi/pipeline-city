/* oxlint-disable import/max-dependencies -- the scene of every kind of chip, one type each */
// A machine's chips, read from its snapshot (chips3d.ts): the CPU, the cards, the TPM module and the network chips.
import type { Snapshot } from '@/worker/protocol';
import { getSpec } from '@/features/board/sim/specs';
import type * as specsTypes from '@/features/board/sim/specs';
import { cardOrigin, headerRect, tpmHeader } from '@/core/render/accelart';
import type { GpuCardScene } from '@/features/gpu/render/gpuview';
import type { NpuScene } from '@/features/npu/render/npuview';
import type { TpmScene } from '@/features/tpm/render/tpmview';
import type { HelperScene } from '@/features/helper/render/helperview';
import type { NicScene } from '@/features/network/render/nic/nicview';
import { BOARD_NIC, boardLook } from '@/features/network/render/nic/nicplan';
import { BOARD_BAND } from '@/features/network/render/nic/niclayout';
import { GEO, LAYOUT_TIER } from '../layout/layout';

/** A processor that runs, and the place of its socket: 0, or 1 for a server's second one. The list is in the order the simulator numbers them. */
export interface CpuAt {
  at: number;
  spec: specsTypes.CpuSpec;
}
export interface ChipScene {
  cpus: CpuAt[];
  gpus: GpuCardScene[];
  npus: NpuScene[];
  mods: TpmScene[];
  helpers: HelperScene[];
  nics: NicScene[];
}

/** The place of a processor's socket by its slot (`socket-s1`); a PC has one. */
export const placeOf = (slot?: string): number => (slot === 'socket-s1' ? 1 : 0);

/** The processors that run together (`socketCpus`): on a server the ones that are not burnt, and a second one of the first one's model only. */
function cpusOf(devices: Snapshot['devices']): CpuAt[] {
  const all = devices
      .filter((d) => d.kind === 'cpu' && !(d.burnt && d.slot.startsWith('socket-s')))
      .toSorted((a, b) => a.slot.localeCompare(b.slot)),
    [first] = all;
  return all.flatMap((d) => {
    const spec = d.spec === first?.spec ? getSpec(d.spec) : undefined;
    return spec?.kind === 'cpu' ? [{ at: placeOf(d.slot), spec }] : [];
  });
}

const idx = (slot: string): number => Number(/\d+$/u.exec(slot)?.[0] ?? 0);

function addDevice(out: ChipScene, d: Snapshot['devices'][number]): void {
  const spec = getSpec(d.spec);
  if (spec?.kind === 'gpu' || spec?.kind === 'npu') {
    const { visual } = spec;
    const list = spec.kind === 'gpu' ? out.gpus : out.npus;
    list.push({ slot: d.slot, visual, origin: cardOrigin(idx(d.slot), visual) });
  } else if (spec?.kind === 'tpm') {
    const hdr = tpmHeader(LAYOUT_TIER);
    if (hdr) {
      out.mods.push({ slot: d.slot, visual: spec.visual, hdr: headerRect(hdr) });
    }
  } else if (spec?.kind === 'helper') {
    const { helper } = GEO;
    if (helper) {
      out.helpers.push({ slot: d.slot, visual: spec.visual, rect: helper });
    }
  } else if (spec?.kind === 'nic') {
    out.nics.push({ slot: d.slot, visual: spec.visual, index: idx(d.slot) });
  }
}

export function chipScene(s: Snapshot | null): ChipScene {
  const out: ChipScene = { cpus: cpusOf(s?.devices ?? []), gpus: [], npus: [], mods: [], helpers: [], nics: [] };
  for (const d of s?.devices ?? []) {
    addDevice(out, d);
  }
  // (the Ethernet chip on the motherboard is one more die, in a band of its own past the slots': its parts' ids start with `board`)
  const mbps = s?.board.features.ethernetMbps ?? 0;
  if (mbps > 0) {
    out.nics.push({ slot: BOARD_NIC, visual: boardLook(mbps), index: BOARD_BAND });
  }
  return out;
}
