// The programs of the airflow lens, linked while the player looks at the menu or plays (docs/render/load.md): the first frame of the lens would wait for them.
// three drops a program with the last material that draws with it, so one of each picture of the lens stays here for good.
import { Group } from 'three';
import { startPrograms } from '@/core/render/three/compile';
import type * as compileTypes from '@/core/render/three/compile';
import type * as madeTypes from '../far/made';
import { TRAIL } from './particles';
import { makeVeil, Ribbons } from './ribbons';
import { Water } from './water';

let kit: Group | null = null;

/** The veil, a ribbon and a water of nothing. */
const newKit = (): Group =>
  new Group().add(
    makeVeil(),
    new Ribbons({
      P: new Float32Array(3 * TRAIL),
      T: new Float32Array(1),
      A: new Float32Array(1),
      K: new Uint8Array(1),
      cap: 1,
      count: 0,
    }).mesh,
    new Water({ runs: [], stops: [], level: [], length: 0 }).mesh,
  );

/** Starts them all. */
export function airPrograms({ renderer, scene, camera }: madeTypes.Place): compileTypes.Program[] {
  kit ??= newKit();
  return startPrograms(renderer, kit, { cam: camera, scene });
}
