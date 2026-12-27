// Dev only: the rack's gear in the preview (docs/render/rack.md "The gear in the dev views"): `?preview=gear` (the half rack), `fullgear`, `switch`, `battery`, `strip`,
// with `&play=` a movement or a state of `plays.ts`; `&u=` (0 to 1) holds it there. The preview draws on demand: while the gear is on the screen this asks for frames.
import { BufferAttribute, BufferGeometry, Group, Mesh, MeshBasicMaterial, PerspectiveCamera } from 'three';
import type * as threeTypes from 'three';
import { sceneChanged } from '@/core/render/three/ondemand';
import { rackFrame } from '../frame';
import { Server } from '../server';
import { RackGear } from './gear';
import { FULL_PLAN, HALF_PLAN, chassisOf, seatOf, serversOf } from './layout';
import type * as layoutTypes from './layout';
import { looks, mm, settled } from './parts';
import { AT_WORK, PLAYS } from './plays';
import type * as playTypes from './plays';

/** How long the player goes on after the last frame that drew the gear, and how long it rests at each end (ms). */
const GONE = 3000,
  REST = 900;

const ask = (key: string): string | null => new URLSearchParams(location.search).get(key);

/** The share of a movement at the time `ms`: there, a rest, back, a rest. */
export function shareAt(ms: number, sec: number): number {
  const way = sec * 1000,
    t = ms % (2 * (way + REST));
  if (t < way) {
    return t / way;
  }
  return t < way + REST ? 1 : Math.max(0, 1 - (t - way - REST) / way);
}

interface Shown {
  gear: RackGear;
  servers: readonly { slide: (rail: number, out: number) => void; run: (t: number, on: boolean) => void }[];
  play: playTypes.GearPlay;
}
/** Sets the gear at the time `ms`. */
function draw({ gear, servers, play }: Shown, ms: number, dt: number): void {
  const held = ask('u'),
    u = held === null ? shareAt(ms, play.sec) : Number(held),
    pose = play.pose?.(u) ?? {};
  gear.show({ ...AT_WORK, ...play.state?.(u) });
  gear.pose(pose, held === null ? dt : 0);
  gear.run(ms / 1000);
  for (const [j, s] of servers.entries()) {
    s.slide(gear.plan.rack.rail, pose.servers?.[j] ?? 0);
    s.run(ms / 1000, true);
  }
}

/** A mesh of no size, which knows each frame's camera. */
function eyeMesh(): Mesh {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(9), 3));
  const m = new Mesh(g, new MeshBasicMaterial());
  m.frustumCulled = false;
  return m;
}
/** Plays while the preview draws it. */
function player(root: Group, show: Shown): void {
  const eye = eyeMesh();
  let seen = performance.now(),
    last = seen;
  eye.onBeforeRender = (renderer, _, cam) => {
    seen = performance.now();
    if (cam instanceof PerspectiveCamera) {
      show.gear.see(cam, renderer.domElement.height);
    }
  };
  root.add(eye);
  show.gear.overlay(show.play.overlay ?? null);
  const step = (now: number): void => {
    if (now - seen < GONE) {
      draw(show, now, Math.min(0.1, (now - last) / 1000));
      last = now;
      sceneChanged();
      requestAnimationFrame(step);
    }
  };
  draw(show, 0, 0);
  requestAnimationFrame(step);
}

/** The gear of `plan`, playing; `rack`: in its frame, with its servers. */
function shown(plan: layoutTypes.GearPlan, rack: boolean): Group {
  const root = new Group(),
    gear = new RackGear(plan, { arms: rack }),
    L = looks(),
    servers = rack
      ? serversOf(plan).map((g) => {
          const s = new Server(L, chassisOf(plan, g));
          s.root.position.y = mm(seatOf(g));
          root.add(s.root);
          return s;
        })
      : [];
  root.add(gear.root);
  if (rack) {
    root.add(settled(rackFrame(plan.rack, L)));
  }
  player(root, { gear, servers, play: PLAYS[ask('play') ?? ''] ?? { sec: 1 } });
  return root;
}
const alone = (kind: layoutTypes.GearKind): Group => shown({ ...HALF_PLAN, gear: [{ unit: 1, kind }] }, false);

export const GEAR_VIEWS: Partial<Record<string, () => threeTypes.Object3D>> = {
  gear: () => shown(HALF_PLAN, true),
  fullgear: () => shown(FULL_PLAN, true),
  switch: () => alone('switch'),
  battery: () => alone('battery'),
  strip: () => {
    const g = alone('strip');
    g.rotation.y = Math.PI;
    return g;
  },
};
