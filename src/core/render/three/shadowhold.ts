// A draw that must make no shadow map: a share of a picture (`cityflow.ts`), a picture that no light reaches (`mirror.ts`).
import type * as threeTypes from 'three';

/** The switches of the renderer's shadow maps. */
export type MapSwitch = Pick<threeTypes.WebGLRenderer['shadowMap'], 'autoUpdate' | 'needsUpdate'>;

/**
 * Runs `draw` with no shadow map drawn in it; a map due keeps its request (`ShadowCache`). A share of a scene would leave casters out of the
 * map, and the shadow pass binds the frame's target again as it ends.
 */
export function holdShadowMaps(maps: MapSwitch, draw: () => void): void {
  const { autoUpdate, needsUpdate } = maps;
  maps.autoUpdate = false;
  maps.needsUpdate = false;
  draw();
  maps.autoUpdate = autoUpdate;
  maps.needsUpdate = needsUpdate;
}
