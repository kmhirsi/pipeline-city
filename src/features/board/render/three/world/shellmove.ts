// A new board or a new case in the game (rebuild.ts). The machine is built again as a whole, beside the one that stands (`shellbuild.ts`); once it is
// ready the move plays, with Build my PC's motions (`buildmotion.ts`: 'board', 'case') on the game's own queue (`partplay.ts`). A new board: the
// cables fade, the board lifts out with its parts through the open side panel, and the new one comes down. A new case (and a board that brings
// one): the panel shuts, and the machine goes and comes as one piece.
import type { Object3D } from 'three';
import type { Snapshot } from '@/worker/protocol';
import { motionFor, motionSeconds } from '../buildmotion';
import { doorAt } from '../casedoor';
import type { Machine3D } from '../machine3d';
import { startMotion } from '../partmotion';
import type * as partmotionTypes from '../partmotion';
import { PartFade } from '../partfade';
import { begin, finish, moving } from './partplay';
import type * as partplayTypes from './partplay';
import { buildAside, buildReady, dropBuild, movesOf } from './shellbuild';
import type * as shellbuildTypes from './shellbuild';
import type { Core } from './world';

export type ShellBuild = shellbuildTypes.ShellBuild;
type Dir = partmotionTypes.Dir;
type PartAnim = partmotionTypes.PartAnim;

/** A move of the shell: the machine it plays on, as the queue reads it, and whether the case goes too. */
export interface ShellMove {
  host: partplayTypes.Host;
  whole: boolean;
}

/** A move's way, out or in, of the whole machine or of the board. */
interface Way {
  whole: boolean;
  dir: Dir;
}

/** How a queue names the snapshot a shell leaves for (`Moves.outKey`): no machine's key starts so. */
const SHELL = 'shell|';
/** The cables fade in this time (s) as the board's screws are undone, and come back as they are done up. */
const CABLES_S = 0.35;

/** Does a move of the shell play now? A part's move that cut it short has a host of its own. */
export const shellPlays = ({ held }: Core): boolean => held.shell !== null && held.moves.on === held.shell.host;

/** Does the machine move as one piece now? Its side panel stands shut meanwhile. */
export const shellShut = (c: Core): boolean => shellPlays(c) && c.held.shell?.whole === true;

/** The machine as the queue reads it: the panel is out of the way open for a board, and shut for the case that lifts with it. */
const hostOf = (m: Machine3D, whole: boolean): partplayTypes.Host => ({
  root: m.root,
  holdDetail: (objs) => {
    m.holdDetail(objs);
  },
  get doorClear(): boolean {
    return whole ? doorAt(m.doorT, 0, false) : m.doorClear;
  },
});

/** The board's motion, with the cables that fade before it lifts and after it is down. */
function withCables(a: PartAnim, wires: Object3D, seconds: number): PartAnim {
  const fade = new PartFade([wires]),
    set = (): void => {
      fade.set((a.dir === 'out' ? CABLES_S - a.t : a.t - (seconds - CABLES_S)) / CABLES_S);
    };
  wires.visible = true;
  set();
  a.drive = set;
  a.end = (shown): void => {
    wires.visible = shown;
    fade.end();
  };
  return a;
}

/** The motion of the shell's pieces `objs` one way. */
function motion(m: Machine3D, objs: readonly Object3D[], { whole, dir }: Way): PartAnim {
  const kind = whole ? 'case' : 'board';
  for (const o of objs) {
    o.visible = true;
  }
  const a = startMotion(m.root, objs, { kind, dir });
  return whole ? a : withCables(a, m.wires, motionSeconds(motionFor(kind)));
}

/** Starts the shell's move on the shown machine: its programs have linked (`shellbuild.ts`). On its way in it stands out of sight until it starts. */
function start(c: Core, m: Machine3D, way: Way): void {
  const { held } = c,
    host = hostOf(m, way.whole),
    // (a piece out of sight stays so)
    moved = movesOf(m, way.whole).filter((o) => o.visible),
    objs = way.whole ? moved : [...moved, m.wires];
  held.shell = { host, whole: way.whole };
  for (const o of way.dir === 'in' ? objs : []) {
    o.visible = false;
  }
  begin(held.moves, host, { steps: [() => motion(m, moved, way)], objs });
}

/**
 * No part came, whatever the sockets: the board carries its parts over, less the fans that do not fit the new case's mounts. A part that came is
 * a save loaded or a new game, and shows at once.
 */
function sameParts(m: Machine3D, s: Snapshot): boolean {
  const had = m.devs.map((d) => d.spec);
  return s.devices.every((d) => {
    const i = had.indexOf(d.spec);
    return i !== -1 && had.splice(i, 1).length === 1;
  });
}

/** Do the two room keys (`roomAt`: board, case, detail) differ by a tier alone? */
function swapOf(was: string, is: string): { whole: boolean } | null {
  const [, caseWas, detailWas] = was.split('|'),
    [, caseIs, detailIs] = is.split('|');
  return detailWas === detailIs ? { whole: caseWas !== caseIs } : null;
}

/** What follows a shell that is out: what was built for its place (null: the build failed, and the change is built now), and whether the case goes too. Null: no way in plays. */
export type Shell = { build: ShellBuild | null; whole: boolean } | null;

const isLeaving = ({ held }: Core): boolean => held.moves.outKey.startsWith(SHELL);

/** The machine that the change to `key` plays on. Null: it shows at once. */
function leaver({ held }: Core, s: Snapshot, key: string): Machine3D | null {
  const { machine: m, moves, build } = held;
  // (a load and a new game go through no game at all: `inGame` is false for their first snapshot)
  if (!m || !held.warmed || !held.inGame || held.preview || m.shown !== 'machine' || !swapOf(held.at?.key ?? '', key)) {
    return null;
  }
  // (a part fitted while the new machine is built is in the next build)
  return build || moves.outKey.startsWith(SHELL) || sameParts(m, s) ? m : null;
}

/** The old shell's way out starts. */
function leaves(c: Core, m: Machine3D, b: ShellBuild): void {
  finish(c.held.moves);
  c.held.moves.outKey = SHELL + b.key;
  start(c, m, { whole: b.whole, dir: 'out' });
}

/**
 * The room is to stand for the key `key`. 'wait': the new board or machine is built beside the old one, which then plays its way out (the frame
 * asks again when it is ready, and when the old one is out: `movesStep`). A `Shell`: the change is made now, and plays its way in
 * (`shellArrives`). Null: no swap, or one that shows at once.
 */
export function shellLeaves(c: Core, s: Snapshot | null, key: string): Shell | 'wait' {
  const { held } = c,
    m = s && key !== held.at?.key ? leaver(c, s, key) : null;
  if (!s || !m) {
    dropBuild(c);
    return null;
  }
  const b = buildAside(c, s, key),
    leaving = isLeaving(c);
  if ((leaving && moving(held.moves)) || !buildReady(b) || held.next) {
    return 'wait';
  }
  if (b.state === 'failed') {
    dropBuild(c);
  }
  if (leaving) {
    return { build: held.build, whole: held.shell?.whole === true || b.whole };
  }
  if (!held.build) {
    return null;
  }
  leaves(c, m, b);
  return 'wait';
}

/** Is the new board or case ready for its next step, with the old one at its seat or out? The snapshot is then followed again. */
export const shellAsks = (c: Core): boolean => buildReady(c.held.build) && !(isLeaving(c) && moving(c.held.moves));

/** The new machine's way in. */
export function shellArrives(c: Core, { whole }: NonNullable<Shell>): void {
  const m = c.held.machine;
  if (m) {
    start(c, m, { whole, dir: 'in' });
  }
}
