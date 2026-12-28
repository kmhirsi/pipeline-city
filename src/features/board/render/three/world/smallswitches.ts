/* oxlint-disable import/max-dependencies -- the switches join their model, the room, the game's network and the view */
// The small switches on the shelves (docs/ROOM_PLACES.md "The network"): each hangs on the inside of its shelf's post beside the PCs' ports, with a lead in each port
// that has a cable, and its lights as the game has them (`Snapshot.rackNet`). The model is a chunk of its own: a game without one pays nothing.
import { Box3, Frustum, Matrix4, Vector3 } from 'three';
import { snapshot, starting } from '@/app/store';
import { screenPx } from '@/core/render/three/artlod';
import { tag } from '@/core/render/three/pick';
import { outOf } from '@/core/render/three/stand';
import type { SnapSwitch } from '@/features/network/sim/rackNetTypes';
import type * as snapTypes from '@/worker/protocol';
import type { RoomEnv } from '@/features/room/render/three/roomenv';
import { BAYS, SHELF } from '@/features/room/render/three/spots';
import type * as spotTypes from '@/features/room/render/three/spots';
import type * as modelTypes from '../rack/gear/smallswitch';
import type * as heldTypes from './held';
import { reshaped } from './roomset';
import type * as worldTypes from './world';

type BayId = spotTypes.BayId;
/** A switch of the snapshot that hangs on a shelf. */
export type OnShelf = SnapSwitch & { shelf: BayId };

/** One as it hangs: its model, what that was made for, all of it (world), and the links that its lights last showed. */
interface Hung {
  model: modelTypes.SmallSwitch;
  key: string;
  box: Box3;
  up: string;
}
/**
 * All of them (`Held.small`): the room they hang in, the snapshot that they were last checked with and its switches, the models' chunk once one asked for it, and the
 * beat that their lights were last drawn at.
 */
export interface SmallPlaces {
  hung: Map<BayId, Hung>;
  room: heldTypes.Held['room'];
  told: snapTypes.Snapshot | null;
  list: OnShelf[];
  models: typeof modelTypes | null;
  asked: boolean;
  beat: number;
}
export const newSmallPlaces = (): SmallPlaces => ({
  hung: new Map(),
  room: null,
  told: null,
  list: [],
  models: null,
  asked: false,
  beat: -1,
});

/** The inner face of the shelf's post, and the switch's middle over the floor: between two boards, at every shelf. */
const POST_X = -SHELF.w / 2 + SHELF.post,
  MIDDLE_Y = 23_280;
/** How often its lights ask for a frame (seconds), as a rack's; and the size of a plug (units) with the least that it is drawn at (px). */
const BEAT = 0.13,
  PLUG = 280,
  LEAST_PX = 5;
const SIGHT = new Frustum(),
  INTO = new Matrix4(),
  MIDDLE = new Vector3();

export const onShelves = (s: Pick<snapTypes.Snapshot, 'rackNet'> | null): OnShelf[] =>
  (s?.rackNet?.switches ?? []).flatMap((sw) => (sw.shelf === null ? [] : [{ ...sw, shelf: sw.shelf }]));

/** The cables in its ports: its own uplink, and the PCs and the switches that hang on it. */
const cablesIn = ({ links, ports }: OnShelf) =>
  ports.flatMap((p, port) =>
    (port === 0 && links > 0) || p.machine !== undefined || p.switch !== undefined
      ? [{ port, link: p.machine === undefined }]
      : [],
  );

/** Its front looks out of the shelf, its foot is on the post. */
function hang({ SmallSwitch }: typeof modelTypes, sw: OnShelf, room: NonNullable<heldTypes.Held['room']>): Hung {
  const cables = cablesIn(sw),
    model = new SmallSwitch(cables),
    { root } = model,
    { at } = BAYS[sw.shelf];
  root.position.set(...outOf(at, [POST_X, MIDDLE_Y, SHELF.z1]));
  root.rotation.set(0, at.turn, -Math.PI / 2, 'YXZ');
  tag(root, `switch.${sw.shelf}`);
  room.root.add(root);
  root.updateMatrixWorld(true);
  (room.envs as RoomEnv | undefined)?.adopt(root);
  return { model, key: JSON.stringify(cables), box: new Box3().setFromObject(root), up: '' };
}

/** The ones of the list hang, each with its cables. */
function follow(c: worldTypes.Core, list: readonly OnShelf[], models: typeof modelTypes): void {
  const { small, room } = c.held,
    keys = new Map(list.map((sw) => [sw.shelf, JSON.stringify(cablesIn(sw))]));
  let changed = false;
  for (const [shelf, { model, key }] of small.hung) {
    if (small.room !== room || keys.get(shelf) !== key) {
      model.dispose();
      small.hung.delete(shelf);
      changed = true;
    }
  }
  small.room = room;
  if (!room) {
    return;
  }
  for (const sw of list) {
    if (!small.hung.has(sw.shelf)) {
      small.hung.set(sw.shelf, hang(models, sw, room));
      changed = true;
    }
  }
  if (changed) {
    reshaped(c, room);
  }
}

/** The lights of all that are in the picture. Returns whether the next beat may change them. */
function light({ stage: { camera, H }, held: { small } }: worldTypes.Core, t: number): boolean {
  let moves = false;
  SIGHT.setFromProjectionMatrix(INTO.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  for (const sw of small.list) {
    const h = small.hung.get(sw.shelf);
    if (h && SIGHT.intersectsBox(h.box)) {
      const up = `${sw.on} ${sw.ports.map((p) => Number(p.up)).join('')}`;
      moves ||= up !== h.up || sw.ports.some((p) => p.busy > 0);
      h.up = up;
      h.model.see(screenPx(h.box.getCenter(MIDDLE).distanceTo(camera.position), camera.fov, H) * PLUG > LEAST_PX);
      h.model.run(t, sw);
    }
  }
  return moves;
}

/** The models' chunk comes once, with the first switch. */
async function load({ stage, held: { small } }: worldTypes.Core): Promise<void> {
  small.asked = true;
  small.models = await import('../rack/gear/smallswitch');
  stage.demand.ask();
}

/** A frame of them at the background's clock `t` (seconds). */
export function smallStep(c: worldTypes.Core, t: number): void {
  const s = snapshot.peek(),
    { stage, held } = c,
    { small } = held;
  if (!s && starting.peek()) {
    return; // (a game is on its way: the room stands as it is until then)
  }
  const isNew = small.told !== s || small.room !== held.room;
  if (isNew) {
    small.list = onShelves(s);
  }
  if (small.list.length > 0 && !small.asked) {
    void load(c);
  }
  if (!small.models) {
    return;
  }
  if (isNew) {
    small.told = s;
    follow(c, small.list, small.models);
  }
  const beat = Math.floor(t / BEAT);
  if (beat !== small.beat) {
    small.beat = beat;
    if (light(c, t)) {
      stage.demand.ask();
    }
  }
}
