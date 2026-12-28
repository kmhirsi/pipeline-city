/* oxlint-disable import/max-dependencies -- the drag of a whole machine joins the hand, the walls, the ids of the room and the gesture */
// A whole PC or a rack on the pointer (docs/render/interact.md "In the hand"): out of Parts into the room, or by its case from one place to another. Over the room the
// place under the pointer counts, over the bar of the places its cell; the edge of the screen, or the name of a wall, turns the eye to that wall.
import { Box3, Raycaster, Vector2, Vector3 } from 'three';
import { inView, machinesView } from '@/app/machinesView';
import { pcOf } from '@/app/pcId';
import type * as choices from '@/app/placeChoices';
import * as hand from '@/app/placeHand';
import { snapshot } from '@/app/store';
import { lastError } from '@/app/say';
import type { Grab } from '@/core/render/three/pad';
import { isPlace } from '@/worker/game/site/places';
import { follow } from '../drag/gesture';
import { fillsScreen, giveUp } from '../presslift';
import { anchorsOf, ndc } from './anchors';
import type { PlaceHand } from './placehand';
import { idAt, surfaceAt } from './pointer';
import { rackAsked } from './rackids';
import { standsOf } from './rackstand';
import { nextSide } from './sideview';
import type { At, Scope } from './types';

/**
 * A press is a drag once it moves this far (px). The pointer rests this long (ms) at an edge, or on the name of a wall, before the eye turns; at an edge the next wall
 * comes this much later, so that the eye stands still at each and its places can be read. This share of the screen is its edge.
 */
const SLOP = 6,
  REST_MS = 380,
  NEXT_MS = 1800,
  EDGE = 0.035;

/** Says why something did not go. */
const say = (why: string | null): void => {
  if (why !== null) {
    lastError.value = why;
  }
};

/** The wall that the pointer asks for, as a word that stays the same while it rests there. */
function zoneAt({ clientX: x, clientY: y }: At, el: Element | null): { key: string; side: () => choices.Side } | null {
  const name = el?.closest<HTMLElement>('[data-side]')?.dataset['side'],
    named = name === 'desk' || name === 'back' || name === 'west' ? name : null,
    share = x / Math.max(1, globalThis.innerWidth);
  if (named) {
    return { key: named, side: () => named };
  }
  // (the bar and the dock are at the foot: a hand that goes to them asks for no wall)
  if ((share > EDGE && share < 1 - EDGE) || y > globalThis.innerHeight * 0.8) {
    return null;
  }
  const by = share <= EDGE ? 1 : -1;
  return { key: `edge${by}`, side: () => nextSide(hand.placeSide.peek(), by, hand.placeChoices.peek()) };
}

/** Turns the eye when the pointer rests where it asks for a wall, and again while it stays at the edge. */
class Turner {
  private key = '';
  private timer = 0;

  at(zone: ReturnType<typeof zoneAt>): void {
    if ((zone?.key ?? '') === this.key) {
      return;
    }
    this.stop();
    if (zone) {
      this.key = zone.key;
      this.turnIn(REST_MS, zone.side);
    }
  }

  private turnIn(ms: number, side: () => choices.Side): void {
    this.timer = globalThis.setTimeout(() => {
      hand.placeSide.value = side();
      this.turnIn(NEXT_MS, side);
    }, ms);
  }

  stop(): void {
    clearTimeout(this.timer);
    this.key = '';
  }
}

/** What lies under the pointer of the drag: a place of the bar, the way back to Parts, or the room. */
function under(p: PlaceHand, at: At, turner: Turner): 'parts' | null {
  const el = document.elementFromPoint(at.clientX, at.clientY),
    cell = el?.closest<HTMLElement>('[data-place]')?.dataset['place'];
  turner.at(zoneAt(at, el));
  const room = el instanceof HTMLCanvasElement;
  p.point(at, room);
  if (room) {
    return null;
  }
  hand.placeOver.value = isPlace(cell) ? cell : null;
  return el?.closest('[data-parts]') ? 'parts' : null;
}

/** The pointer let go: it goes to the place under it. Elsewhere a thing out of Parts stays in the hand, to be put down with a press, and one that stood in the room stays there. */
function drop(over: 'parts' | null): void {
  const from = hand.placeHand.peek()?.from ?? null,
    at = hand.placeOver.peek();
  if (over === 'parts') {
    say(hand.putAt(null));
    return;
  }
  const why = at === null ? null : hand.putAt(at);
  say(why);
  if (at !== null && why === null) {
    return;
  }
  if (from === null) {
    hand.placeDrag.value = false;
  } else {
    hand.putBack();
  }
}

/** Follows the pointer with the thing on it. `click`: what a press that does not move does. */
export function dragThing(
  p: PlaceHand,
  { thing, click }: { thing: choices.Thing; click?: () => void },
  e: PointerEvent,
): void {
  const turner = new Turner();
  let over: 'parts' | null = null,
    held = false;
  follow(
    { id: e.pointerId, cx: e.clientX, cy: e.clientY, target: click ? e.currentTarget : null },
    {
      start: () => {
        const why = hand.takeInHand(thing, true);
        held = why === null;
        say(why);
      },
      move: ({ cx, cy }) => {
        over = held ? under(p, { clientX: cx, clientY: cy }, turner) : null;
      },
      finish: ({ cancelled }) => {
        turner.stop();
        p.point(null);
        if (!held) {
          return;
        }
        if (cancelled) {
          hand.putBack();
        } else {
          drop(over);
        }
      },
      ...(click ? { slop: { px: SLOP, click } } : {}),
    },
  );
}

const RAY = new Raycaster(),
  AT = new Vector2(),
  HIT = new Vector3(),
  BOX = new Box3();

/** The rack whose room the pointer's ray enters before any other surface: its switch, its panel and its open front answer no ray, and a hand there means the rack. */
function rackRound(s: Scope, e: At): choices.Thing | null {
  const { nx, ny } = ndc(s, e);
  RAY.setFromCamera(AT.set(nx, ny), s.stage.camera);
  const { ray } = RAY;
  let far = surfaceAt(s, e).p?.distanceTo(ray.origin) ?? Infinity,
    found: choices.Thing | null = null;
  for (const { id, rack } of standsOf(s.held.racks)) {
    const near = ray.intersectBox(rack.shut(BOX), HIT)?.distanceTo(ray.origin) ?? Infinity;
    if (near < far) {
      far = near;
      found = { rack: id };
    }
  }
  return found;
}

/** The whole machine or the rack at a client point; null: none there. */
function thingAt(s: Scope, e: At): choices.Thing | null {
  const id = idAt(s, e, { raw: true }) ?? '',
    pc = pcOf(id),
    rack = rackAsked(s, id === '' ? null : id);
  if (pc !== null) {
    return { machine: pc };
  }
  if (rack) {
    return { rack: rack.stand.id };
  }
  return id === 'case' || id.startsWith('case.') ? { machine: inView.peek() } : rackRound(s, e);
}

/** A hold on a case or on a rack takes it off its place. One that fills the screen is looked at; a first PC alone in its room has no reason to move. */
export function wholeGrab(s: Scope, p: PlaceHand, e: At): Grab | null {
  const thing = thingAt(s, e),
    alone = machinesView.peek().machines.length < 2 && (snapshot.peek()?.site.racks.length ?? 0) === 0;
  if (!thing || alone) {
    return null;
  }
  const id = 'rack' in thing ? `rack.${thing.rack}` : idAt(s, e, { raw: true }),
    [box] = anchorsOf(s, id?.startsWith('case.') === true ? 'case' : (id ?? 'case'));
  return fillsScreen(box, s.stage)
    ? null
    : {
        eager: false,
        lift: (ev) => {
          giveUp(s.stage.canvas, ev);
          dragThing(p, { thing }, ev);
          return true;
        },
      };
}
