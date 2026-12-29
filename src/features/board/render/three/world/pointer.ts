/* oxlint-disable import/max-dependencies -- what lies under the pointer is any thing of the world, each kind in its own module */
// What lies under the pointer (board3d.ts): the surface a zoom and a pan go at, the id a hover or a click finds, and a loose or seated plug
// within a thumb's reach.
import type { Vector3 } from 'three';
import { INERT_REGIONS } from '@/app/hover';
import { inView } from '@/app/machinesView';
import { caseOf, pcOf } from '@/app/pcId';
import { placeHand } from '@/app/placeHand';
import { snapshot } from '@/app/store';
import { idOf, pick, pickSurface } from '@/core/render/three/pick';
import { heapId } from '@/features/jobs/ui/nextKey';
import { onPlug } from '../plugnear';
import type * as plugnearTypes from '../plugnear';
import { besideHit } from './beside';
import type * as besideTypes from './beside';
import { TARGET_Z0 } from './consts';
import { ndc, roots } from './anchors';
import { standsOf } from './rackstand';
import { serverInView } from './serverview';
import type { Scope } from './world';
import type { At, Object3D } from './types';

/** What the player's hand takes hold of: the surface's point (null: nothing of the room is there, the view is out of the window), and whether it is the machine's or a rack's (`firm`). */
interface Hold {
  p: Vector3 | null;
  firm: boolean;
}

/**
 * The surface under a client point (world): a zoom, a pan and a turn go by it. The shut side panel is glass, and the plate that takes a click on it (`case.side`) is no
 * surface: the ray goes through it to the board, so they take hold of what is seen (at the plate's depth the board would move slower than the pointer, and a zoom would
 * stop at the glass).
 */
export const surfaceAt = (s: Scope, e: At): Hold => {
  const at = ndc(s, e),
    h = pickSurface(roots(s), s.stage.camera, { ...at, skip: (o) => idOf(o) === 'case.side' }),
    pc = besideHit(s.held, s.stage.camera, { ...at, before: h?.point ?? null });
  if (pc) {
    return { p: pc.p, firm: true };
  }
  if (!h || h.point.z < TARGET_Z0) {
    return { p: null, firm: false };
  }
  // (the machine and the server racks: the eye walks round them, and a zoom stops at their face)
  const { machine, racks } = s.held,
    solid = new Set<Object3D | undefined>([machine?.root, ...standsOf(racks).map(({ rack }) => rack.root)]);
  let o: Object3D | null = h.object;
  while (o && !solid.has(o)) {
    o = o.parent;
  }
  return { p: h.point, firm: o !== null };
};

/** The plugs of the machine in focus, as the screen has them. */
const plugsOf = (s: Scope): plugnearTypes.PlugView => ({
  machine: s.held.machine,
  cables: snapshot.peek()?.cables ?? [],
  camera: s.stage.camera,
  near: s.stage.near,
  canvas: s.stage.canvas,
  key: s.cam.revKey,
});

/** The cable a client point means when a press there may take it (`PlugFinder`, shared with Build my PC's stage). `top`: the id the ray meets. */
const cableAt = (s: Scope, e: At, top: string | null): string | null =>
  s.grip.plugs.cableAt(plugsOf(s), { x: e.clientX, y: e.clientY }, top);

/** The PC that is not in focus, when it is the nearest thing there. */
const overOther = ({ held, stage, ...s }: Scope, at: { nx: number; ny: number }): besideTypes.BesideHit | null => {
  // (its box first: most of the time the ray misses it)
  if (!besideHit(held, stage.camera, { ...at, before: null })) {
    return null;
  }
  const h = pickSurface(roots({ held, stage, ...s }), stage.camera, at);
  return besideHit(held, stage.camera, { ...at, before: h?.point ?? null });
};

/** Is `o` in the tree of `root`? */
function isUnder(o: Object3D, root: Object3D | undefined): boolean {
  let at: Object3D | null = o;
  while (at && at !== root) {
    at = at.parent;
  }
  return at !== null;
}

/** The id the ray meets: a block of a die, or a thing's; and whether it is of the PC in focus. */
function hitAt(
  { live, stage, held, ...s }: Scope,
  at: { nx: number; ny: number },
): { hit: string | null; pc: boolean } {
  const eye = [stage.camera, stage.H, { x: at.nx, y: at.ny }] as const,
    served = held.racks.life?.hitAt(...eye) ?? null,
    die = served ?? live.chips.hitAt(...eye),
    top = die === null ? pick(roots({ live, stage, held, ...s }), stage.camera, at) : null;
  return {
    hit: die ?? idOf(top),
    pc: served === null && (die !== null || (top !== null && isUnder(top, held.machine?.root))),
  };
}

const named = (id: string | null | undefined): id is string => id !== null && id !== undefined && id !== '';

/**
 * Does the view answer no pointer now? With a whole machine in the hand the room has places, and nothing else (`placehand.ts`). While the PC in view does not stand
 * yet, what shows is not what a command goes to.
 */
const nothingNamed = (s: Scope, server: boolean): boolean =>
  placeHand.peek() !== null || (!server && inView.peek() !== s.held.focus);

/** The id under a client point; `raw`: the backdrops too (the board, the case), which hover nothing but take a dropped plug; `grab`: a plug near it wins. */
export const idAt = (s: Scope, e: At, how: { raw?: boolean; grab?: boolean } = {}): string | null => {
  const { raw = false, grab = false } = how,
    { nx, ny } = ndc(s, e);
  const server = serverInView();
  if (nothingNamed(s, server !== null)) {
    return null;
  }
  const pcThere = overOther(s, { nx, ny });
  if (pcThere) {
    return pcThere.id;
  }
  const { hit, pc } = hitAt(s, { nx, ny });
  if (server && pc) {
    return raw ? null : caseOf(s.held.focus); // (its parts are not those of the server in view)
  }
  const at = s.held.machine ? s.held.machine.pickId(hit) : hit,
    // (the letter still brings the next key: the heap has no name but its own, and a press on it takes that key all the same)
    id = at === 'tray' ? heapId(snapshot.peek()) : at;
  // (not for a drop's raw id)
  const cable = grab && !raw && !server ? cableAt(s, e, id ?? null) : null;
  if (cable !== null) {
    return `cable.${cable}`;
  }
  return named(id) && (raw || !INERT_REGIONS.has(id)) ? id : null;
};

/** Is the client point on the seated plug of the cable `id` (`cable.atx`) itself: a drag from there pulls it (`onPlug`)? */
export const pullsAt = (s: Scope, e: At, id: string): boolean =>
  onPlug(plugsOf(s), id.slice('cable.'.length), {
    p: { x: e.clientX, y: e.clientY },
    top: idAt(s, e, { raw: true }),
  });

/** How long (ms) after a change of focus a second click still belongs to the one that made it. */
const SWAPPED_MS = 600;

/** Is this the second click on the other PC? The first one chose it, and the view is on its way there. */
export const chosePc = ({ held }: Scope, id: string | null): boolean =>
  pcOf(id) !== null || performance.now() - held.swapAt < SWAPPED_MS;
