// The machine follows the snapshot (rebuild.ts), as Build my PC's stage does it (`buildstage/rebuild.ts`): the parts that go play their way out
// first (`partplay.ts`); then a patch brings the machine in line (`Machine3D.patch`: a stick, a drive, a card, the CPU or an air cooler more or
// less builds no new machine), or a new machine is built, whose programs link while the old one shows; the parts that came then play their way in.
import type { Object3D } from 'three';
import { linked, startPrograms, startShadowPrograms } from '@/core/render/three/compile';
import type * as compileTypes from '@/core/render/three/compile';
import type { Room3D } from '@/features/room/render/three/room3d';
import { Machine3D } from '../machine3d';
import { whileHidden } from '../whileHidden';
import { cheap, install, uncheap } from './build';
import type * as buildTypes from './build';
import { arrive, boardOf, callOff, changeOf, few, landed, leave, moving, stepMoves } from './partplay';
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
  const m = new Machine3D(s, room.geo, { q: stage.bakes, chips: live.chips });
  m.setLights(room.liveLights); // (the RGB's lights by the lamp cap, before its programs link)
  if (!held.machine || !held.warmed) {
    put(c, m, null);
    return;
  }
  // its programs link while the old machine shows (hidden meanwhile, the old one's lights do not count twice); the see-through ones of every
  // part too when its new parts play their way in (they fade), as Build my PC's machine links them
  cheap(c, m.root);
  const { renderer, camera, scene } = stage;
  const programs = whileHidden(held.machine.root, () => [
    ...startPrograms(renderer, m.root, { cam: camera, scene, fades: play ? [m.root] : m.fades }),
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
 * The programs the shown machine draws with start to link (what a patch built, as a new machine's do), and the see-through ones of `objs`, the
 * parts about to move (they fade: `PartFade`). The machine is out of the scene for it, so its lights do not count twice.
 */
function links(c: Core, m: Machine3D, objs: readonly Object3D[]): Program[] {
  const { renderer, camera, scene } = c.stage;
  scene.remove(m.root);
  const programs = [
    ...startPrograms(renderer, m.root, { cam: camera, scene, fades: [...m.fades, ...objs] }),
    ...startShadowPrograms(renderer, scene, { cam: camera, root: m.root }),
  ];
  scene.add(m.root);
  return programs;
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

/**
 * The machine follows the snapshot `to.s`, whose key `mk` is not the shown machine's. While the parts that go still play their way out the
 * machine stands as it is and keeps its key: the frame asks again when they are out (`stepMoves`).
 */
export function followMachine(c: Core, to: To, mk: string): void {
  const { held } = c,
    { s, room } = to,
    mv = held.moves,
    m = held.machine;
  // the first machine, a new room or new graphics (not drawn yet), the dev preview, another detail: a new machine, with no motion
  if (!s || !m || !held.warmed || held.preview || !sameDetail(mk, held.machKey)) {
    held.machKey = mk;
    newMachine(c, to, null);
    return;
  }
  const change = changeOf(m.devs, s.devices),
    link = (objs: readonly Object3D[]): Program[] => links(c, m, objs);
  if (!held.next && leave(mv, m, { key: mk, change, board: boardOf(m.devs, s), link })) {
    return;
  }
  held.machKey = mk;
  const play = { change, board: boardOf(s.devices, s) };
  if (!held.next && patched(c, m, { s, room })) {
    // (a patch with no part to play in, many parts at once, shows at once: its new programs link at the next draw)
    arrive(mv, m, { ...play, link });
  } else {
    // (many parts at once play no motion, as a game that starts or a save loaded: the new machine links no see-through program for them)
    newMachine(c, to, few(change) ? play : null);
  }
}

/** One frame of the parts that move (`stepMoves`). True, once: the parts on their way out are all out, and the machine is to follow the snapshot now. */
export const stepParts = (c: Core, dt: number): boolean => stepMoves(c.held.moves, dt);

/** Does a part of the machine move now, or wait its turn to? */
export const partsMove = (c: Core): boolean => moving(c.held.moves);

/** The snapshot is the shown machine's own: parts on their way out stand at their seat again (the change was undone), and the cables that moved hang again. */
export function keepMachine(c: Core, s: NonNullable<Snap>, room: Room3D): void {
  const { held } = c;
  callOff(held.moves);
  (held.next?.m ?? held.machine)?.syncCables(s, room.geo);
}
