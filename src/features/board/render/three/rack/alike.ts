// One material for the parts of all servers that look the same (docs/render/rack.md, "From afar"): each server builds its punched sheets and its small glowing
// parts with materials of their own, and a stand-in takes only meshes of one such material (`standinjoin.ts`). Without this each server is seven draws more from afar.
import type * as threeTypes from 'three';
import { stillMaterial } from '@/core/render/three/materials';
import { isStandard } from '@/core/render/three/mergeable';
import { isMesh } from '@/core/render/three/nodes';
import { materialKey } from '@/core/render/three/sharing';

/** The program of a punched sheet (`perfMat`). */
const SHEET = 'perf-fade';

/** What tells a punched sheet from another: its paint, and how its holes lie on it. */
function sheetKey(m: threeTypes.MeshStandardMaterial): string {
  const { map } = m,
    holes = map ? [map.source.uuid, map.repeat.x.toFixed(3), map.repeat.y.toFixed(3)] : [];
  return [
    SHEET,
    m.color.getHex(),
    m.metalness,
    m.roughness,
    m.polygonOffsetFactor,
    m.polygonOffsetUnits,
    ...holes,
  ].join('|');
}

/** The key of a material that joins no other as it is, or null: it does already, or something writes it. */
function keyOf(m: threeTypes.Material): string | null {
  if (!isStandard(m) || m.transparent || m.opacity !== 1) {
    return null;
  }
  if (m.customProgramCacheKey() === SHEET) {
    return sheetKey(m);
  }
  return stillMaterial(m) ? null : materialKey(m);
}

/** The first material of each look. A rack's own ones tell their rack in the key (`shade.ts`). */
const first = new Map<string, threeTypes.Material>();

/** The parts just built under `root`, which nothing writes or fades yet, take the material that the first part of their look has. */
export function alike<T extends threeTypes.Object3D>(root: T): T {
  root.traverse((o) => {
    if (!isMesh(o) || Array.isArray(o.material)) {
      return;
    }
    const key = keyOf(o.material);
    if (key === null) {
      return;
    }
    const known = first.get(key);
    if (known) {
      o.material = known;
    } else {
      first.set(key, o.material);
    }
  });
  return root;
}
