// The machine's corners that the pictures of a far PC show, as one geometry in the machine's space (`paint.ts`).
import { BufferAttribute, BufferGeometry, Matrix3, Matrix4, Vector3 } from 'three';
import type * as readTypes from './read';
import { at } from './shape/types';
import type * as shapeTypes from './shape/types';

type Source = readTypes.Source;

/** The corners read between two yields. */
const READ = 6000;
/** What the corners carry: the place, the normal with the metal, the picture's place, the root of the colour with the gloss. */
interface Corners {
  position: Float32Array;
  aFace: Int8Array;
  uv: Float32Array;
  aTone: Uint8Array;
}

const P = new Vector3(),
  M4 = new Matrix4(),
  M3 = new Matrix3(),
  UV = new Vector3();

const byte = (v: number): number => Math.round(Math.min(1, v) * 255);

/** Fills the corners of one shot. */
function read(
  shot: shapeTypes.Shot,
  { geometry: g, material, at: places }: Source,
  { out, picks }: { out: Corners; picks: Uint32Array },
): void {
  const pos = g.getAttribute('position'),
    get = (name: string) => (g.hasAttribute(name) ? g.getAttribute(name) : null),
    nrm = get('normal'),
    uv = get('uv'),
    pc = get('_pc'),
    prm = get('_prm'),
    map = material.map ?? material.emissiveMap;
  M4.fromArray(places, 16 * shot.copy);
  M3.getNormalMatrix(M4);
  map?.updateMatrix();
  const { r, g: green, b } = material.color;
  for (let i = shot.start; i < shot.start + shot.count; i++) {
    const v = at(picks, i);
    P.fromBufferAttribute(pos, v)
      .applyMatrix4(M4)
      .toArray(out.position, 3 * i);
    if (nrm) {
      P.fromBufferAttribute(nrm, v)
        .applyMatrix3(M3)
        .normalize()
        .multiplyScalar(127)
        .toArray(out.aFace, 4 * i);
    }
    if (uv && map) {
      UV.set(uv.getX(v), uv.getY(v), 1).applyMatrix3(map.matrix);
      out.uv[2 * i] = UV.x;
      out.uv[2 * i + 1] = UV.y;
    }
    // (a merged mesh has its parts' colours on its corners)
    out.aTone[4 * i] = byte(Math.sqrt(pc ? pc.getX(v) : r));
    out.aTone[4 * i + 1] = byte(Math.sqrt(pc ? pc.getY(v) : green));
    out.aTone[4 * i + 2] = byte(Math.sqrt(pc ? pc.getZ(v) : b));
    out.aTone[4 * i + 3] = byte(prm ? prm.getX(v) : material.roughness);
    out.aFace[4 * i + 3] = Math.round((prm ? prm.getY(v) : material.metalness) * 127);
  }
}

/** The machine's corners that the pictures show, in one geometry. */
export function* cornersOf(
  sources: readonly Source[],
  shape: shapeTypes.ShapeOut,
): Generator<undefined, BufferGeometry> {
  const n = shape.picks.length,
    out: Corners = {
      position: new Float32Array(3 * n),
      aFace: new Int8Array(4 * n),
      uv: new Float32Array(2 * n),
      aTone: new Uint8Array(4 * n),
    },
    done = new Set<number>();
  let since = 0;
  for (const shot of shape.charts.flatMap((c) => c.shots)) {
    const source = sources[shot.part];
    if (done.has(shot.start) || !source) {
      continue;
    }
    done.add(shot.start);
    read(shot, source, { out, picks: shape.picks });
    since += shot.count;
    if (since > READ) {
      since = 0;
      yield;
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(out.position, 3));
  g.setAttribute('aFace', new BufferAttribute(out.aFace, 4, true));
  g.setAttribute('uv', new BufferAttribute(out.uv, 2));
  g.setAttribute('aTone', new BufferAttribute(out.aTone, 4, true));
  return g;
}
