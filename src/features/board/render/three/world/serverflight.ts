// The view goes with the focus to a server in its rack, and back to a PC (docs/render/interact.md "The racks").
import { inView, machinesView, opensAt } from '@/app/machinesView';
import { flyToCase } from './flights';
import { atMachine } from './machineview';
import { spotOf } from './pcs';
import { rackAsked } from './rackids';
import { serversOf } from './rackseen';
import { flyToRack } from './rackview';
import { flyToSight } from './serversights';
import { openedLate, serverInView } from './serverview';
import type { Scope, World } from './types';

/** The id of the server in view by its place in its rack; null: a PC is in view. */
function placeInRack(): string | null {
  const at = serverInView()?.rack;
  return at ? `rack.${at.id}.u${at.unit}` : null;
}

/** Flies to the server in view, by the front it has in its rack; false: a PC is in view, or that rack does not stand yet. */
export function flyToServer(s: Scope): boolean {
  const id = placeInRack();
  return id !== null && (flyToSight(s, 'front') || flyToRack(s, id));
}

/** The eye waits at most this long (ms) in the menu's picture for the machine that the game opens at. */
const OPEN_MS = 3000;
/** When that wait began. */
let since: number | null = null;

/** Does the machine that the game opens at stand: the other PC, or a server in its rack? */
function openStands(s: Scope, id: number): boolean {
  const server = machinesView.peek().machines.find((m) => m.id === id)?.kind === 'server';
  return server ? inView.peek() === id && rackAsked(s, placeInRack()) !== null : s.held.focus === id;
}

/** The game shows, but not yet the machine that it opens at (`opensAt`): the eye stays in the menu's picture, and then goes there in one move. */
export function opensLater(s: Scope): boolean {
  const id = opensAt.peek();
  if (id === null || openStands(s, id)) {
    since = null;
    return false;
  }
  since ??= performance.now();
  if (performance.now() - since < OPEN_MS) {
    return true;
  }
  since = null;
  return false;
}

/** The game opens at a machine that is not the first PC: the flight goes there. (One that does not stand yet: `followServer`, `swapView`.) */
export function openThere(s: Pick<World, 'clock'> & Scope): void {
  const id = opensAt.peek();
  if (id === null || !openStands(s, id)) {
    return;
  }
  opensAt.value = null;
  if (flyToServer(s)) {
    s.held.racks.seen = id;
  } else {
    s.clock.wasFocus = id; // (its view is no swap: `followCase`)
    flyToCase(s);
  }
}

/** Behind the main menu: the inside of the server that Continue goes to is built in the frames before the eye moves. */
export function buildAhead({ cam, held: { racks } }: Scope, dt: number): void {
  const m = cam.menu ? machinesView.peek().machines.find(({ id }) => id === opensAt.peek()) : undefined,
    which = m?.rack?.id === 'full' ? 'full' : 'half',
    rack = m?.rack?.id === which ? racks[which] : null,
    server = rack?.servers[serversOf(racks, which).findIndex((g) => g.machine === m?.id)];
  if (rack && server) {
    server.reached = true;
    rack.frame(dt);
  }
}

/** The view follows the focus to a server, and back to the PC that had it before. A game that was saved with a server in view opens at it (`openThere`). */
export function followServer(s: Scope): void {
  const { cam, held } = s,
    { racks } = held,
    server = serverInView()?.id ?? null;
  if (cam.menu || racks.seen === undefined) {
    racks.seen = null;
  } else if (server !== racks.seen && openedLate(s, server)) {
    racks.seen = server;
  } else if (server !== racks.seen && (server === null || flyToServer(s))) {
    racks.seen = server;
    opensAt.value = null;
    if (server === null && inView.peek() === held.focus && !atMachine(cam.goal, spotOf(held))) {
      flyToCase(s);
    }
  }
}
