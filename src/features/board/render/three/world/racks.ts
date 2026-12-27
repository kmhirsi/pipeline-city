/* oxlint-disable import/max-dependencies -- the racks in the room: the models, the room, the game's machines and the view */
// The server racks in the room (docs/render/rack.md): the half rack under the desk and the full rack at the back wall, each from a plain list of its devices.
// Their models load when the game first has a rack (`rackmodels.ts` is a chunk of its own): a game without one pays nothing. `site.rack` calls `askRacks`.
import { Box3, Frustum, Matrix4, Vector3 } from 'three';
import type * as threeTypes from 'three';
import { machinesView } from '@/app/machinesView';
import { NO_RACKS } from '@/features/room/render/three/backwall/backwall';
import type * as backwallTypes from '@/features/room/render/three/backwall/backwall';
import { RACK_PLACE, rackBlocks } from '@/features/room/render/three/backwall/plan';
import { FLOOR_Y, FRONT_Z, RACK_SPOT, eyeBlocks } from '@/features/room/render/three/roomplan';
import type { Gear } from '../rack/gearlist';
import type { roomWays } from '../rack/gear/roomways';
import type { Rack } from '../rack/rack';
import type { MachineSummary } from '@/worker/protocol';
import type { Held } from './held';
import { nameRack } from './rackids';
import { leadsOut } from './rackleads';
import type { OrbitView } from './types';
import type { Core, World } from './world';

/** What stands in the room: each rack's devices (null: no such rack), and whether the air conditioner hangs on the back wall. */
export interface RackLists {
  half: readonly Gear[] | null;
  full: readonly Gear[] | null;
  cooler?: boolean;
}
export type RackId = 'half' | 'full';
export const RACK_IDS: readonly RackId[] = ['half', 'full'];

/** A walk round the rack that runs: from and to, how far along it is (0 to 1), and the goal it set last (another one: the player took the view). */
export interface Round {
  from: OrbitView;
  to: OrbitView;
  t: number;
  goal: OrbitView;
}

/** The racks as they stand (`Held.racks`). `room`: the room they were last set in: a new one (another case) puts them in their places again. */
export interface Racks {
  lists: RackLists;
  half: Rack | null;
  full: Rack | null;
  room: Held['room'];
  /** The beat of their lights that was last drawn. */
  beat: number;
  /** The eye is behind the back wall: what hangs there does not show. */
  behind: boolean;
  /** The rack's key (`rackview.ts`): the stop it last flew to and the view there; its walk round the full rack. */
  stop: { k: number; goal: OrbitView } | null;
  round: Round | null;
  /** The game's racks as they were last asked for (`site.ts`), and the server that was in view on the last frame (`followServer`; undefined: none yet). */
  siteKey: string;
  seen: number | null | undefined;
  /** The half rack's plug in the router's jack, and what it was made for (`rackleads.ts`). */
  plug: threeTypes.Object3D | null;
  leadKey: string;
  waysOf: typeof roomWays | null;
  /** What the servers did when the gear last showed it. */
  nowKey: string;
}
export const newRacks = (): Racks => ({
  lists: { half: null, full: null },
  half: null,
  full: null,
  room: null,
  beat: -1,
  behind: false,
  stop: null,
  round: null,
  siteKey: '',
  seen: undefined,
  plug: null,
  leadKey: '',
  waysOf: null,
  nowKey: '',
});

/** How often the lights of a rack in sight ask for a frame (seconds): their own beat (`server.ts`). */
const BEAT = 0.13;
const SIGHT = new Frustum(),
  INTO = new Matrix4(),
  BOX = new Box3();

/** A rack's place: the middle of its back on the floor, and its turn. */
function place(room: NonNullable<Held['room']>, id: RackId): { at: Vector3; turn: number } {
  if (id === 'full') {
    return { at: new Vector3(RACK_PLACE.x, -FLOOR_Y, RACK_PLACE.z), turn: RACK_PLACE.turn };
  }
  const { x1 } = room.geo.desk;
  return { at: new Vector3(x1 - RACK_SPOT.in + RACK_SPOT.w / 2, -FLOOR_Y, RACK_SPOT.z0), turn: 0 };
}

/** What the eye keeps out of in this room: its furniture, and what stands at the back wall. */
export const blocksOf = ({ racks }: Held, room: NonNullable<Held['room']>): Held['blocks'] => [
  ...eyeBlocks(room.geo),
  ...rackBlocks(racks.full !== null),
];

/** What the room shows for these racks. */
const shownOf = ({ half, full, lists, behind }: Racks): backwallTypes.RacksShown => ({
  half: half !== null,
  full: full !== null,
  cooler: lists.cooler === true,
  behind,
});

/** The room shows what goes with the racks that stand, and the eye keeps out of them. */
function setRoom({ held, stage }: Core): void {
  const { racks, room } = held;
  racks.room = room;
  if (!room) {
    return;
  }
  room.setRacks(shownOf(racks));
  for (const id of RACK_IDS) {
    const { at, turn } = place(room, id),
      root = racks[id]?.root;
    root?.position.copy(at);
    root?.rotation.set(0, turn, 0);
    root?.updateMatrixWorld(true);
  }
  leadsOut({ held, stage });
  held.blocks = blocksOf(held, room);
  stage.shadows.reset();
  for (const l of room.casters) {
    l.shadow.needsUpdate = true;
  }
  // (the room's light has a new shape in it, and the new parts link their programs before they draw)
  held.bounces = Math.max(held.bounces, 1);
  held.warmed = false;
  stage.demand.ask();
}

function drop(c: Core, id: RackId): void {
  const rack = c.held.racks[id];
  if (rack) {
    rack.root.removeFromParent();
    rack.dispose();
    c.held.racks[id] = null;
  }
}

/** The racks of `lists` stand in the room. The first one waits for its models to load. */
export async function askRacks(c: Core, lists: RackLists): Promise<void> {
  const { racks } = c.held;
  racks.lists = lists;
  const need = lists.half !== null || lists.full !== null,
    models = need ? await import('./rackmodels') : null;
  if (racks.lists !== lists) {
    return; // (asked again meanwhile)
  }
  racks.waysOf ??= models?.roomWays ?? null;
  for (const id of RACK_IDS) {
    const gear = lists[id],
      stands = racks[id];
    if (gear === null) {
      drop(c, id);
    } else if (stands) {
      stands.set(gear);
    } else if (models) {
      const rack = models.makeRack(id, gear);
      racks[id] = rack;
      c.stage.scene.add(rack.root);
    }
  }
  for (const id of RACK_IDS) {
    nameRack(id, racks[id]);
  }
  racks.nowKey = '';
  setRoom(c);
}

/** The gear shows what the game's servers do; the dev views' servers are all at work. */
function showWork(racks: Racks, machines: readonly MachineSummary[]): void {
  const now = RACK_IDS.map((id) =>
      (racks.lists[id] ?? [])
        .filter((g) => g.kind === 'server')
        .toSorted((a, b) => a.unit - b.unit)
        .map(({ machine }) => {
          const m = machines.find((x) => x.id === machine);
          return m
            ? { on: m.powered, load: Math.round(m.load * 10) / 10, watts: Math.round(m.wallW) }
            : { on: machine === undefined, load: 0.6, watts: 350 };
        }),
    ),
    key = JSON.stringify(now);
  if (key !== racks.nowKey) {
    racks.nowKey = key;
    for (const [i, id] of RACK_IDS.entries()) {
      racks[id]?.show(now[i] ?? []);
    }
  }
}

/** Does the camera see this rack? */
function inSight(rack: Rack, cam: threeTypes.PerspectiveCamera): boolean {
  SIGHT.setFromProjectionMatrix(INTO.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
  return SIGHT.intersectsBox(rack.bounds(BOX));
}

/** A frame of the racks at the background's clock `t` (seconds): their places in a new room, their lights and fans, their detail by the zoom. */
export function rackStep(w: World, t: number): void {
  const { held, stage } = w,
    { racks } = held;
  if (held.room !== racks.room) {
    const any = racks.half !== null || racks.full !== null || racks.lists.cooler === true;
    if (any) {
      setRoom(w);
    } else {
      racks.room = held.room;
      held.room?.setRacks(NO_RACKS);
    }
  }
  const behind = racks.full !== null && stage.camera.position.z > FRONT_Z;
  if (behind !== racks.behind) {
    racks.behind = behind;
    held.room?.setRacks(shownOf(racks));
  }
  leadsOut(w);
  const beat = Math.floor(t / BEAT),
    { machines } = machinesView.peek(),
    on = new Set(machines.flatMap((m) => (m.powered ? m.id : [])));
  if (beat !== racks.beat) {
    showWork(racks, machines);
  }
  for (const id of RACK_IDS) {
    const rack = racks[id];
    if (rack && inSight(rack, stage.camera)) {
      // (a server of the dev views is no machine of the game: it runs)
      rack.run(t, ({ machine }) => machine === undefined || on.has(machine));
      rack.see(stage.camera, stage.H);
      if (beat !== racks.beat) {
        stage.demand.ask();
      }
    }
  }
  racks.beat = beat;
}
