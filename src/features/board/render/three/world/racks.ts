/* oxlint-disable import/max-dependencies -- the racks in the room: the models, the room, the game's machines and the view */
// The server racks in the room (docs/render/rack.md): each at its place (`rackstand.ts`), from a plain list of its devices. Their models load when the game first
// has a rack (`rackmodels.ts` is a chunk of its own): a game without one pays nothing. `site.ts` calls `askRacks`.
import { Box3, Frustum, Matrix4 } from 'three';
import type * as threeTypes from 'three';
import { machinesView } from '@/app/machinesView';
import { NO_RACKS } from '@/features/room/render/three/backwall/backwall';
import type * as backwallTypes from '@/features/room/render/three/backwall/backwall';
import { rackBlocks } from '@/features/room/render/three/backwall/blocks';
import { FRONT_Z, eyeBlocks } from '@/features/room/render/three/roomplan';
import type { FrameStep } from '../chips3d';
import type { LitRack } from '../rack/lens/overlays';
import type { Rack } from '../rack/rack';
import type { ServerFit } from '../rack/serverfit';
import type { Held } from './held';
import { listen } from './rackears';
import { nameRack } from './rackids';
import { leadsOut, unplug } from './rackleads';
import type * as racklifeTypes from './racklife';
import type * as rackmodelsTypes from './rackmodels';
import { rollPlace, rollStep } from './rackroll';
import type * as rackhandsTypes from './rackhands';
import { seenIn } from './rackseen';
import { fullsOf, newStanding, placeIn, standsOf } from './rackstand';
import type * as rackstandTypes from './rackstand';
import { lensMode, showWork } from './rackwork';
import { handsStep } from './serverhands';
import type { OrbitView } from './types';
import type { Core, World } from './world';

type RackId = rackstandTypes.RackId;

/** What stands in the room: the racks with their devices, and whether the air conditioner hangs on the back wall. */
export interface RackLists {
  racks: readonly rackstandTypes.RackRow[];
  cooler?: boolean;
  /** The dev views: the cards of a new rack's servers, and the server whose processors are at work, in place of the game's one in view. */
  cards?: (kind: rackstandTypes.RackRow['kind']) => ServerFit['cards'];
  live?: () => racklifeTypes.Seen | null;
}
type RackModels = typeof rackmodelsTypes;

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
  stands: Map<RackId, rackstandTypes.Standing>;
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
  /** The models' chunk, once a rack asked for it. */
  models: RackModels | null;
  /** What lives in their servers, while a rack stands. */
  life: racklifeTypes.RackLife | null;
  /** The hands on them. */
  hands: rackhandsTypes.RackHands | null;
  /** What each server did when it last showed it (`showWork`), and when the racks last moved (s). */
  nowKeys: Map<string, string>;
  last: number;
}
export const newRacks = (): Racks => ({
  lists: { racks: [] },
  stands: new Map(),
  room: null,
  beat: -1,
  behind: false,
  stop: null,
  round: null,
  siteKey: '',
  seen: undefined,
  models: null,
  life: null,
  hands: null,
  nowKeys: new Map(),
  last: 0,
});

/** How often the lights of a rack in sight ask for a frame (seconds): their own beat (`server.ts`). */
const BEAT = 0.13;
const SIGHT = new Frustum(),
  INTO = new Matrix4(),
  BOX = new Box3();

/** What the room shows for these racks. */
const shownOf = (racks: Racks): backwallTypes.RacksShown => ({
  racks: standsOf(racks).map(({ place, kind }) => ({ place, kind })),
  behind: racks.behind,
});

/** What the eye keeps out of in this room: its furniture, and what stands at its walls. */
export const blocksOf = ({ racks }: Held, room: NonNullable<Held['room']>): Held['blocks'] => [
  ...eyeBlocks(room.geo),
  ...rackBlocks(shownOf(racks)),
];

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
  for (const s of standsOf(racks)) {
    placeIn(room, s);
  }
  rollPlace({ held, stage });
  held.blocks = blocksOf(held, room);
  reshaped({ held, stage }, room);
}

function drop({ held: { racks } }: Core, s: rackstandTypes.Standing): void {
  unplug(s);
  s.rack.root.removeFromParent();
  s.rack.dispose();
  racks.stands.delete(s.id);
}

/** A rack that stands takes its new list, and its new place: there it is not rolled out. */
function follow(s: rackstandTypes.Standing, row: rackstandTypes.RackRow): void {
  if (s.place !== row.place) {
    unplug(s);
    s.roll = { u: 0, to: 0, rear: false };
  }
  Object.assign(s, row);
  s.rack.set(row.gear);
}

/** One more rack, of these models. */
function stand(c: Core, row: rackstandTypes.RackRow, models: RackModels): void {
  const { racks } = c.held;
  racks.life ??= new models.RackLife(c.stage);
  racks.hands ??= new models.RackHands();
  const rack = models.makeRack(row.kind, row.gear, { ...racks.life.fit, cards: racks.lists.cards?.(row.kind) ?? [] });
  racks.stands.set(row.id, newStanding(row, rack));
  c.stage.scene.add(rack.root);
}

/** The racks of `lists` stand in the room. The first one waits for its models to load. */
export async function askRacks(c: Core, lists: RackLists): Promise<void> {
  const { racks } = c.held;
  racks.lists = lists;
  const models = lists.racks.length > 0 ? await import('./rackmodels') : null;
  if (racks.lists !== lists) {
    return; // (asked again meanwhile)
  }
  racks.models ??= models;
  for (const s of standsOf(racks)) {
    // (another game may have a rack of the other kind under this id)
    if (!lists.racks.some(({ id, kind }) => id === s.id && kind === s.kind)) {
      drop(c, s);
    }
  }
  for (const row of lists.racks) {
    const s = racks.stands.get(row.id);
    if (s) {
      follow(s, row);
    } else if (models) {
      stand(c, row, models);
    }
  }
  for (const s of standsOf(racks)) {
    nameRack(s);
  }
  if (racks.stands.size === 0) {
    racks.life?.dispose();
    racks.life = null;
    racks.hands = null;
  }
  racks.nowKeys.clear();
  setRoom(c);
}

/** Does the camera see this rack? */
function inSight(rack: Rack, cam: threeTypes.PerspectiveCamera): boolean {
  SIGHT.setFromProjectionMatrix(INTO.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
  return SIGHT.intersectsBox(rack.bounds(BOX));
}

/** The processors in view at work, and the overlay that is on, for the racks in the picture. */
function lifeStep(
  w: World,
  life: racklifeTypes.RackLife,
  { step, shown }: { step: FrameStep; shown: LitRack[] },
): void {
  const { stage, held, live, cam } = w,
    view = { cam: stage.camera, H: stage.H },
    seen = seenIn(held.racks);
  if (shown.length > 0) {
    life.frame(view, seen, { ...step, level: live.chips.live });
  }
  life.overlays.frame(view, {
    // (the menu's machine is no part of the game)
    mode: cam.menu ? null : lensMode(),
    racks: shown,
    mine: seen?.server ?? null,
    dt: step.dt,
    dom: stage.canvas,
  });
}

/** `dt` seconds of the player's own moves on the racks, which go on while the game is paused: the hands on a server, and the half racks' ways. */
export function rackMoves(w: World, dt: number): void {
  handsStep(w, dt, ({ rack }) => inSight(rack, w.stage.camera));
  rollStep(w, dt);
}

/** The room follows: a new one takes the racks, and what hangs on the back wall makes way for an eye behind it. */
function roomStep(w: World): void {
  const { held, stage } = w,
    { racks } = held;
  if (held.room !== racks.room) {
    if (racks.stands.size > 0) {
      setRoom(w);
    } else {
      racks.room = held.room;
      held.room?.setRacks(NO_RACKS);
    }
  }
  const behind = fullsOf(racks).length > 0 && stage.camera.position.z > FRONT_Z;
  if (behind !== racks.behind) {
    racks.behind = behind;
    held.room?.setRacks(shownOf(racks));
  }
}

/** A frame of the racks at the background's clock `t` (seconds): their places in a new room, their lights and fans, their detail by the zoom, and the processors in view at the game's pace (`step`). */
export function rackStep(w: World, t: number, step: FrameStep): void {
  const { held, stage } = w,
    { racks } = held;
  roomStep(w);
  leadsOut(w);
  const beat = Math.floor(t / BEAT),
    dt = Math.min(0.1, Math.max(0, t - racks.last));
  racks.last = t;
  const shown = standsOf(racks).filter(({ rack }) => inSight(rack, stage.camera));
  if (beat !== racks.beat) {
    showWork(racks, shown, machinesView.peek().machines);
    listen(stage.camera.position, racks);
    if (shown.length > 0) {
      stage.demand.ask();
    }
  }
  for (const { rack } of shown) {
    rack.frame(dt);
    rack.see(stage.camera, stage.H);
  }
  racks.beat = beat;
  if (racks.life) {
    lifeStep(w, racks.life, { step, shown });
  }
}
