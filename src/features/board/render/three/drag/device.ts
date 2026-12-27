// The device a scene id stands for (drag3d.ts).
import type { Snapshot } from '@/worker/protocol';
import { isServer } from '@/features/board/sim/board';
import { hotSwap } from '@/features/board/sim/boardPower';
import { getSpec } from '@/features/board/sim/specs';
import type { Dev } from './types';

/** Not null, undefined, empty or zero. */
export function filled<T extends string | number>(v: T | null | undefined): v is T {
  return Boolean(v);
}

/** The stable ids of the 3D scene, by the kind of device each stands for. */
const STABLE = new Map([['psu', 'psu']]);

/** Why a part does not come out of a machine that runs, or null: a server lets go of its drives, fans and supplies. */
export function liveRefusal(
  { spec: id }: Pick<Dev, 'spec'>,
  { boardTier }: Pick<Snapshot, 'boardTier'>,
): string | null {
  if (!isServer({ tier: boardTier })) {
    return 'Power the machine off first: parts only come out while it is off.';
  }
  const spec = getSpec(id);
  return spec && hotSwap(spec)
    ? null
    : 'Switch the server off first: while it runs only drives, fans and supplies come out.';
}

/** The installed device an id of the 3D scene stands for (its own id, or the stable `psu`), or null. Never the monitor: it stays on the desk. */
export function deviceOf(id: string | null, s: Snapshot | null): Dev | null {
  if (!filled(id) || !s) {
    return null;
  }
  const kind = STABLE.get(id) ?? null;
  // a part of a die (`cpu.fetch`, `pcie1.lane3`, `tpm0.hash`) is part of its device
  const [head = ''] = id.split('.'),
    part = id.includes('.') && !id.startsWith('cable.') ? head : null;
  return (
    s.devices.find(
      (d) =>
        d.kind !== 'display' &&
        (d.id === id ||
          (kind !== null && d.kind === kind) ||
          (part !== null && (d.slot === part || (part === 'cpu' && d.kind === 'cpu')))),
    ) ?? null
  );
}
