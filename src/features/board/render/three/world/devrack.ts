// Dev only: the server rack stood in the room, to judge it there (docs/render/rack.md). `?rack` in the page's address, or `__board.rack({...})`. The game does
// not build it. Its place (`RACK_SPOT`, under the desk's east end) has the drawer unit and the backpack now: this view cuts them out and stands two legs there.
import { Box3, BufferAttribute, Group, Vector3 } from 'three';
import type * as threeTypes from 'three';
import { SEG, post } from '@/core/render/three/geometry';
import { mat } from '@/core/render/three/materials';
import { isMesh } from '@/core/render/three/nodes';
import { STEEL } from '@/features/room/render/three/palette';
import { DESK_D, DESK_TOP, FLOOR_Y, PED, RACK_SPOT, packWest } from '@/features/room/render/three/roomplan';
import { Rack } from '../rack/rack';
import { RACKS, mm } from '../rack/plan';
import { cheap, uncheap } from './build';
import type { World } from './world';

/** How the rack stands: which server is out, how far (0 to 1), its lid off; `at`: another place for its back's middle (world, on the floor) and its turn. */
export interface RackPose {
  server?: number;
  out?: number;
  lid?: boolean;
  at?: { x: number; z: number; turn: number };
}

interface Stood {
  rack: Rack;
  legs: Group;
  room: World['held']['room'];
  at: RackPose['at'];
}

let stood: Stood | null = null;

/** Takes the triangles of `m` that lie wholly in the box `b` out of it. */
function cutOut(m: threeTypes.Mesh, b: Box3): void {
  const g = m.geometry,
    p = g.getAttribute('position'),
    v = new Vector3(),
    keep: number[] = [],
    n = g.index?.count ?? p.count;
  const inside = (i: number): boolean => b.containsPoint(v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld));
  for (let i = 0; i < n; i += 3) {
    const tri = [0, 1, 2].map((k) => g.index?.getX(i + k) ?? i + k);
    if (!tri.every((k) => inside(k))) {
      keep.push(...tri);
    }
  }
  if (keep.length < n) {
    const cut = g.clone();
    cut.clearGroups();
    cut.setIndex(new BufferAttribute(new Uint32Array(keep), 1));
    m.geometry = cut;
  }
}

/** The drawer unit and the backpack leave the room; two legs hold the desk in their stead. */
function clearSpot(w: World, legs: Group): void {
  const { room } = w.held;
  if (!room) {
    return;
  }
  const { desk, ys } = room.geo,
    under = ys + DESK_TOP,
    ped = desk.x1 - PED.in,
    boxes = [
      new Box3(new Vector3(ped - 60, -FLOOR_Y - 60, 200), new Vector3(desk.x1 + 60, 30 - under, DESK_D)),
      new Box3(new Vector3(packWest(room.geo) - 200, -FLOOR_Y - 60, 4000), new Vector3(ped, 60 - under, DESK_D)),
    ];
  room.root.updateMatrixWorld(true);
  const meshes: threeTypes.Mesh[] = [];
  room.root.traverse((o) => {
    if (isMesh(o) && !Array.isArray(o.material)) {
      meshes.push(o);
    }
  });
  for (const m of meshes) {
    const own = new Box3().setFromObject(m);
    for (const b of boxes.filter((x) => x.intersectsBox(own))) {
      cutOut(m, b);
    }
  }
  const steel = mat(STEEL, { roughness: 0.45, metalness: 0.4 });
  for (const z of [1000, DESK_D - 1000]) {
    legs.add(post({ x: desk.x1 - 700, y: FLOOR_Y, z, r: 280, h: FLOOR_Y - under, sides: SEG.drum }, steel));
  }
}

/** The rack's place: its back's middle on the floor. */
function place(w: World, { rack, at }: Stood): void {
  const { room } = w.held;
  if (at) {
    rack.root.position.set(at.x, -FLOOR_Y, at.z);
    rack.root.rotation.y = at.turn;
  } else if (room) {
    rack.root.position.set(room.geo.desk.x1 - RACK_SPOT.in + RACK_SPOT.w / 2, -FLOOR_Y, RACK_SPOT.z0);
  }
  rack.root.updateMatrixWorld(true);
}

/** Each frame: the rack follows the room it stands in, runs, and draws by its distance. */
function tick(w: World): void {
  if (!stood) {
    return;
  }
  const { stage, held } = w,
    { rack, legs } = stood;
  if (held.room !== stood.room) {
    stood.room = held.room;
    legs.clear();
    if (!stood.at) {
      clearSpot(w, legs);
    }
    place(w, stood);
    stage.shadows.reset();
  }
  rack.run(performance.now() / 1000);
  rack.see(stage.camera, stage.H);
  stage.demand.ask();
  requestAnimationFrame(() => {
    tick(w);
  });
}

/** Stands the rack in the room, or poses it again (`null`: it goes; the drawer unit comes back with the next room). Returns its size in the room. */
export function standRack(w: World, pose: RackPose | null = {}): { w: number; h: number; d: number } | null {
  if (pose === null || (stood && pose.at !== stood.at)) {
    if (stood) {
      uncheap(w, stood.rack.root);
      stood.rack.root.removeFromParent();
      stood.legs.removeFromParent();
      stood.rack.dispose();
    }
    stood = null;
  }
  if (pose === null) {
    return null;
  }
  if (!stood) {
    const rack = new Rack(),
      legs = new Group();
    stood = { rack, legs, room: null, at: pose.at };
    w.stage.scene.add(rack.root, legs);
    tick(w);
  }
  const { server = 1, out = 0, lid = false } = pose;
  stood.rack.pull(server, out, lid);
  // (Low: the machine's own materials, so the rack brings no program of its own)
  cheap(w, stood.rack.root);
  w.stage.shadows.reset();
  const size = new Box3().setFromObject(stood.rack.root).getSize(new Vector3());
  return { w: size.x, h: size.y, d: mm(RACKS.half.d) };
}

/** The page's address asks for the rack (`?rack`): it stands once the room does. */
export function rackByAddress(w: World): void {
  if (!new URLSearchParams(location.search).has('rack')) {
    return;
  }
  const wait = setInterval(() => {
    if (w.held.room && w.held.machine) {
      clearInterval(wait);
      standRack(w);
    }
  }, 500);
}
