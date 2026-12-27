// What of the air conditioner glows by its temperature in the airflow overlay: a skin (`PartSkin`) over all the materials of a part.
import { MeshStandardMaterial } from 'three';
import type * as threeTypes from 'three';
import { PartSkin } from '@/core/render/three/materials';
import { isMesh } from '@/core/render/three/nodes';

/** The skin of all that is under `o` (its materials are its own by now). `gain`: how bright it glows, a wide face takes less. */
export function skinOf(o: threeTypes.Object3D, gain: number): PartSkin {
  const mats = new Set<MeshStandardMaterial>();
  o.traverse((x) => {
    for (const m of isMesh(x) ? [x.material].flat() : []) {
      if (m instanceof MeshStandardMaterial) {
        // (the glow keeps the picture on the part: the fins stay fins)
        m.emissiveMap = m.map;
        mats.add(m);
      }
    }
  });
  return new PartSkin([...mats], gain, false);
}
