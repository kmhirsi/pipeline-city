// A part a patch took away (machine3d.ts, `patch`): out of the tree with its shapes freed. Its materials stay for a while, so the programs that
// draw it stay linked and the same part fitted again links none.
import { BufferGeometry, InstancedMesh } from 'three';

import { disposeTree } from '@/core/render/three/geometry';
import { GRAVE_MAX } from './consts';
import { untag } from './keys';
import type { MachineParts, Object3D } from './types';

/** Free the geometries under `root`, and the instance buffers (an instanced mesh frees those on its own 'dispose' event). The materials stay. */
function freeShapes(root: Object3D): void {
  root.traverse((o) => {
    if (o instanceof InstancedMesh) {
      o.dispose();
    }
    if ('geometry' in o && o.geometry instanceof BufferGeometry) {
      o.geometry.dispose();
    }
  });
}

/**
 * Take `root` out of the machine. It is hidden first: the stand-ins of `partLod` know a part by its hiding, and are made again without it. It
 * answers to no id. The oldest of more than `GRAVE_MAX` is freed whole.
 */
export function bury(m: MachineParts, root: Object3D): void {
  root.visible = false;
  untag(root);
  root.removeFromParent();
  freeShapes(root);
  m.graveyard.push(root);
  while (m.graveyard.length > GRAVE_MAX) {
    const old = m.graveyard.shift();
    if (old) {
      disposeTree(old);
    }
  }
}
