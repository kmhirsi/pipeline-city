/* oxlint-disable import/max-dependencies -- where the still PCs, their far models and the frame meet */
// The far PCs in the room (docs/render/farpc.md): a PC that stands still, seen from far enough, draws as its far model (`far/`) in place of its machine. The change
// fades over a quarter of a second, below the size where it shows; nearer, and for the PC in focus, the full machine draws as ever.
import { Box3 } from 'three';
import type * as threeTypes from 'three';
import { machinesView } from '@/app/machinesView';
import { screenPx } from '@/core/render/three/artlod';
import { boxOut } from '@/core/render/three/standview';
import { restWorld } from '@/core/render/three/stillworld';
import { farKey } from '../far/key';
import { madeSteps } from '../far/made';
import { newRow } from '../far/model';
import type * as modelTypes from '../far/model';
import { readRow } from '../far/row';
import { FarStore } from '../far/store';
import { freeTaking, takeFrom } from '../far/take';
import { isHusk } from '../far/husk';
import type * as huskTypes from '../far/husk';
import { cheap, uncheap } from './build';
import type { Held } from './held';
import { buildsAside, isFull } from './pcs';
import type * as pcsTypes from './pcs';
import { atTiers } from './tiers';
import type { Core } from './world';

type StillPc = pcsTypes.StillPc;
type Standing = huskTypes.Standing;

/** A PC that draws as a far one, or is on its way to it or back. */
interface Seat {
  key: string;
  model: modelTypes.FarModel;
  slot: number;
  row: modelTypes.Row;
  /** Its machine does not draw. */
  whole: boolean;
}

/** The far PCs of the room. */
export interface Far {
  store: FarStore | null;
  seats: Map<Standing, Seat>;
  /** The machine that the model on its way is made of. */
  source: Standing | null;
  /** How long each still PC has had these parts (s), and its key with the snapshot it is of. */
  rests: Map<Standing, { key: string; s: StillPc['s']; time: number }>;
}

export const newFar = (): Far => ({ store: null, seats: new Map(), source: null, rests: new Map() });

/** The change takes this long (s). */
const FADE_S = 0.25;
/** A PC stands still this long (s) before its model is made: its side panel is shut and its far detail is there. */
const REST_S = 1;
/** Pixels of the screen for a texel of the model's pictures: under it the far PC comes, over `BACK` times it the full one is back. */
const PIXELS = 1.6,
  BACK = 1.2;
/** A model is made for a PC under this many pixels a unit, on pictures of 1024. */
const SOON = 0.08;
/** The pictures' side (texels); so many still PCs or fewer have it twice as large. Over this height of the screen (pixels) the finer pictures also let the far PC come
 * as near as on a small screen; under it they only make its small lines clear. */
const SIDE = 1024,
  FEW = 2,
  TALL = 1300;

/** About the texels a unit of a model on pictures of 1024. */
const SOON_SCALE = 0.025;

const BOX = new Box3();

/** The pixels of the screen for a unit at the case's nearest point. */
function pixelsAt({ stage }: Core, m: Standing): number {
  const { camera, H, renderer } = stage;
  boxOut(m.spot.at, BOX.copy(m.caseBox));
  return screenPx(BOX.distanceToPoint(camera.position), camera.fov, H) * renderer.getPixelRatio();
}

const isTall = ({ stage }: Core): boolean => stage.H * stage.renderer.getPixelRatio() > TALL;

/** The side of the pictures for this room: by the PCs that the game has in it, as not all may stand yet. */
function sideOf({ held }: Core): number {
  const pcs = machinesView.peek().machines.filter((m) => m.kind === 'pc' && m.place !== null);
  return Math.max(held.others.length, pcs.length - 1) <= FEW ? 2 * SIDE : SIDE;
}

/** How many times the pixels of a small screen a PC may have as a far one. */
const nearBy = (c: Core, side: number): number => (isTall(c) ? side / SIDE : 1);

/** The PC's key now, and how long it has had it. */
function restOf(held: Held, { m, s }: StillPc, dt: number): { key: string; time: number } {
  const { rests } = held.far,
    was = rests.get(m);
  if (was?.s === s) {
    was.time += dt;
    return was;
  }
  const key = farKey(m, s),
    now = { key, s, time: was?.key === key ? was.time + dt : 0 };
  rests.set(m, now);
  return now;
}

/** Starts the model of a PC. The machine is read in this one task; the rest comes a little a frame. */
function begin(c: Core, store: FarStore, { pc, key }: { pc: pcsTypes.FullPc; key: string }): void {
  const { stage, held } = c,
    taking = atTiers(pc.at, () => takeFrom(pc.m, pc.s));
  held.far.source = pc.m;
  store.start(key, {
    steps: madeSteps(stage, taking, {
      side: sideOf(c),
      fine: sideOf(c) === SIDE || isTall(c) ? 2 : 1,
      ready: ({ root }) => {
        cheap(c, root);
      },
    }),
    drop: () => {
      freeTaking(taking);
    },
  });
}

/** The PC takes its place in the model. */
function sit(c: Core, m: Standing, { key, model }: { key: string; model: modelTypes.FarModel }): Seat {
  if (!model.root.parent) {
    c.stage.scene.add(model.root);
  }
  const seat = { key, model, slot: model.add(m.root.matrixWorld), row: newRow(), whole: false };
  c.held.far.seats.set(m, seat);
  return seat;
}

/** The machine draws, or its far model alone does. */
function whole(m: Standing, seat: Seat, on: boolean): void {
  if (seat.whole !== on) {
    seat.whole = on;
    m.root.visible = !on;
    restWorld(m.root, on);
    seat.model.close(seat.slot, on);
  }
}

/** The PC is no far one from now on, at once. */
export function leaveFar(held: Held, m: Standing): void {
  const { far } = held,
    seat = far.seats.get(m);
  far.rests.delete(m);
  if (far.source === m) {
    far.source = null;
    far.store?.stop();
  }
  if (seat) {
    whole(m, seat, false);
    seat.model.remove(seat.slot);
    far.seats.delete(m);
  }
}

/** The place of `from` in its model is `to`'s from now on: the same PC, with a machine or without one. */
export function takeSeat(held: Held, from: Standing, to: Standing): void {
  const { seats, rests } = held.far,
    seat = seats.get(from),
    rest = rests.get(from);
  if (seat) {
    seats.delete(from);
    seats.set(to, seat);
    to.root.visible = !seat.whole;
    restWorld(to.root, seat.whole);
  }
  if (rest) {
    rests.delete(from);
    rests.set(to, rest);
  }
}

/** `m` was carried to another place: its far model goes there, until one is made with the cords of that place. */
export function carrySeat({ far }: Held, m: Standing): void {
  const seat = far.seats.get(m);
  far.rests.delete(m);
  seat?.model.move(seat.slot, m.root.matrixWorld, seat.whole);
}

/** The pixels a unit under which a PC draws as the far one of this model. */
const limitOf = (c: Core, { scale, side }: modelTypes.FarModel): number =>
  ((PIXELS * scale * SIDE) / side) * nearBy(c, side);

/** How a PC draws from afar now: alone (`whole`), with its parts as they are (`fits`), and how near the eye is (1: the machine takes over). */
export function farNow(c: Core, { m }: StillPc): { whole: boolean; fits: boolean; near: number } | null {
  const { seats, rests } = c.held.far,
    seat = seats.get(m);
  return seat
    ? {
        whole: seat.whole,
        fits: seat.key === rests.get(m)?.key,
        near: pixelsAt(c, m) / (limitOf(c, seat.model) * BACK),
      }
    : null;
}

/** Will a far model stand for this PC soon, from where the eye is? */
export function willBeFar(c: Core, { m, s }: StillPc): boolean {
  const { store } = c.held.far,
    key = farKey(m, s),
    failed = store?.has(key) === true && !store.busy && store.get(key) === null;
  return !failed && c.held.lamps !== m && pixelsAt(c, m) < PIXELS * SOON_SCALE;
}

/** Every PC draws as its machine, and no model is left (the graphics' memory is gone, or its settings changed). One with no machine does not stand: it is built again (`pcask.ts`). */
export function dropFar(held: Held): void {
  for (const m of held.far.seats.keys()) {
    leaveFar(held, m);
  }
  held.others = held.others.filter((pc) => isFull(pc));
  held.far.store?.clear();
}

/** One frame of a seat on its way: to the far model (`to` 1), or back to the machine (0). */
function fade(held: Held, m: Standing, { seat, to, dt }: { seat: Seat; to: number; dt: number }): void {
  const { row, model, slot } = seat;
  row.shown = to === 1 ? Math.min(1, row.shown + dt / FADE_S) : Math.max(0, row.shown - dt / FADE_S);
  if (row.shown === 0 && to === 0) {
    leaveFar(held, m);
    return;
  }
  whole(m, seat, row.shown === 1);
  readRow(m, row, held.lamps?.lampGain ?? 0);
  model.set(slot, row);
}

/** Is this the time to make a model: nothing else is made, and the machine draws all that it will from afar? (Out of view it has no art until it is asked for.) */
function isCalm({ held, stage }: Core, { m }: pcsTypes.FullPc): boolean {
  m.art.dress();
  return stage.bakes.size === 0 && m.art.dressed && !buildsAside(held) && m.partLod?.settled !== false;
}

/** One frame of a PC that stands still: is it a far one? */
function follow(c: Core, store: FarStore, { pc, dt }: { pc: StillPc; dt: number }): void {
  const { held } = c,
    { m } = pc,
    { key, time } = restOf(held, pc, dt),
    px = pixelsAt(c, m),
    model = store.get(key),
    limit = model ? limitOf(c, model) : 0,
    // (the machine with the room's pair of lights shows: with them out of the scene every lit program would link again)
    free = held.lamps !== m && held.warmed,
    seat = held.far.seats.get(m);
  if (seat && isHusk(m)) {
    fade(held, m, { seat, to: 1, dt });
  } else if (seat) {
    fade(held, m, { seat, to: free && seat.key === key && px < limit * BACK ? 1 : 0, dt });
  } else if (free && time > REST_S) {
    if (model && px < limit) {
      fade(held, m, { seat: sit(c, m, { key, model }), to: 1, dt });
    } else if (!store.has(key) && !store.busy && px < SOON * nearBy(c, sideOf(c)) && isFull(pc) && isCalm(c, pc)) {
      begin(c, store, { pc, key });
    }
  }
}

/** One frame of `dt` seconds of the far PCs, after the camera moved and before the machines take their detail. */
export function farStep(c: Core, dt: number): void {
  const { held, stage } = c,
    { far } = held,
    pcs = held.others;
  far.store ??= new FarStore(({ root }) => {
    uncheap(c, root);
  });
  const { store } = far;
  for (const pc of pcs) {
    follow(c, store, { pc, dt });
  }
  // (the PC that the focus has come to is itself at once; its far model goes over it)
  for (const [m, seat] of far.seats) {
    if (!pcs.some((pc) => pc.m === m)) {
      fade(held, m, { seat, to: 0, dt });
    }
  }
  for (const m of far.rests.keys()) {
    if (!pcs.some((pc) => pc.m === m)) {
      far.rests.delete(m);
    }
  }
  store.prune(new Set(pcs.flatMap((pc) => far.rests.get(pc.m)?.key ?? [])));
  if (store.step() || [...far.seats.values()].some((x) => !x.whole)) {
    stage.demand.ask();
  }
}

/** Does this machine draw (no far model stands for it)? */
export const drawsItself = ({ far }: Held, m: Standing): boolean => far.seats.get(m)?.whole !== true;

/** What of the far PCs the room's probe leaves out. */
export const farRoots = ({ far }: Held): threeTypes.Object3D[] => [
  ...new Set([...far.seats.values()].map((x) => x.model.root)),
];

/** What the outline draws round for the case of `m`. */
export function caseRootsOf(held: Held, m: Standing): readonly threeTypes.Object3D[] {
  const seat = held.far.seats.get(m);
  return seat?.whole === true ? [seat.model.mark(seat.slot)] : m.caseRoots;
}
