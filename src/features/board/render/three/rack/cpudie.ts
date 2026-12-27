// A server's processor from near (docs/render/rack.md "The dies"): what covers it goes and its die shows, by the PC's own zooms (`cooler`, `dieShow` in lod.ts).
// The die is the PC's own block of silicon (`die3d.ts`), built when the camera first comes to it. The live layer runs on `root` (`serverdies.ts`).
import type * as threeTypes from 'three';
import { DEVICE_LOD, dieShow, smooth } from '@/core/render/lod/lod';
import { fadeTree } from '@/core/render/three/artlod';
import type * as artlodTypes from '@/core/render/three/artlod';
import type * as specsTypes from '@/features/board/sim/specs';
import { DIE } from '../../layout/layout';
import { dieArt, silicon } from '../die3d';
import type * as closeupTypes from '../showcase/closeup';
import { zoomSeen } from './near';
import type * as nearTypes from './near';
import type { Processor } from './socket';

/** The zoom from which a die is built: before its lid starts to go. */
const FROM = 0.1;
/** The die's height over its substrate (units), as the PC's. */
const HIGH = 16;

/** The baked floorplans of a set of art, by the model of the processor: the two dies of a server wear one. */
const baked = new WeakMap<closeupTypes.NearHost['art'], Map<string, artlodTypes.Bake>>();
function artOf({ art, T }: closeupTypes.NearHost, spec: specsTypes.CpuSpec): artlodTypes.Bake {
  const known = baked.get(art) ?? new Map<string, artlodTypes.Bake>(),
    bake = known.get(spec.id) ?? dieArt(art, T, spec).bake;
  known.set(spec.id, bake);
  baked.set(art, known);
  return bake;
}

export class CpuDie {
  /** The zoom at the die now (screen pixels a unit, less off the middle of the view). */
  zoom = 0;
  private face: artlodTypes.ArtSurface | null = null;
  private spec: specsTypes.CpuSpec | null = null;
  private faded = 0;

  constructor(
    private readonly part: Pick<Processor, 'root' | 'lid' | 'die'>,
    private readonly near: closeupTypes.NearHost | undefined,
  ) {}

  /** The face of the die, where its live layer runs; null: not built yet. */
  get root(): threeTypes.Object3D | null {
    return this.face?.root ?? null;
  }

  /** The processor in the socket; null: none. */
  wear(spec: specsTypes.CpuSpec | null): void {
    if (spec?.id !== this.spec?.id && this.face) {
      this.near?.art.drop(this.face);
      this.part.die.clear();
      this.face = null;
    }
    this.spec = spec;
    this.part.root.visible = spec !== null;
  }

  /** By the camera: its lid, and how far what stands over the processor is gone (0 to 1). */
  see(view: nearTypes.View): number {
    const { part, near, spec } = this;
    this.zoom = zoomSeen(view, part.die);
    if (!near || !spec) {
      return 0;
    }
    if (!this.face && this.zoom > FROM) {
      this.face = silicon(part.die, { art: near.art, bake: artOf(near, spec) }, [0, HIGH]);
    }
    const a = dieShow(this.zoom, DIE.w);
    if (this.face && a !== this.faded) {
      this.faded = a;
      fadeTree(part.lid, 1 - a);
    }
    if (this.face) {
      this.face.root.visible = a > 0.01;
    }
    return smooth(DEVICE_LOD.cooler.fade[0], DEVICE_LOD.cooler.fade[1], this.zoom);
  }
}
