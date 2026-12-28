/* oxlint-disable import/max-dependencies -- the hand over the room joins its state, the places, the lights and the camera */
// A PC or a rack in the hand (docs/render/interact.md "In the hand"): the places that take it are lit, the one under the pointer shows its ghost and its name, and the
// eye goes to the wall that the player looks for a place at, and after that to the thing where it stands now, or back to where it was.
import { Raycaster, Vector2, Vector3 } from 'three';
import * as hand from '@/app/placeHand';
import type * as choices from '@/app/placeChoices';
import { viewInset } from '@/app/hover';
import { ndc } from './anchors';
import { flyBack, flyToCase, flyToRoom } from './flights';
import { boxFor, boxHit, eyeIn, topOf } from './placeboxes';
import type * as boxes from './placeboxes';
import { PlaceLights } from './placelights';
import type * as lights from './placelights';
import { flyToRack } from './rackview';
import { sideView } from './sideview';
import type { At, OrbitView } from './types';
import type { Scope } from './world';

type Choice = choices.Choice;

/** The eye waits this long (ms) for the thing to stand where it was put: the first rack of a game waits for its models. */
const ARRIVE_MS = 12_000;
const RAY = new Raycaster(),
  AT = new Vector2(),
  TOP = new Vector3();

/** What the player holds, as the world shows it. */
interface Held {
  what: choices.InHand;
  told: readonly Choice[];
  boxes: boxes.PlaceBox[];
  /** The desk that the boxes were made for. */
  desk: string;
  /** The view that the player came from. */
  from: { view: OrbitView; overview: boolean };
  /** The view of the wall that the eye flew to, and what it was fitted to. */
  goal: OrbitView | null;
  fit: string;
}

export class PlaceHand {
  readonly lights: PlaceLights;
  held: Held | null = null;
  /** Where the pointer is (client px); whether it is over the room, and not over a window or the bar; and whether the place under it is still to be read. */
  pointer: At | null = null;
  private onRoom = false;
  private stale = false;
  /** The place that the pointer named last. */
  private last: Choice['id'] | null = null;
  /** The eye goes to what was put down, once it stands there. */
  after: { thing: choices.Thing; place: Choice['id']; until: number; goal: OrbitView } | null = null;

  constructor({ stage }: Pick<Scope, 'stage'>) {
    this.lights = new PlaceLights(stage.scene);
  }

  /** The pointer moves (null: it is gone), over the room or over what lies on it. */
  point(at: At | null, onRoom = true): void {
    this.pointer = at;
    this.onRoom = onRoom && at !== null;
    this.stale = true;
  }

  /** The point of the room whose place is to be read now; null: nothing moved, or the pointer is not over the room. While the eye moves, the places go by under a pointer
   * that rests, until the keyboard or the bar has named another place (`over`). */
  toRead(moving: boolean, over: Choice['id'] | null): At | null {
    const follows = this.stale || (moving && over === this.last);
    this.stale = false;
    return this.onRoom && follows ? this.pointer : null;
  }

  /** The place that the pointer names now. */
  names(id: Choice['id'] | null): void {
    this.last = id;
    hand.placeOver.value = id;
  }
}

/** The place under a client point; null: none. */
function placeAt(s: Scope, { boxes: all }: Held, e: At): Choice['id'] | null {
  const { nx, ny } = ndc(s, e);
  RAY.setFromCamera(AT.set(nx, ny), s.stage.camera);
  const { origin: o, direction: d } = RAY.ray;
  return boxHit(all, [o.x, o.y, o.z], [d.x, d.y, d.z]);
}

function lookOf(c: Choice, over: boolean): lights.Look | null {
  if (c.why !== null) {
    return over ? 'bad' : null;
  }
  if (c.here) {
    return 'here';
  }
  return over ? 'over' : 'free';
}

/** The places are lit by what they say; those round the eye itself are not. */
function lit({ stage }: Scope, { lights: all }: PlaceHand, { what, told, boxes: list }: Held): void {
  const over = hand.placeOver.peek(),
    { x, y, z } = stage.camera.position,
    at = told.find((c) => c.id === over),
    on = at?.why === null && !at.here ? at : undefined,
    looks = new Map<Choice['id'], lights.Look>();
  for (const box of list) {
    const c = told.find((t) => t.id === box.id),
      look = c && !eyeIn(box, [x, y, z]) ? lookOf(c, c.id === over) : null;
    if (look) {
      looks.set(box.id, look);
    }
  }
  all.show(looks);
  all.along(on?.id ?? null, { shelf: on?.shelf ?? false, reach: what.what.kind === 'full' });
}

/** The label stands over the place, or at the pointer of a drag. */
function label(s: Scope, p: PlaceHand, { boxes: all }: Held): void {
  const { pointer } = p,
    over = hand.placeOver.peek(),
    box = all.find((b) => b.id === over);
  let to: { x: number; y: number } | null = null;
  if (hand.placeDrag.peek() && pointer) {
    to = { x: pointer.clientX, y: pointer.clientY };
  } else if (box) {
    const r = s.stage.canvas.getBoundingClientRect(),
      at = TOP.set(...topOf(box)).project(s.stage.camera);
    to =
      at.z < 1 && Math.abs(at.x) < 1
        ? { x: r.left + ((at.x + 1) / 2) * r.width, y: r.top + ((1 - at.y) / 2) * r.height }
        : null;
  }
  const was = hand.placePoint.peek();
  if (to === null ? was !== null : was === null || Math.hypot(to.x - was.x, to.y - was.y) > 0.5) {
    hand.placePoint.value = to;
  }
}

/** The eye goes to the wall that is asked for; the bar comes up over the dock meanwhile, so the view is fitted to it again. */
function face(s: Scope, h: Held): void {
  const side = hand.placeSide.peek(),
    i = viewInset.peek(),
    fit = `${side}|${i.left}|${i.right}|${i.top}|${i.bottom}|${s.stage.W}|${s.stage.H}`,
    asked = !h.fit.startsWith(`${side}|`);
  // (a view that the player's own hand has moved stays as it is)
  if (fit === h.fit || (!asked && s.cam.goal !== h.goal)) {
    return;
  }
  h.fit = fit;
  if (side === 'desk') {
    flyToRoom(s);
    s.cam.atOverview = false; // (it is fitted here)
  } else {
    flyBack(s, sideView(s, side));
  }
  h.goal = s.cam.goal;
}

function takeUp(s: Scope, what: choices.InHand): Held {
  const { cam } = s;
  if (what.what.kind !== 'pc') {
    void import('./rackmodels'); // (the models of the racks are there when it is put down)
  }
  return {
    what,
    told: [],
    boxes: [],
    desk: '',
    from: { view: cam.goal, overview: cam.atOverview },
    goal: null,
    fit: '',
  };
}

/** What the places say now (it comes with every message of the game), and the boxes of the thing at each of them, for the desk that stands there. */
function measure({ held }: Scope, p: PlaceHand, h: Held): void {
  const { room, desk: tiers } = held,
    told = hand.placeChoices.peek();
  if (!room || told === h.told) {
    return;
  }
  const { desk: geo } = room.geo,
    key = `${geo.x1}|${tiers?.tier}|${tiers?.caseTier}`;
  h.told = told;
  if (key !== h.desk) {
    h.desk = key;
    h.boxes = told.flatMap((c) => boxFor(h.what.what, c, { geo, tiers }) ?? []);
    p.lights.fit(h.boxes);
  }
}

/** The hand is empty again: the eye goes to the thing where it stands, or back. */
function letGo(s: Scope, p: PlaceHand, { from }: Held): void {
  const put = hand.putDown.peek();
  p.held = null;
  p.lights.show(new Map());
  p.lights.along(null, { shelf: false, reach: false });
  if (put !== null && put.place !== null) {
    p.after = { thing: put.thing, place: put.place, until: performance.now() + ARRIVE_MS, goal: s.cam.goal };
  } else if (from.overview) {
    flyToRoom(s);
  } else {
    flyBack(s, from.view);
  }
}

/** Does it stand there now? Then the eye goes to it. */
function arrive(s: Scope, p: PlaceHand): void {
  const { after } = p;
  if (!after) {
    return;
  }
  const { thing, place, until } = after,
    { held } = s;
  if ('machine' in thing) {
    if (held.focus === thing.machine && held.machine?.spot.id === place) {
      p.after = null;
      flyToCase(s);
    }
  } else if (s.cam.goal !== after.goal) {
    p.after = null; // (the player looks at something else meanwhile)
  } else if (held.racks.stands.get(thing.rack)?.place === place) {
    p.after = null;
    flyToRack(s, `rack.${thing.rack}`);
  }
  if (performance.now() > until) {
    p.after = null;
  }
}

/** One frame of `dt` seconds of what is in the hand. */
export function placesStep(s: Scope, p: PlaceHand, dt: number): void {
  const what = s.cam.menu ? null : hand.placeHand.peek();
  p.lights.step(dt, s.stage.renderer.toneMappingExposure);
  if (p.held && p.held.what !== what) {
    letGo(s, p, p.held);
  }
  if (!what) {
    arrive(s, p);
    return;
  }
  p.after = null;
  p.held ??= takeUp(s, what);
  const h = p.held;
  measure(s, p, h);
  face(s, h);
  const at = p.toRead(s.cam.flying, hand.placeOver.peek());
  if (at) {
    p.names(placeAt(s, h, at));
  }
  lit(s, p, h);
  label(s, p, h);
}

/** A press on the room with something in the hand puts it down there. Gives why it does not go; null: it went, or there is no place. */
export function pressPlace(s: Scope, p: PlaceHand, e: At): string | null {
  const at = p.held && placeAt(s, p.held, e);
  return at === null ? null : hand.putAt(at);
}
