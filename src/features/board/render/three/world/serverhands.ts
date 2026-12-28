/* oxlint-disable import/max-dependencies -- the player's side of the hands: the pointer, the keys, the drag, the views and the racks */
// The player's hands on the server in view (docs/render/rack.md "The hands"): a click on what opens, a part of the shelf over it, the keys and Esc, each with the
// view that shows the work. What moves is in `rackhands.ts`, in the racks' own chunk.
import { selected } from '@/app/hover';
import { dragging } from '@/app/interaction';
import { inView, machinesView } from '@/app/machinesView';
import { connectCable, powerButton, remote } from '@/app/commands';
import { snapshot } from '@/app/store';
import { fitted } from './press';
import type * as rackhandsTypes from './rackhands';
import { serverAt } from './rackids';
import { seenIn } from './rackseen';
import { serversIn, standsOf } from './rackstand';
import type * as rackstandTypes from './rackstand';
import { flyToRack } from './rackview';
import { flyToSight, sightNow, tellSight } from './serversights';
import { serverInView } from './serverview';
import type { Drag3D, Scope } from './types';
import type { World } from './world';

type Sight = rackhandsTypes.Sight;
type Hands = rackhandsTypes.RackHands;
type Step = Parameters<Hands['open']>[0];
type Row = NonNullable<ReturnType<Hands['ready']>>;
/** Says why something is not done, near the pointer or in the middle of the view. */
type Say = (why: string, at?: { clientX: number; clientY: number }) => void;

/** What the eye goes to when a thing opens, and for the work on a kind of part. */
const SIGHT_OF: Readonly<Record<Step | Row, Sight>> = {
  slide: 'open',
  lid: 'open',
  guide: 'cpu',
  riser: 'cards',
  arm: 'rear',
  cpu: 'cpu',
  heatsink: 'cpu',
  dimm: 'cpu',
  card: 'cards',
  fan: 'open',
  caddy: 'front',
  psu: 'rear',
};
/** What opens to look at a kind of part, when it is not the air guide. */
const DOOR_TO: Readonly<Partial<Record<Row, Step>>> = { card: 'riser', fan: 'lid' };
const isStep = (x: string | undefined): x is Step =>
  x === 'slide' || x === 'lid' || x === 'guide' || x === 'riser' || x === 'arm';

const handsOf = ({ held: { racks } }: Pick<Scope, 'held'>): Hands | null => (serverInView() ? racks.hands : null);

/** The eye goes to what is still open: a step further back. */
function lookBack(s: Scope, hands: Hands): void {
  flyToSight(s, hands.isOpen('slide') ? 'open' : 'front');
}

/** Flies to the rack or the device an id names (`flyToRack`); the server in view as the hands have it, or from its front opens it up. False: the id names none. */
export function flyToGear(s: Scope, id: string | null): boolean {
  const hands = handsOf(s),
    own = hands !== null && id !== null && serverAt(s, id) === inView.peek();
  if (own && sightNow(s) === 'front') {
    hands.open('lid');
    flyToSight(s, 'open');
  } else if (own) {
    lookBack(s, hands);
  }
  return own || flyToRack(s, id);
}

/** Opens this, and goes to look at it; false: it said why not. */
function open(s: Scope, step: Step, say: Say): boolean {
  const why = handsOf(s)?.open(step) ?? null;
  if (why !== null) {
    say(why);
    return false;
  }
  flyToSight(s, SIGHT_OF[step]);
  return true;
}

/** A click on what opens (`server.<step>`) or on a loose cable (`cable.cord:<bay>`, `cable.lan`) of the server in view. False: the id is none of them. */
export function clickServer(s: Scope, id: string, say: Say): boolean {
  const [head, what = ''] = id.split('.'),
    hands = handsOf(s),
    loose = head === 'cable' && (what === 'lan' || what.startsWith('cord:')) && !fitted(id);
  if ((head !== 'server' && !loose) || !hands) {
    return false;
  }
  selected.value = null;
  if (loose) {
    connectCable(what);
  } else if (what === 'power') {
    powerButton();
  } else if (what === 'light') {
    remote('light', inView.peek());
  } else if (isStep(what)) {
    if (hands.isOpen(what)) {
      hands.shut(what);
      lookBack(s, hands);
    } else {
      open(s, what, say);
    }
  }
  return true;
}

/** Flies to the place of a part of the server in view, open for it when that can be now. False: it is none of its parts. */
export function flyToPart(s: Scope, id: string): boolean {
  const hands = handsOf(s),
    slot = snapshot.peek()?.devices.find((d) => d.id === id)?.slot ?? id,
    row = hands?.rowOf(slot) ?? null;
  if (hands && /^(?:cable|seat)\./u.test(id)) {
    return flyToSight(s, 'rear');
  }
  if (id === 'server.power') {
    return flyToSight(s, 'front');
  }
  if (!hands || row === null) {
    return false;
  }
  if (row === 'caddy' || row === 'psu') {
    return flyToSight(s, SIGHT_OF[row]);
  }
  return flyToSight(s, hands.open(DOOR_TO[row] ?? 'guide') === null ? SIGHT_OF[row] : 'front');
}

/** The keys at a server: O its door, B over it, F its processors, G its cards. */
export function serverKey(s: Scope, k: string, say: Say): void {
  const hands = handsOf(s);
  if (!hands) {
    return;
  }
  if (k === 'o' && hands.isOpen('slide')) {
    hands.shut('slide');
    flyToSight(s, 'front');
    return;
  }
  const step = { f: 'guide', g: 'riser' }[k] ?? 'lid';
  if (isStep(step)) {
    open(s, step, say);
  }
}

/** Does something else on the page take the key? The same as the menu's own rule (`HudKeys.ts` `MenuKeys`). */
const taken = (): boolean =>
  document.querySelector('[role="dialog"], [role="alertdialog"], .pl-menu, .k-drawer, .k-win-back') !== null ||
  (selected.peek() ?? '') !== '' ||
  dragging.peek() !== null;

/** Esc: the last thing that was opened goes back, then the view comes round to the front. False: nothing is open, the key is the menu's. */
function stepBack(s: Scope): boolean {
  const hands = handsOf(s);
  if (!hands || taken()) {
    return false;
  }
  // (looking round there it is still the rear)
  const rear = !s.cam.atOverview && hands.isAway('drive-bay0', s.stage.camera.position);
  if (hands.back()) {
    if (!rear) {
      lookBack(s, hands);
    }
    return true;
  }
  return rear && flyToSight(s, 'front');
}

/** Esc comes here before the page's own keys. */
export function listenEsc(s: Scope): void {
  globalThis.addEventListener(
    'keydown',
    (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.repeat && !e.defaultPrevented && !s.cam.menu && stepBack(s)) {
        e.preventDefault();
      }
    },
    { capture: true },
  );
}

/** What the hands worked on when the view last followed them, and the part held then. */
const last: { row: Row | null; held: string | null; room: boolean } = { row: null, held: null, room: false };

/** The part in the player's hand: its server opens for it, and the view goes there; then the view goes with the work, while the player leaves it at the server. */
function follow(w: World, hands: Hands, lift: Pick<Drag3D, 'takes'>): void {
  const [slot = null] = lift.takes,
    row = hands.ready(slot) ?? hands.row,
    grabbed = slot !== null && last.held === null;
  if (row !== null && (grabbed || (row !== last.row && sightNow(w) !== null))) {
    const to = SIGHT_OF[row];
    if (sightNow(w) !== to) {
      flyToSight(w, to);
    }
  }
  last.row = row;
  last.held = slot;
  // (back in the room, the server goes back into its rack)
  if (w.cam.atOverview && !last.room && slot === null) {
    hands.shutAll();
    for (const { roll } of standsOf(w.held.racks)) {
      roll.rear = false;
    }
  }
  last.room = w.cam.atOverview;
}

/** `dt` seconds of the work on the servers, before the racks draw. */
export function handsStep(w: World, dt: number, seen: (s: rackstandTypes.Standing) => boolean): void {
  const { racks } = w.held,
    { hands } = racks;
  tellSight(w);
  if (!hands) {
    return;
  }
  const standing = standsOf(racks).map((s) => ({
      kind: s.kind,
      rack: s.rack,
      roll: s.roll,
      list: serversIn(s),
      seen: seen(s),
    })),
    mine = seenIn(racks);
  if (mine && serverInView()) {
    follow(w, hands, w.hands.lift);
  }
  if (hands.step(dt, standing, machinesView.peek().machines)) {
    w.stage.shadows.reset();
    w.stage.demand.ask();
  }
  hands.focus(mine?.server ?? null, mine?.s ?? null);
  if (hands.arrived()) {
    w.hands.lift.arrived();
  }
}
