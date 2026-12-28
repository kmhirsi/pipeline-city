// What the far PC is made from (docs/render/farpc.md): every mesh that the still machine draws, with its material, and its fans and state lights by name.
import { CustomBlending, DoubleSide, Matrix4, Vector3 } from 'three';
import type * as threeTypes from 'three';
import { lowOf } from '@/core/render/three/merge';
import { isInstancedMesh, isMesh } from '@/core/render/three/nodes';
import type { Snapshot } from '@/worker/protocol';
import { fanFed } from '../machine/frame';
import type { Machine3D } from '../machine3d';
import { FAN_LAMP, wayAt } from './shape/types';
import type * as shapeTypes from './shape/types';

/** The lights with a state of their own: the front strip shows the machine's state, the error light, the disk's blink, and the strips and rings that come up and go down with the fans. Any other glow is on while the machine runs. */
export const LAMP = { none: 0, strip: 1, error: 2, disk: 3, fan: FAN_LAMP } as const;

/** A run of a mesh that draws with one material. */
export interface Source {
  geometry: threeTypes.BufferGeometry;
  material: threeTypes.MeshStandardMaterial;
  start: number;
  count: number;
  /** Its places in the machine's space. */
  at: Float32Array;
  lamp: number;
  /** It gives light. */
  lit: boolean;
  /** It gives light by a picture of its own. */
  dots: boolean;
  /** The rotor it turns with (an index of `rotors`), or -1. */
  rotor: number;
}

export interface Reading {
  /** One a part of the job (`partSteps`). */
  sources: Source[];
  rotors: shapeTypes.ShapeRotor[];
  /** The case: its least and its greatest corner. */
  lo: [number, number, number];
  hi: [number, number, number];
  /** The case's glass, or null: it draws as it is. */
  glass: threeTypes.Mesh | null;
}

const isStandard = (m: threeTypes.Material): m is threeTypes.MeshStandardMaterial =>
  'isMeshStandardMaterial' in m && m.isMeshStandardMaterial === true;

/** Is it the case's window? (The only glass whose light is added to what is behind it.) */
const isWindow = (m: threeTypes.Material): boolean => m.transparent && m.blending === CustomBlending;
/** The case's window, or null. */
export function windowOf(m: Pick<Machine3D, 'root'>): threeTypes.Mesh | null {
  let out: threeTypes.Mesh | null = null;
  m.root.traverse((o) => {
    if (isMesh(o) && [o.material].flat().some((x) => isWindow(x))) {
      out = o;
    }
  });
  return out;
}

/** A see-through part clearer than this is not seen from afar; a denser one is solid there. */
const CLEAR = 0.3;

/** Does it give light (not a print that glows a little)? */
const glows = ({ emissive, emissiveIntensity }: threeTypes.MeshStandardMaterial): boolean =>
  emissiveIntensity * Math.max(emissive.r, emissive.g, emissive.b) > 0.2;

/** Is a surface of it seen from afar? */
const shows = (m: threeTypes.Material): m is threeTypes.MeshStandardMaterial =>
  isStandard(m) && m.visible && !(m.transparent && !m.map && m.opacity < CLEAR);

/** The geometry that the mesh has at the room's overview: its lower level, if it has one (`lowOf`). A stand-in is made of those. */
const fromAfar = ({ geometry, material }: threeTypes.Mesh): threeTypes.BufferGeometry =>
  Array.isArray(material) ? geometry : (lowOf(geometry) ?? geometry);

/** The runs of a mesh, one a material: its first corner, how many, and the material. */
function runsOf(
  { material }: threeTypes.Mesh,
  g: threeTypes.BufferGeometry,
): { start: number; count: number; material: threeTypes.Material }[] {
  const all = g.index?.count ?? g.getAttribute('position').count;
  if (!Array.isArray(material)) {
    return [{ start: 0, count: Math.min(all, g.drawRange.count), material }];
  }
  return g.groups.flatMap(({ start, count, materialIndex }) => {
    const own = material[materialIndex ?? 0];
    return own ? [{ start, count: Math.min(count, all - start), material: own }] : [];
  });
}

/** The corners of a geometry, three numbers each, as a list of its own (a worker takes it). */
function cornersOf(g: threeTypes.BufferGeometry): Float32Array {
  const p = g.getAttribute('position');
  if (p.itemSize === 3 && p.array instanceof Float32Array && !('isInterleavedBufferAttribute' in p)) {
    return new Float32Array(p.array);
  }
  const out = new Float32Array(3 * p.count);
  for (let i = 0; i < p.count; i++) {
    out.set([p.getX(i), p.getY(i), p.getZ(i)], 3 * i);
  }
  return out;
}

const M = new Matrix4(),
  COPY = new Matrix4();

/** Where a mesh stands in the machine's space: one matrix, or one a copy. */
function placesOf(m: threeTypes.Mesh, toRoot: Matrix4): Float32Array {
  M.multiplyMatrices(toRoot, m.matrixWorld);
  if (!isInstancedMesh(m)) {
    return new Float32Array(M.elements);
  }
  const out = new Float32Array(16 * m.count);
  for (let i = 0; i < m.count; i++) {
    m.getMatrixAt(i, COPY);
    out.set(COPY.premultiply(M).elements, 16 * i);
  }
  return out;
}

/** The rotors of the machine's fans, and which one each of their objects is under. */
function rotorsOf(
  m: Machine3D,
  s: Snapshot,
  toRoot: Matrix4,
): { list: shapeTypes.ShapeRotor[]; nth: Map<threeTypes.Object3D, number> } {
  const list: shapeTypes.ShapeRotor[] = [],
    nth = new Map<threeTypes.Object3D, number>(),
    at = new Vector3(),
    axle = new Vector3();
  // (one with its lead out stands still)
  for (const { rotor } of m.fans.filter((f) => fanFed(f, s))) {
    M.multiplyMatrices(toRoot, rotor.matrixWorld);
    at.setFromMatrixPosition(M);
    axle.setFromMatrixColumn(M, 2);
    const e = axle.toArray().map((v) => Math.abs(v)),
      a = e.indexOf(Math.max(...e));
    nth.set(rotor, list.length);
    list.push({ mid: [at.x, at.y, at.z], way: wayAt(a, axle.getComponent(a) < 0) });
  }
  return { list, nth };
}

/** The lamp a material is, of the machine's. */
function lampOf(m: Machine3D, x: threeTypes.Material): number {
  if (x === m.strip) {
    return LAMP.strip;
  }
  if (x === m.leds?.err) {
    return LAMP.error;
  }
  if (x === m.leds?.disk) {
    return LAMP.disk;
  }
  return m.fans.some((f) => f.ring === x) ? LAMP.fan : LAMP.none;
}

/** Reads which meshes the machine draws now (its stand-ins too), and where. */
export function readMachine(m: Machine3D, s: Snapshot): Reading {
  m.root.updateWorldMatrix(true, true);
  const toRoot = m.root.matrixWorld.clone().invert(),
    rotors = rotorsOf(m, s, toRoot),
    out: Reading = {
      sources: [],
      rotors: rotors.list,
      lo: m.caseBox.min.toArray(),
      hi: m.caseBox.max.toArray(),
      glass: null,
    };
  const take = (o: threeTypes.Mesh, rotor: number): void => {
    const geometry = fromAfar(o);
    for (const { start, count, material } of runsOf(o, geometry)) {
      if (isWindow(material)) {
        out.glass = o;
      } else if (count >= 3 && shows(material)) {
        out.sources.push({
          geometry,
          material,
          start,
          count,
          at: placesOf(o, toRoot),
          lamp: lampOf(m, material),
          lit: !material.emissiveMap && glows(material),
          dots: material.emissiveMap !== null && !material.map && glows(material),
          rotor,
        });
      }
    }
  };
  const walk = (o: threeTypes.Object3D, rotor: number): void => {
    if (!o.visible) {
      return;
    }
    const turns = rotors.nth.get(o) ?? rotor;
    if (isMesh(o) && (o.layers.mask & 1) !== 0) {
      take(o, turns);
    }
    for (const c of o.children) {
      walk(c, turns);
    }
  };
  walk(m.root, -1);
  return out;
}

/** The corners copied between two yields. */
const COPIED = 60_000;

/** The parts of the job, copied for the worker a little at a time. */
export function* partSteps(sources: readonly Source[]): Generator<undefined, shapeTypes.ShapePart[]> {
  const known = new Map<threeTypes.BufferGeometry, Pick<shapeTypes.ShapePart, 'pos' | 'index'>>(),
    out: shapeTypes.ShapePart[] = [];
  let since = 0;
  for (const { geometry: g, material, start, count, at, lamp, lit, dots, rotor } of sources) {
    let lists = known.get(g);
    if (!lists) {
      lists = { pos: cornersOf(g), index: g.index ? Uint32Array.from(g.index.array) : null };
      known.set(g, lists);
      since += lists.pos.length / 3 + (lists.index?.length ?? 0);
    }
    // (the places stay here too: the pictures are taken with them)
    out.push({
      ...lists,
      start,
      count,
      at: new Float32Array(at),
      both: material.side === DoubleSide,
      lamp,
      lit,
      dots,
      rotor,
    });
    if (since > COPIED) {
      since = 0;
      yield;
    }
  }
  return out;
}
