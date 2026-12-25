// The liquid loop in a patch (machine3d.ts, `patch`): with a radiator or a pump that goes or comes, the hoses between them go and hang again.
import { mergeWithin } from '@/core/render/three/merge';
import { shareMaterials } from '@/core/render/three/sharing';
import { lowDetail } from '@/core/render/three/detail';
import { getSpec } from '@/features/board/sim/specs';
import { bury } from './bury';
import { hoses } from './hoses';
import { drain } from './keys';
import type { DeviceSnap, MachineParts, Object3D } from './types';

/** Is the part an end of the loop's hoses: a radiator, or a cooler that is a loop's pump? */
export function endsLoop(d: DeviceSnap): boolean {
  const spec = getSpec(d.spec);
  return spec?.kind === 'radiator' || (spec?.kind === 'cooler' && spec.loop !== undefined);
}

/** The hoses go: the live ones, and the copy that stands in the cooler (the pump may stay). */
export function dropHoses(m: MachineParts): void {
  for (const o of m.loop?.objs ?? []) {
    bury(m, o);
  }
  m.loop = null;
  m.hoses = null;
  m.hosePaths = [];
  m.hoseSkins = [];
}

/**
 * The hoses hang again, with a pump and a radiator both fitted (`hoses`). `added`: the parts that came, not merged yet. A pump that stayed is
 * merged already, so the copy that joins it merges alone.
 */
export function hangHoses(m: MachineParts, added: readonly Object3D[]): void {
  drain(hoses(m));
  const { cooler } = m,
    [copy] = m.loop?.objs ?? [];
  if (!m.merged || !cooler || copy?.parent !== cooler || added.some((o) => o.getObjectById(cooler.id))) {
    return;
  }
  mergeWithin(copy, { pbr: true });
  shareMaterials(copy, { across: lowDetail() });
}
