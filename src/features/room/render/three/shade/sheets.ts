// The shade that a thing leaves on the floor and on the wall behind it (`src/features/room/light.md`, "The shade sheets"): two dark see-through sheets for each thing that
// stands in the room (`ShadeAt`), all in one instanced draw. A sheet's picture is the light that the shape's boxes take away (`openAt`), worked out when the
// shape first stands somewhere.
import {
  DataArrayTexture,
  DoubleSide,
  InstancedBufferAttribute,
  InstancedMesh,
  LinearFilter,
  Matrix4,
  MeshBasicMaterial,
  PlaneGeometry,
  RedFormat,
  UnsignedByteType,
  Vector3,
} from 'three';
import type * as threeTypes from 'three';
import { seeThrough } from '@/core/render/three/pick';
import { FLOOR_Y, RUG } from '../roomplan';
import { openAt } from './boxshade';
import { SHAPES, SHAPE_NAMES } from './shapes';
import type * as shapesTypes from './shapes';

/** A sheet's picture: its texels a side. The most things that can stand in the room at a time. */
const N = 64,
  MOST = 32;
/** How far a sheet lies off its wall and off the floor, and off the floor where the rug (a pile of `RUG.h`) reaches under it. */
const LIFT = 140,
  ON_RUG = RUG.h + 20;
/** The share of a sheet at each open end over which its shade goes out. */
const FADE = 0.3;

/** A shape's two sheets in its own frame: x from `x0` to `x1`; the floor's part from the wall (`-gap`) to `z1`, the wall's up to `y1`. */
interface Reach {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  y1: number;
}

function reachOf(name: shapesTypes.ShapeName): Reach {
  const { boxes, gap }: shapesTypes.Shape = SHAPES[name],
    high = Math.max(...boxes.map((b) => b.y[1])),
    far = Math.min(14_000, 5000 + high / 2);
  return {
    x0: Math.min(...boxes.map((b) => b.x[0])) - far,
    x1: Math.max(...boxes.map((b) => b.x[1])) + far,
    z0: -gap,
    z1: Math.max(...boxes.map((b) => b.z[1])) + far,
    y1: high + far,
  };
}

const smooth = (x: number): number => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};

/** One sheet's picture into `out`: `v` 0 is where the floor and the wall meet, so it goes out at the other three ends only. */
function paint(out: Uint8Array, name: shapesTypes.ShapeName, wall: boolean): void {
  const { boxes, front = 1 }: shapesTypes.Shape = SHAPES[name],
    { x0, x1, z0, z1, y1 } = reachOf(name),
    power = wall ? front : 1,
    n = wall ? ([0, 0, 1] as const) : ([0, 1, 0] as const);
  for (let j = 0; j < N; j++) {
    const v = (j + 0.5) / N;
    for (let i = 0; i < N; i++) {
      const u = (i + 0.5) / N,
        x = x0 + (x1 - x0) * u,
        p = wall ? ([x, y1 * v, z0] as const) : ([x, 0, z0 + (z1 - z0) * v] as const),
        fade = smooth(Math.min(u, 1 - u) / FADE) * smooth((1 - v) / FADE);
      out[j * N + i] = Math.round(255 * fade * (1 - openAt(p, n, boxes) ** power));
    }
  }
}

/** Does the sheet (its corners in the world) reach the rug? */
function overRug(m: threeTypes.Matrix4): boolean {
  const at = [0, 1, 2, 3].map((k) => new Vector3(k & 1, k >> 1, 0).applyMatrix4(m)),
    xs = at.map((c) => c.x),
    zs = at.map((c) => c.z);
  return Math.max(...xs) > RUG.x0 && Math.min(...xs) < RUG.x1 && Math.max(...zs) > RUG.z0 && Math.min(...zs) < RUG.z1;
}

/** A thing's sheet as the way from a unit square (x and y from 0 to 1) to the world. */
function sheetAt({ shape, x, z, turn }: shapesTypes.ShadeAt, wall: boolean): threeTypes.Matrix4 {
  const { x0, x1, z0, z1, y1 } = reachOf(shape),
    m = new Matrix4().makeBasis(
      new Vector3(x1 - x0, 0, 0),
      wall ? new Vector3(0, y1, 0) : new Vector3(0, 0, z1 - z0),
      wall ? new Vector3(0, 0, 1) : new Vector3(0, -1, 0),
    );
  m.setPosition(x0, 0, wall ? z0 + LIFT : z0);
  m.premultiply(new Matrix4().makeRotationY(turn)).premultiply(new Matrix4().makeTranslation(x, -FLOOR_Y, z));
  if (!wall) {
    m.elements[13] += overRug(m) ? ON_RUG : LIFT;
  }
  return m;
}

/** A black sheet as thick as its picture says. */
function sheetMaterial(map: DataArrayTexture): MeshBasicMaterial {
  const m = new MeshBasicMaterial({ color: 0, transparent: true, depthWrite: false, side: DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.uniforms['uSheets'] = { value: map };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aSheet;\nvarying vec3 vSheet;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvSheet = vec3( position.xy, aSheet );');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform highp sampler2DArray uSheets;\nvarying vec3 vSheet;')
      .replace('#include <alphamap_fragment>', 'diffuseColor.a *= texture( uSheets, vSheet ).r;');
  };
  m.customProgramCacheKey = () => 'shade-sheets';
  return m;
}

/** The sheets of all the things that stand in the room. */
export class ShadeSheets {
  readonly mesh: threeTypes.InstancedMesh;
  private readonly texels = new Uint8Array(N * N * 2 * SHAPE_NAMES.length);
  private readonly map = new DataArrayTexture(this.texels, N, N, 2 * SHAPE_NAMES.length);
  private readonly layer = new InstancedBufferAttribute(new Float32Array(2 * MOST), 1);
  private readonly painted = new Set<shapesTypes.ShapeName>();

  constructor() {
    const { map } = this;
    map.format = RedFormat;
    map.type = UnsignedByteType;
    map.magFilter = LinearFilter;
    map.minFilter = LinearFilter;
    const square = new PlaneGeometry(1, 1).translate(0.5, 0.5, 0);
    square.setAttribute('aSheet', this.layer);
    this.mesh = seeThrough(new InstancedMesh(square, sheetMaterial(map), 2 * MOST));
    this.mesh.name = 'shade sheets';
    this.mesh.count = 0;
    // (its sheets lie all over the room, and before the other see-through things)
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -1;
  }

  /** These things stand in the room now, and no other. */
  set(things: readonly shapesTypes.ShadeAt[]): void {
    let n = 0;
    for (const t of things.slice(0, MOST)) {
      this.paint(t.shape);
      const at = 2 * SHAPE_NAMES.indexOf(t.shape);
      for (const wall of t.free === true ? [false] : [false, true]) {
        this.mesh.setMatrixAt(n, sheetAt(t, wall));
        this.layer.setX(n, at + Number(wall));
        n++;
      }
    }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.layer.needsUpdate = true;
  }

  private paint(name: shapesTypes.ShapeName): void {
    if (this.painted.has(name)) {
      return;
    }
    this.painted.add(name);
    const at = 2 * SHAPE_NAMES.indexOf(name) * N * N;
    paint(this.texels.subarray(at, at + N * N), name, false);
    paint(this.texels.subarray(at + N * N, at + 2 * N * N), name, true);
    this.map.needsUpdate = true;
  }

  dispose(): void {
    this.map.dispose();
    this.mesh.dispose();
  }
}
