// The light bake's export (`src/features/room/light.md`, "Offline bakes"; T179). `bake.mjs` imports it into the game's page through the dev
// server and calls `exportRoom`: it reads the room as the game built it and hands back what Blender needs. The meshes (in Blender's frame:
// metres, z up), each a receiver (it gets a lightmap) or only a blocker; each light group's lights at full power (`Room3D.lightGroups`); the
// sun's directions. The decor that makes way for a machine exports whichever of it shows, with its pass (`BakeMesh.state`); what can stand anywhere does not, and reads the light grid (`lightGrid`). A receiver carries the hash the game finds it by (`meshHash`, `lightmapmix.ts`), since a merged mesh has no name of its own.
import * as THREE from 'three';
import { MIN_AREA, hasAo, meshHash, shown, solid } from '@/core/render/three/lightmapmix';
import { partsOf } from '@/core/render/three/merge';
import { guestSets } from '@/features/room/render/three/backwall/backwall';
import type * as backwallTypes from '@/features/room/render/three/backwall/backwall';
import * as room3d from '@/features/room/render/three/room3d';
import { CEIL_Y, EAST_X, FLOOR_Y, FRONT_Z, WEST_X, sunDir } from '@/features/room/render/three/roomplan';
import * as blender from './blender';

/** What the export reads of the room (`Room3D`): its root, its frame (to set the lights to full power), its light groups, and the sets that come and go. */
export interface BakeRoom {
  root: THREE.Object3D;
  frame: (f: Parameters<room3d.Room3D['frame']>[0], dt: number) => void;
  lightGroups: () => { id: string; lights: THREE.Light[]; whole?: boolean }[];
  sets?: backwallTypes.RackStates;
}

const isMesh = (o: THREE.Object3D): o is THREE.Mesh => o instanceof THREE.Mesh;

/** One mesh (or one instance of it) for the export: where it is in the world and whether it gets a lightmap. */
interface Piece {
  o: THREE.Mesh;
  mm: THREE.MeshStandardMaterial;
  world: THREE.Matrix4;
  receiver: boolean;
}

type State = blender.BakeMesh['state'];
/** The pass each set of the decor bakes in: those that never stand in each other's place share one. The back wall's own set is a part of the empty room. */
const passesOf = ({ drawers, cabinet, legs }: backwallTypes.RackStates): [THREE.Object3D, State][] => [
  [drawers, 'decor'],
  [cabinet, 'decor'],
  [legs, 'legs'],
];

/** The points of the light grid (`lightgrid.ts`): off the walls, and each about 80 cm from the next. */
const GRID = {
  size: [7, 4, 5],
  from: [WEST_X + 4000, -FLOOR_Y + 4500, 5000],
  to: [EAST_X - 4000, -CEIL_Y - 4800, FRONT_Z - 4000],
} as const;

/** The grid's plan in the game's units, and its points in Blender's frame: x first, then y, then z. */
export function lightGrid(): Pick<blender.BakeScene, 'grid' | 'points'> {
  const { size, from, to } = GRID,
    step = (k: 0 | 1 | 2): number => (to[k] - from[k]) / (size[k] - 1),
    grid: blender.BakeScene['grid'] = { size: [...size], from: [...from], step: [step(0), step(1), step(2)] },
    points: [number, number, number][] = [];
  for (let z = 0; z < size[2]; z++) {
    for (let y = 0; y < size[1]; y++) {
      for (let x = 0; x < size[0]; x++) {
        points.push(blender.toB(from[0] + x * step(0), from[1] + y * step(1), from[2] + z * step(2)));
      }
    }
  }
  return { grid, points };
}

/** The export's meshes: each piece found, named and encoded for Blender. */
class MeshList {
  readonly meshes: blender.BakeMesh[] = [];
  /** The state of the meshes that come next. */
  state: State;
  private states = new Map<THREE.Object3D, State>();
  private guests = new Set<THREE.Object3D>();
  private readonly names = new Map<string, number>();

  constructor(private readonly toRoom: THREE.Matrix4) {}

  add({ o, mm, world, receiver }: Piece): void {
    // (a mesh the game lit with the last bake has lost its index: it keeps the hash the bake found it by)
    const g = blender.geometry(o.geometry, new THREE.Matrix4().multiplyMatrices(this.toRoom, world)),
      known: unknown = o.userData['bakeHash'],
      hash = typeof known === 'string' ? known : meshHash(g.room, g.index);
    // a readable name: the material's colour and the vertex count, numbered when two match
    const base = `${o.name || 'mesh'}-${mm.color.getHexString()}${mm.map ? '-map' : ''}-${g.pos.length / 3}`,
      k = this.names.get(base) ?? 0;
    this.names.set(base, k + 1);
    this.meshes.push({
      name: k > 0 ? `${base}-${k}` : base,
      hash,
      receiver: receiver && g.area >= MIN_AREA,
      ...(this.state ? { state: this.state } : {}),
      pos: blender.b64(g.pos),
      nrm: blender.b64(g.nrm),
      index: g.index ? blender.b64(g.index) : null,
      colour: blender.albedo(mm),
      roughness: mm.roughness,
      metalness: mm.metalness,
      area: g.area,
    });
  }

  /** One object's meshes: a palette mesh's sources, an instanced mesh's instances, or the mesh itself. */
  visit(o: THREE.Object3D, receivers: boolean): void {
    if (!isMesh(o) || o instanceof THREE.SkinnedMesh || !shown(o) || Array.isArray(o.material)) {
      return;
    }
    const m = o,
      mat: THREE.Material = m.material;
    if (!solid(mat)) {
      return;
    }
    const parts = partsOf(m);
    // a palette mesh (`mergePalette`, `mergeSiblings`): the meshes it was merged from, each placed by the palette mesh's own matrix, with its own colour, hash and receiver's right
    if (parts.length > 0) {
      for (const p of parts) {
        // (a palette mesh takes in only standard materials: `paletteOf` in `palettematerial.ts`)
        const pm: THREE.Material | THREE.Material[] = p.mesh.material;
        if (pm instanceof THREE.MeshStandardMaterial) {
          this.add({
            o: p.mesh,
            mm: pm,
            world: new THREE.Matrix4().multiplyMatrices(m.matrixWorld, p.inMesh),
            receiver: receivers && !hasAo(p.mesh.geometry),
          });
        }
      }
      return;
    }
    if (m instanceof THREE.InstancedMesh) {
      const im = new THREE.Matrix4();
      for (let i = 0; i < m.count; i++) {
        m.getMatrixAt(i, im);
        this.add({ o: m, mm: mat, world: new THREE.Matrix4().multiplyMatrices(m.matrixWorld, im), receiver: false });
      }
      return;
    }
    this.add({ o: m, mm: mat, world: m.matrixWorld, receiver: receivers && !hasAo(m.geometry) });
  }

  /** All the meshes under `root`, each in its set's state. (A LOD stand-in, `partlod.ts`, copies meshes that export already: skip it.) */
  walk(root: THREE.Object3D, receivers: boolean): void {
    const standIn: unknown = root.userData['standIn'],
      was = this.state;
    if (standIn === true || this.guests.has(root)) {
      return;
    }
    this.state = this.states.get(root) ?? was;
    this.visit(root, receivers);
    for (const c of root.children) {
      this.walk(c, receivers);
    }
    this.state = was;
  }

  /** The room, with every set of its decor, whichever shows now, and none of those that the bake has no map for. */
  room({ root, sets }: BakeRoom): void {
    this.states = new Map(sets ? passesOf(sets) : []);
    this.guests = new Set(sets ? guestSets(sets) : []);
    const hidden = [...this.states.keys()].filter((s) => !s.visible);
    for (const s of hidden) {
      s.visible = true;
    }
    this.walk(root, true);
    for (const s of hidden) {
      s.visible = false;
    }
  }
}

/** The night the bake lights the room at, with the screen on. */
const BAKE_FRAME: Parameters<room3d.Room3D['frame']>[0] = {
  hour: 23,
  screen: { live: false, text: '' },
  router: 1,
  isp: 0,
  t: 0,
};

/**
 * The room as Blender bakes it. `room`: the game's room (`BakeRoom`: its lights are read at full power: the night with the desk lamp and the
 * screen on); `extra`: other roots that only block (the machine); Synchronous, so the game's next frame (which sets the lights back) comes after it.
 */
export function exportRoom(room: BakeRoom, extra: THREE.Object3D[] = []): blender.BakeScene {
  room.frame(BAKE_FRAME, 1);
  room.root.updateMatrixWorld(true);
  for (const e of extra) {
    e.updateMatrixWorld(true);
  }
  const toRoom = new THREE.Matrix4().copy(room.root.matrixWorld).invert(),
    list = new MeshList(toRoom);
  list.room(room);
  for (const e of extra) {
    list.walk(e, false);
  }
  const groups = room.lightGroups().map(({ id, lights, whole = false }) => ({
    id,
    whole,
    lights: lights.map((l) => blender.readLight(l, toRoom)),
  }));
  // the sun bakes only at the hours it is up and comes in by the glass (it looks north: `sunIn` in `room3d/frame.ts`)
  const suns = room3d.SUN_HOURS.map((hour) => ({ hour, d: sunDir(hour) }))
    .filter(({ d }) => d[1] > 0 && -d[2] > 0.02)
    .map(({ hour, d }) => ({ hour, dir: blender.dirB(new THREE.Vector3(...d)) }));
  const lo = blender.toB(WEST_X, -FLOOR_Y, FRONT_Z),
    hi = blender.toB(EAST_X, -CEIL_Y, 0);
  return {
    meshes: list.meshes,
    groups,
    suns,
    sunHours: room3d.SUN_HOURS,
    room: [lo[0], lo[1], lo[2], hi[0], hi[1], hi[2]],
    ...lightGrid(),
  };
}
