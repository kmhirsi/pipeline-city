// The still casters, for the shadow cache's pictures (`shadowshares.ts`): those that show and are no movers, and which of them a light's map holds.
import type * as threeTypes from 'three';
import type * as boundsTypes from './shadowbounds';
import { within } from './shadowcasters';
import type * as castersTypes from './shadowcasters';
import { shownIn } from './shadowmovers';
import type * as moversTypes from './shadowmovers';
import type * as reachTypes from './shadowreach';
import { inViewOf } from './shadowsheet';

type Mesh = threeTypes.Mesh;

const isMesh = (o: threeTypes.Object3D): o is Mesh => 'isMesh' in o;

/** The meshes in and under `roots`. */
export function meshesIn(roots: readonly threeTypes.Object3D[]): Mesh[] {
  const out: Mesh[] = [];
  for (const root of roots) {
    root.traverse((o) => {
      if (isMesh(o)) {
        out.push(o);
      }
    });
  }
  return out;
}

export class Roster {
  constructor(
    private readonly casters: castersTypes.CasterScan,
    private readonly movers: moversTypes.Movers,
    private readonly reach: reachTypes.LightReach,
  ) {}

  /** Of `meshes`, those that were shown at the last scan. */
  known(meshes: readonly Mesh[]): Mesh[] {
    return meshes.filter((m) => this.casters.sees(m));
  }

  /** Of `meshes`, those that are no movers. */
  still(meshes: readonly Mesh[]): Mesh[] {
    return meshes.filter((m) => !within(m, this.movers.set));
  }

  /** Of `meshes`, the still casters that show in `scene` now. */
  standing(meshes: readonly Mesh[], scene: threeTypes.Object3D): Mesh[] {
    return this.still(this.known(meshes)).filter((m) => shownIn(m, scene));
  }

  /** Of `meshes`, those that the map of `l` can show. `moved`: the light has moved since the map's last draw. */
  inView(l: boundsTypes.Light, moved: boolean, meshes: Iterable<Mesh>): Mesh[] {
    return inViewOf({ l, moved, boundsAt: (m) => this.reach.boundsAt(m) }, meshes);
  }

  /** The still casters in `scene` that the map of `l` can show. */
  wanted(l: boundsTypes.Light, moved: boolean, scene: threeTypes.Object3D): Mesh[] {
    return this.standing(this.inView(l, moved, this.casters.all), scene);
  }
}
