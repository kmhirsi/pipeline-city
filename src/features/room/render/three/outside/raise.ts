// The buildings' rings (`towers/rings.ts`) as the scene's meshes (`citybuild.ts`): each with its depth, its sweep, and what casts its shadows.
import { Mesh } from 'three';
import { casterMesh } from './casters';
import { Sweep } from './sweep';
import { FAR_FROM } from './towers/facade';
import type * as facadeTypes from './towers/facade';
import type * as lowfacadeTypes from './lowfacade';
import { depthMaterial, depthOf } from './towers/prepass';
import type * as ringsTypes from './towers/rings';

/** The material of the buildings: High's and Medium's, or Low's. */
export type Facade =
  ReturnType<typeof facadeTypes.facadeMaterial> | ReturnType<typeof lowfacadeTypes.lowFacadeMaterial>;

/** The rings' meshes on the facade's material, those that only cast, and the sweeps that cut both. */
export function raiseRings(
  rings: readonly ringsTypes.MassRing[],
  facade: Facade,
): { mass: Mesh[]; casters: Mesh[]; sweeps: Sweep[] } {
  const sweeps: Sweep[] = [],
    casters: Mesh[] = [];
  // (Low's facade reads a baked picture: too cheap a shader to draw the walls twice for)
  const deep = 'far' in facade ? depthMaterial(facade.u) : null;
  const mass = rings.map(({ geometry, balls, at, from, cast }) => {
    // (a ring no street lamp reaches: the shader without the lamps' loop, `FAR_FROM`)
    const m = new Mesh(geometry, 'far' in facade && from >= FAR_FROM ? facade.far : facade.mat);
    m.castShadow = cast === null;
    m.receiveShadow = true;
    if (deep) {
      m.add(depthOf(m, deep));
    }
    sweeps.push(new Sweep(balls, [{ mesh: m, at }], cast ? 'eye' : 'both'));
    if (cast) {
      const { mesh, sweep } = casterMesh(cast);
      casters.push(mesh);
      sweeps.push(sweep);
    }
    return m;
  });
  return { mass, casters, sweeps };
}
