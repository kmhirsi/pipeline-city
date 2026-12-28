/* oxlint-disable import/max-dependencies -- it puts the machine, its patch, its links and its parts' motions together */
// The machine follows the snapshot (rebuild.ts), as Build my PC's stage does it (`buildstage/rebuild.ts`): the parts that go play their way out
// first (`partplay.ts`); then a patch brings the machine in line (`Machine3D.patch`: a stick, a drive, a card, the CPU or an air cooler more or
// less builds no new machine), or a new machine is built, whose programs link while the old one shows; the parts that came then play their way in.
import type { Object3D } from 'three';
import { linked, startPrograms, startShadowPrograms } from '@/core/render/three/compile';
import type * as compileTypes from '@/core/render/three/compile';
import type { Room3D } from '@/features/room/render/three/room3d';
import { Machine3D, machineKey } from '../machine3d';
import { whileHidden } from '../whileHidden';
import { aheadMade, dropAhead, startAhead, stepAhead } from './ahead';
import { cheap, install, uncheap } from './build';
import type * as buildTypes from './build';
import { boardOf, changeOf, few, hosesCome } from './change';
import { arrive, callOff, landed, leave, moving, stepMoves } from './partplay';
import { changePrograms, leavePrograms } from './links';
import { spotFor } from './places';
import type { Core } from './world';

type Snap = ReturnType<typeof buildTypes.current>;
type Program = compileTypes.Program;

/** The snapshot the machine follows, and the room it stands in. */
interface To {
  s: Snap;
  room: Room3D;
}

/** What a new machine's parts play their way in by: the change it shows and the board as it stands then (`partplay.ts`). None: it shows at once. */
type Play = Parameters<typeof arrive>[2] | null;

/** `m` in the machine's place, its new parts on their way in (`play`). */
function put(c: Core, m: Machine3D, play: Play): void {
  const mv = c.held.moves;
  mv.next = play ? { m, ...play } : null;
  landed(mv, m);
  install(c, m);
}

/** A new machine for the snapshot `s`: in at once on the first picture, else its programs link while the old machine shows. */
function newMachine(c: Core, { s, room }: To, play: Play): void {
  const { held, stage, live } = c;
  // a machine that still links is out of date
  if (held.next) {
    uncheap(c, held.next.m.root);
  }
  held.next?.m.dispose();
  held.next = null;
  const { made } = held;
  held.made = null;
  const m =
    made?.key === machineKey(s)
      ? made.m
      : new Machine3D(s, room.geo, { q: stage.bakes, chips: live.chips, spot: spotFor(held, held.focus) });
  m.setLights(room.liveLights); // (the RGB's lights by the lamp cap, before its programs link)
  if (!held.machine || !held.warmed) {
    put(c, m, null);
    return;
  }
  // its programs link while the old machine shows (hidden meanwhile, the old one's lights do not count twice); the see-through ones of every
  // part too when its new parts play their way in (they fade), as Build my PC's machine links them
  if (play && hosesCome(play.change, play.board)) {
    m.loop?.ready(); // (the live hoses join it, so their programs link too)
  }
  cheap(c, m.root);
  const { renderer, camera, scene } = stage;
  const programs = whileHidden(held.machine.root, () => [
    ...startPrograms(renderer, m.root, { cam: camera, scene, fades: play ? [m.root] : m.fades, parts: play !== null }),
    ...startShadowPrograms(renderer, scene, { cam: camera, root: m.root }),
  ]);
  if (linked(programs)) {
    put(c, m, play);
  } else {
    held.next = { m, programs };
    held.moves.next = play ? { m, ...play } : null;
  }
}

/**
 * The programs of what a patch built start to link (as a new machine's do), and the see-through ones of `objs`, the parts about to move
 * (`changePrograms`).
 */
function links(c: Core, m: Machine3D, objs: readonly Object3D[]): Program[] {
  // (the live hoses that are about to move joined the machine just now)
  c.held.cheaps.get(m.root)?.sync();
  return changePrograms(c.stage, m, objs);
}

/** The see-through programs of `objs`, the parts about to leave: started in the frames to come (`stepParts`), and their motion waits for them. */
function linksOut(c: Core, m: Machine3D, objs: readonly Object3D[]): Program[] {
  const { held, stage } = c;
  held.cheaps.get(m.root)?.sync();
  const out = leavePrograms(stage, objs);
  held.starting = out?.run ?? null;
  return out?.wait ?? links(c, m, objs);
}

/** What a frame gives to the programs of the parts about to leave (ms). */
const LINKING = 4;

/** One frame of them. */
function stepLinks({ held }: Core): void {
  const end = performance.now() + LINKING;
  while (held.starting && performance.now() < end) {
    if (held.starting.next().done === true) {
      held.starting = null;
    }
  }
}

/** The shown machine patched for the snapshot (`Machine3D.patch`). False: the change is more than a patch makes, and nothing changed. */
function patched(c: Core, m: Machine3D, { s, room }: { s: NonNullable<Snap>; room: Room3D }): boolean {
  if (!m.patch(s, room.geo)) {
    return false;
  }
  m.setLights(room.liveLights);
  c.held.cheaps.get(m.root)?.sync();
  return true;
}

/** Are both keys (`machineKey`) of the same detail (a key at Low ends in `low`)? A change of detail builds every part again. */
const sameDetail = (a: string, b: string): boolean => a.endsWith('|low') === b.endsWith('|low');

/** The focus has just come to this PC: a patch shows what changed on it meanwhile. */
const freshPatch = (c: Core, m: Machine3D, to: { s: NonNullable<Snap>; room: Room3D }): boolean =>
  c.held.fresh && patched(c, m, to);

/** Does the change show with no motion: the focus has just come to this PC, a new room or new graphics (not drawn yet), the dev preview, another detail? */
const atOnce = ({ held }: Core, mk: string): boolean =>
  held.fresh || !held.warmed || held.preview !== null || !sameDetail(mk, held.machKey);

/**
 * The machine follows the snapshot `to.s`, whose key `mk` is not the shown machine's. While the parts that go still play their way out the
 * machine stands as it is and keeps its key: the frame asks again when they are out (`stepMoves`).
 */
export function followMachine(c: Core, to: To, mk: string): void {
  const { held } = c,
    { s, room } = to,
    mv = held.moves,
    m = held.machine;
  if (!s || !m || atOnce(c, mk)) {
    dropAhead(c);
    held.machKey = mk;
    if (!s || !m || !freshPatch(c, m, { s, room })) {
      newMachine(c, to, null);
    }
    return;
  }
  const change = changeOf(m.devs, s.devices),
    link = (objs: readonly Object3D[]): Program[] => links(c, m, objs),
    // (many parts at once show at once: nothing to wait for)
    ahead = !held.next && few(change) ? startAhead(c, m, { key: mk, s }) : null;
  // (the parts that go are out, and stay out of sight until what follows is made)
  if (ahead && mv.outKey === mk && !moving(mv) && !aheadMade(ahead)) {
    return;
  }
  if (
    !held.next &&
    leave(mv, m, { key: mk, change, board: boardOf(m.devs, s), link: (objs) => linksOut(c, m, objs) })
  ) {
    return;
  }
  if (ahead && !aheadMade(ahead)) {
    return;
  }
  held.starting = null;
  held.machKey = mk;
  const play = { change, board: boardOf(s.devices, s) };
  const fits = !held.next && patched(c, m, { s, room });
  held.ahead = null; // (the patch took it)
  if (fits) {
    // (a patch with no part to play in, many parts at once, shows at once: its new programs link at the next draw)
    arrive(mv, m, { ...play, link });
  } else {
    // (many parts at once play no motion, as a game that starts or a save loaded: the new machine links no see-through program for them)
    newMachine(c, to, few(change) ? play : null);
  }
}

/**
 * One frame of the parts that move (`stepMoves`), and of what the machine becomes after them (`stepAhead`). True, once: the parts on their way out are
 * all out, or what the machine waited for is made, and it is to follow the snapshot now.
 */
export function stepParts(c: Core, dt: number): boolean {
  stepLinks(c);
  const out = stepMoves(c.held.moves, dt),
    made = stepAhead(c, moving(c.held.moves));
  return out || made;
}

/** Does a part of the machine move now, or wait its turn to, or for the machine to follow the snapshot? */
export const partsMove = (c: Core): boolean => moving(c.held.moves) || Boolean(c.held.ahead?.run);

/** The snapshot is the shown machine's own: parts on their way out stand at their seat again (the change was undone), and the cables that moved hang again. */
export function keepMachine(c: Core, s: NonNullable<Snap>, room: Room3D): void {
  const { held } = c;
  callOff(held.moves);
  dropAhead(c);
  (held.next?.m ?? held.machine)?.syncCables(s, room.geo);
}
