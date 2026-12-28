// The programs of the far PCs, linked with the first picture of the room (docs/render/load.md): a far PC comes seconds after its PC, while the game is played. three
// drops a program with the last material that draws with it, so a model of nothing and one of each ink stay here for good.
import {
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  FrontSide,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  Vector3,
} from 'three';
import type * as threeTypes from 'three';
import { startPrograms, startShadowPrograms } from '@/core/render/three/compile';
import type * as compileTypes from '@/core/render/three/compile';
import { glassMat } from '../caseModel/looks';
import { glowPlane } from '../world/stillglow';
import { Atlas } from './atlas';
import { inkOf } from './ink';
import type * as madeTypes from './made';
import { FarModel } from './model';
import type * as shapeTypes from './shape/types';

/** A body of one triangle with no size. */
const NOTHING: shapeTypes.ShapeOut = {
  pos: new Float32Array(9),
  uv: new Float32Array(6),
  normal: new Int8Array(9),
  kind: new Uint8Array(12),
  index: Uint32Array.of(0, 1, 2),
  combs: [],
  charts: [],
  picks: new Uint32Array(),
  scale: 1,
  stats: { read: 0, kept: 0, boxes: 0, fine: 0, ms: 0 },
};

interface Kit {
  model: FarModel;
  /** The inks and what works on their pictures. */
  inks: threeTypes.Mesh;
}

let kit: Kit | null = null;

function newKit(): Kit {
  const atlas = new Atlas(1, 1),
    facing = { right: { value: new Vector3() }, up: { value: new Vector3() } },
    inks = [FrontSide, DoubleSide].map((side) =>
      inkOf(new MeshStandardMaterial({ side }), facing, { lamp: 0, dim: false }),
    ),
    // (as the corners of the pictures: no normals)
    g = new BufferGeometry()
      .setAttribute('position', new Float32BufferAttribute(NOTHING.pos, 3))
      .setAttribute('uv', new Float32BufferAttribute(NOTHING.uv, 2)),
    model = new FarModel({
      shape: NOTHING,
      rotors: [],
      atlas,
      glass: { geometry: new PlaneGeometry(0, 0), material: glassMat(1) },
      glow: glowPlane(),
      lo: [0, 0, 0],
      hi: [0, 0, 0],
    });
  return { model, inks: new Mesh(g, [...inks, ...atlas.filters, ...new Atlas(1, 2).filters]) };
}

/** Starts them all, in the lights of the scene as they are now. */
export function farPrograms({ renderer, scene, camera }: madeTypes.Place): compileTypes.Program[] {
  kit ??= newKit();
  const { model, inks } = kit;
  return [
    ...startPrograms(renderer, model.root, { cam: camera, scene }),
    ...startShadowPrograms(renderer, scene, { cam: camera, root: model.root }),
    ...startPrograms(renderer, inks, { cam: camera }),
  ];
}
