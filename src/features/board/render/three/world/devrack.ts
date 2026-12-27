/* oxlint-disable import/max-dependencies -- a dev view that joins the room, the rack and its player */
// Dev only: the server rack stood in the room, to judge it there (docs/render/rack.md). `?rack` in the page's address, or `__board.rack({...})`. The game does
// not build it. Its place (`RACK_SPOT`, under the desk's east end) has the drawer unit and the backpack now: this view cuts them out and stands two legs there.
import { Box3, BufferAttribute, Group, Vector3 } from 'three';
import type * as threeTypes from 'three';
import { SEG, post } from '@/core/render/three/geometry';
import { mat } from '@/core/render/three/materials';
import { isMesh } from '@/core/render/three/nodes';
import { POWER_VEIL } from '@/core/render/three/powerscale';
import { builtinTheme } from '@/core/render/theme';
import type { Snapshot } from '@/worker/protocol';
import { STEEL } from '@/features/room/render/three/palette';
import { DESK_D, DESK_TOP, FLOOR_Y, PED, RACK_SPOT, packWest } from '@/features/room/render/three/roomplan';
import { ArtSet } from '../artset3d';
import { RackGear } from '../rack/gear/gear';
import { FULL_PLAN, HALF_PLAN } from '../rack/gear/layout';
import type * as layoutTypes from '../rack/gear/layout';
import { AT_WORK } from '../rack/gear/plays';
import { Rack } from '../rack/rack';
import { RACKS, SERVERS_AT, mm } from '../rack/plan';
import { Player, isPlaying } from '../rack/player';
import { CARDS } from '../rack/plays';
import { shutPose } from '../rack/poses';
import type * as posesTypes from '../rack/poses';
import { ServerDies } from '../rack/serverdies';
import { runningState } from '../rack/state';
import type * as stateTypes from '../rack/state';
import { makeVeil } from '../air/ribbons';
import { cheap, uncheap } from './build';
import { RackPrograms } from './rackprograms';
import type { World } from './world';

export { sheet } from '../rack/sheet';

/** How the rack stands: which server is out, how far (0 to 1), its lid off; `at`: another place for its back's middle (world, on the floor) and its turn. */
export interface RackPose {
  /** The half rack of the start, or the full one. */
  rack?: keyof typeof RACKS;
  /** The parts of the server (`rack/poses.ts`), over `out` and `lid`. */
  pose?: Partial<posesTypes.ServerPose>;
  /** A movement to play over and over (`rack/plays.ts`), or `service`: the whole work on a processor. */
  play?: string;
  overlay?: stateTypes.ServerState['overlay'];
  /** How hard the servers work (0 to 1). */
  work?: number;
  /** A server's snapshot, asked for on each picture: the server's processors at work. */
  feed?: () => Snapshot | null;
  server?: number;
  out?: number;
  lid?: boolean;
  at?: { x: number; z: number; turn: number };
}

/** Its size, and the middle of its back on the floor (world). */
interface Standing {
  w: number;
  h: number;
  d: number;
  x: number;
  y: number;
  z: number;
}

interface Stood {
  rack: Rack;
  /** All in it that is not a server; it hangs on the rack's root. */
  gear: RackGear;
  /** The art of the dies in its servers: its own set, which goes with it. */
  art: ArtSet;
  /** The programs of what it builds later. */
  programs: RackPrograms;
  legs: Group;
  room: World['held']['room'];
  at: RackPose['at'];
  kind: keyof typeof RACKS;
  player: Player | null;
  veil: threeTypes.Mesh | null;
  live?: { dies: ServerDies; feed: () => Snapshot | null };
  last: number;
}

let stood: Stood | null = null;

/** The gear round the two servers of `Rack`: the full rack's own servers stand higher, so its foot changes. */
const GEAR: Readonly<Record<keyof typeof RACKS, layoutTypes.GearPlan>> = {
  half: HALF_PLAN,
  full: {
    ...FULL_PLAN,
    gear: [
      ...FULL_PLAN.gear.filter(({ kind, unit }) => kind !== 'server' && (kind !== 'blank' || unit < 4 || unit > 7)),
      ...SERVERS_AT.map((unit) => ({ unit, kind: 'server' as const })),
      ...[8, 9, 10].map((unit) => ({ unit, kind: 'blank' as const })),
    ],
  },
};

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
function tick(w: World, me: Stood): void {
  if (stood !== me) {
    return;
  }
  const { stage, held } = w,
    { rack, gear, legs } = me;
  if (held.room !== stood.room) {
    stood.room = held.room;
    legs.clear();
    if (!stood.at) {
      clearSpot(w, legs);
    }
    place(w, stood);
    stage.shadows.reset();
  }
  const now = performance.now() / 1000,
    dt = Math.min(0.1, now - stood.last);
  stood.last = now;
  if (stood.player) {
    stood.player.frame(dt);
  }
  rack.frame(dt);
  rack.see(stage.camera, stage.H);
  gear.pose({ servers: rack.servers.map((s) => s.out) }, dt);
  gear.run(now);
  gear.see(stage.camera, stage.H);
  me.art.frame(stage.camera, stage.H);
  me.programs.step();
  me.live?.dies.show(me.live.feed());
  me.live?.dies.frame({ cam: stage.camera, H: stage.H }, { dt, paused: false, dpr: devicePixelRatio });
  stage.demand.ask();
  requestAnimationFrame(() => {
    tick(w, me);
  });
}

/** The rack goes. */
function takeAway(w: World, s: Stood): void {
  uncheap(w, s.rack.root);
  s.rack.root.removeFromParent();
  s.legs.removeFromParent();
  s.veil?.removeFromParent();
  s.rack.dispose();
  s.gear.dispose();
  s.art.dispose();
  stood = null;
}

/** A new rack in the room, its servers with the cards that fit. */
function build(w: World, { rack: kind = 'half', at }: RackPose): Stood {
  const cards = CARDS[kind],
    art = new ArtSet(),
    near = { art, T: builtinTheme() },
    programs = new RackPrograms(w.stage, () => {
      if (stood) {
        cheap(w, stood.rack.root);
      }
    }),
    { prepare } = programs,
    rack = new Rack(RACKS[kind], [
      { cards, near, prepare },
      { cards, near, prepare },
    ]),
    gear = new RackGear(GEAR[kind]),
    legs = new Group(),
    now = performance.now() / 1000,
    s: Stood = { rack, gear, art, programs, legs, room: null, at, kind, player: null, veil: null, last: now };
  stood = s;
  gear.show(AT_WORK);
  rack.root.add(gear.root);
  w.stage.scene.add(rack.root, legs);
  tick(w, s);
  return s;
}

/** The servers run, and the one that is asked shows its overlay (the veil is the lens's, not the rack's). */
function showState(w: World, s: Stood, { server = 1, overlay = 'none', work }: RackPose): void {
  for (const k of s.rack.servers.keys()) {
    s.rack.show(k, { ...runningState(work), overlay: k === server ? overlay : 'none' });
  }
  s.veil?.removeFromParent();
  s.veil = overlay === 'none' ? null : makeVeil(overlay === 'power' ? POWER_VEIL : undefined);
  if (s.veil) {
    w.stage.scene.add(s.veil);
  }
}

/** Stands the rack in the room, or poses it again (`null`: it goes; the drawer unit comes back with the next room). Returns its size in the room, and where its back stands. */
export function standRack(w: World, pose: RackPose | null = {}): Standing | null {
  if (stood && (pose === null || pose.at !== stood.at || (pose.rack ?? 'half') !== stood.kind)) {
    takeAway(w, stood);
  }
  if (pose === null) {
    return null;
  }
  const s = stood ?? build(w, pose),
    { server = 1, out = 0, lid = false, play = '' } = pose;
  s.rack.pose(server, { ...shutPose(), slide: out, lid: Number(lid), ...pose.pose });
  s.player = isPlaying(play) ? new Player(s.rack, { name: play, k: server, chassis: RACKS[s.kind].chassis }) : null;
  showState(w, s, pose);
  const fed = s.rack.servers[server],
    { feed } = pose;
  if (fed && feed) {
    s.live = { dies: new ServerDies(fed), feed };
  }
  // (Low: the machine's own materials, so the rack brings no program of its own)
  cheap(w, s.rack.root);
  w.stage.shadows.reset();
  const size = new Box3().setFromObject(s.rack.root).getSize(new Vector3());
  const { x, y, z } = s.rack.root.position;
  return { w: size.x, h: size.y, d: mm(RACKS[s.kind].d), x, y, z };
}

/** The page's address asks for the rack (`?rack`): it stands once the room does. */
export function rackByAddress(w: World): void {
  const asked = new URLSearchParams(location.search);
  if (!asked.has('rack')) {
    return;
  }
  const wait = setInterval(() => {
    if (w.held.room && w.held.machine) {
      clearInterval(wait);
      standRack(w, { rack: asked.get('rack') === 'full' ? 'full' : 'half', play: asked.get('play') ?? '' });
    }
  }, 500);
}
