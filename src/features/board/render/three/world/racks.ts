/* oxlint-disable import/max-dependencies -- the racks in the room: the models, the room, the game's machines and the view */
// The server racks in the room (docs/render/rack.md): the half rack under the desk and the full rack at the back wall, each from a plain list of its devices.
// Their models load when the game first has a rack (`rackmodels.ts` is a chunk of its own): a game without one pays nothing. `site.rack` calls `askRacks`.
import { Box3, Frustum, Matrix4, Vector3 } from 'three';
import type * as threeTypes from 'three';
import { machinesView } from '@/app/machinesView';
import { snapshot } from '@/app/store';
import { NO_RACKS } from '@/features/room/render/three/backwall/backwall';
import type * as backwallTypes from '@/features/room/render/three/backwall/backwall';
import { RACK_PLACE, rackBlocks } from '@/features/room/render/three/backwall/plan';
import { FLOOR_Y, FRONT_Z, RACK_SPOT, eyeBlocks } from '@/features/room/render/three/roomplan';
import type { FrameStep } from '../chips3d';
import type { Gear } from '../rack/gearlist';
import type { GearPlan } from '../rack/gear/layout';
import type { Rack } from '../rack/rack';
import type { ServerFit } from '../rack/server';
import type { MachineSummary } from '@/worker/protocol';
import type { Held } from './held';
import { listen } from './rackears';
import { nameRack } from './rackids';
import { leadsOut } from './rackleads';
import type * as racklifeTypes from './racklife';
import type * as rackmodelsTypes from './rackmodels';
import { powerOf, stateOf } from './rackpower';
import { rollPlace } from './rackroll';
import type * as rackrollTypes from './rackroll';
import { serverInView } from './serverview';
import type { OrbitView } from './types';
import type { Core, World } from './world';

/** What stands in the room: each rack's devices (null: no such rack), and whether the air conditioner hangs on the back wall. */
export interface RackLists {
  half: readonly Gear[] | null;
  full: readonly Gear[] | null;
  cooler?: boolean;
  /** The dev views: the cards of a new rack's servers, and the server whose processors are at work, in place of the game's one in view. */
  cards?: (id: RackId) => ServerFit['cards'];
  live?: () => racklifeTypes.Seen | null;
}
export type RackId = 'half' | 'full';
type RackModels = typeof rackmodelsTypes;
export const RACK_IDS: readonly RackId[] = ['half', 'full'];

/** A walk round a rack that runs: from and to, how far along it is (0 to 1), and the goal it set last (another one: the player took the view). */
export interface Round {
  from: OrbitView;
  to: OrbitView;
  t: number;
  goal: OrbitView;
  /** How much steeper it looks down half-way (rad). */
  over: number;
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
  /** The ways of its leads from its place under the desk, and how far it was out when they were last laid. */
  ways: GearPlan['ways'] | null;
  rolled: number;
  /** The models' chunk, once a rack asked for it. */
  models: RackModels | null;
  /** What lives in their servers, while a rack stands. */
  life: racklifeTypes.RackLife | null;
  /** What each server did when it last showed it (`showWork`), and when the racks last moved (s). */
  nowKeys: Map<string, string>;
  last: number;
  /** The half rack's way out from under the desk. */
  roll: rackrollTypes.Roll;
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
  ways: null,
  rolled: 0,
  models: null,
  life: null,
  nowKeys: new Map(),
  last: 0,
  roll: { u: 0, to: 0 },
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

/** What the room shows for these racks (the plain air conditioner of the light bake never shows: `aircon.ts` hangs the real one in its place). */
const shownOf = ({ half, full, behind }: Racks): backwallTypes.RacksShown => ({
  half: half !== null,
  full: full !== null,
  cooler: false,
  behind,
});

/** Something came to the room or went: the shadows and the room's own light are drawn again, and new parts link their programs before they draw. */
export function reshaped({ held, stage }: Pick<Core, 'held' | 'stage'>, room: NonNullable<Held['room']>): void {
  stage.shadows.reset();
  for (const l of room.casters) {
    l.shadow.needsUpdate = true;
  }
  held.bounces = Math.max(held.bounces, 1);
  held.warmed = false;
  stage.demand.ask();
}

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
  rollPlace({ held, stage });
  held.blocks = blocksOf(held, room);
  reshaped({ held, stage }, room);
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
  racks.models ??= models;
  for (const id of RACK_IDS) {
    const gear = lists[id],
      stands = racks[id];
    if (gear === null) {
      drop(c, id);
      racks.roll = id === 'half' ? { u: 0, to: 0 } : racks.roll;
    } else if (stands) {
      stands.set(gear);
    } else if (models) {
      racks.life ??= new models.RackLife(c.stage);
      const rack = models.makeRack(id, gear, { ...racks.life.fit, cards: lists.cards?.(id) ?? [] });
      racks[id] = rack;
      c.stage.scene.add(rack.root);
    }
  }
  for (const id of RACK_IDS) {
    nameRack(id, racks[id]);
  }
  if (!racks.half && !racks.full) {
    racks.life?.dispose();
    racks.life = null;
  }
  racks.nowKeys.clear();
  setRoom(c);
}

/** The servers of a rack's list, from the foot up. */
const serversOf = ({ lists }: Racks, id: RackId): Gear[] =>
  (lists[id] ?? []).filter((g) => g.kind === 'server').toSorted((a, b) => a.unit - b.unit);

/** The server in view and its snapshot; null: a PC is in view, or its rack does not stand yet. */
function seenIn(racks: Racks): racklifeTypes.Seen | null {
  if (racks.lists.live) {
    return racks.lists.live();
  }
  const m = serverInView();
  if (!m?.rack) {
    return null;
  }
  const { id } = m.rack,
    server = racks[id]?.servers[serversOf(racks, id).findIndex((g) => g.machine === m.id)];
  return server ? { server, s: snapshot.peek() } : null;
}

/** The servers and the gear show what the game's machines do. */
function showWork(racks: Racks, machines: readonly MachineSummary[]): void {
  const { models } = racks;
  for (const id of RACK_IDS) {
    const power = powerOf(id),
      dead = JSON.stringify([power.strips?.a.tripped, power.strips?.b.tripped]);
    racks[id]?.feed(power);
    for (const [k, { machine }] of models ? serversOf(racks, id).entries() : []) {
      const m = machines.find((x) => x.id === machine),
        key = `${id} ${k}`,
        now = m
          ? `${m.id} ${m.powered} ${Math.round(m.load * 10)} ${Math.round(m.wallW / 5)} ${dead}`
          : `${machine ?? 'dev'}`;
      if (models && racks.nowKeys.get(key) !== now) {
        racks.nowKeys.set(key, now);
        racks[id]?.show(k, machine === undefined || m ? stateOf(m, power, models) : models.offState());
      }
    }
  }
}

/** Does the camera see this rack? */
function inSight(rack: Rack, cam: threeTypes.PerspectiveCamera): boolean {
  SIGHT.setFromProjectionMatrix(INTO.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
  return SIGHT.intersectsBox(rack.bounds(BOX));
}

/** A frame of the racks at the background's clock `t` (seconds): their places in a new room, their lights and fans, their detail by the zoom, and the processors in view at the game's pace (`step`). */
export function rackStep(w: World, t: number, step: FrameStep): void {
  const { held, stage } = w,
    { racks } = held;
  if (held.room !== racks.room) {
    if (racks.half !== null || racks.full !== null) {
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
    dt = Math.min(0.1, Math.max(0, t - racks.last));
  racks.last = t;
  if (beat !== racks.beat) {
    showWork(racks, machinesView.peek().machines);
    listen(stage.camera.position, racks);
  }
  let inPicture = false;
  for (const id of RACK_IDS) {
    const rack = racks[id];
    if (rack && inSight(rack, stage.camera)) {
      inPicture = true;
      rack.frame(dt);
      rack.see(stage.camera, stage.H);
      if (beat !== racks.beat) {
        stage.demand.ask();
      }
    }
  }
  racks.beat = beat;
  if (inPicture) {
    racks.life?.frame({ cam: stage.camera, H: stage.H }, seenIn(racks), { ...step, level: w.live.chips.live });
  }
}
