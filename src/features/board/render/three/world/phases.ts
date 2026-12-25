// The two phases of a change in the game (`partplay.ts`): the way out of the parts that go, and the way in of the parts that came, each with a
// power supply's shroud cover, the cables of the parts and a liquid loop's hoses (`partsteps.ts` puts the steps in order).
import type { Object3D } from 'three';
import { findById } from '@/core/render/three/pick';
import type * as compileTypes from '@/core/render/three/compile';
import type { Board } from '@/features/board/sim/board';
import { cablesLost } from '@/features/board/sim/cables';
import type { LoopHoses } from '../cooler3d';
import { coverOf, coverOff, endMotion, motionOf, partObject, readySocket, startMotion } from '../partmotion';
import type * as partmotionTypes from '../partmotion';
import { few, hosesCome, hosesGo, movesIn, movesOut } from './change';
import type * as changeTypes from './change';
import { partSteps } from './partsteps';
import type * as partstepsTypes from './partsteps';

type Change = changeTypes.Change;
type On = partstepsTypes.On;
type PartAnim = partmotionTypes.PartAnim;

/** The machine the parts move on, as their motions need it (`Machine3D`): its root, and its hold of full detail on what moves. */
export interface Host {
  readonly root: Object3D;
  holdDetail: (held: readonly Object3D[]) => void;
  /** The loop's hoses (`Machine3D.loop`): they come off before the parts they join go, and go on after the parts are in. */
  readonly loop?: Pick<LoopHoses, 'root' | 'pose' | 'live' | 'stand' | 'ready' | 'objs'> | null;
  /** The machine's cables, as the plug hand takes them (`Machine3D`: a cable's rig, and its hold out of sight). */
  rig?: (id: string) => unknown;
  readonly built?: ReadonlyMap<string, { seated: boolean }>;
  holdBack?: (ids: Iterable<string>) => void;
  letRun?: (ids: Iterable<string>) => void;
  /** False while the side panel is still in a part's way (`Machine3D.doorClear`): the next motion waits, as a step of a Build my PC job does (`door`). */
  readonly doorClear?: boolean;
}

/** One motion that waits its turn: what starts it. */
export type Step = partstepsTypes.Step;

/** A phase's motions in turn, the objects they move (held in full detail meanwhile), and the programs its first motion waits for (`Link`). */
export interface Phase {
  steps: Step[];
  objs: Object3D[];
  wait?: compileTypes.Program[] | null;
}

/** A power supply's shroud cover, when a supply is among the parts. */
const coverWith = (m: Host, devs: Change['gone']): Object3D | null =>
  devs.some((d) => d.kind === 'psu') ? coverOf(m.root, 'psu') : null;

/** The hoses of the machine, when they move (`go`): the live ones stand ready, out of sight. */
function hosesOf(m: Host, go: boolean): Host['loop'] {
  if (!go || !m.loop) {
    return null;
  }
  m.loop.ready();
  return m.loop;
}

/** The way out (`partSteps`): the loop's hoses, the parts' cables, a power supply's shroud cover, the parts. */
export function outPhase(m: Host, change: Change, on: On): Phase {
  const o = coverWith(m, change.gone),
    step = (): PartAnim => startMotion(m.root, o ? [o] : [], { kind: 'shroud', dir: 'out' });
  return partSteps(m.root, movesOut(change), {
    dir: 'out',
    ...on,
    cover: o && { o, step },
    hoses: hosesOf(m, hosesGo(change, on.board)),
  });
}

/**
 * A power supply's shroud cover round its way in. It comes off first, as a player takes it off; it is off already when an old supply just came out
 * (the machine built it again at its place: it is held off, out of sight). It goes back on after the supply, and after a supply that only went.
 */
function coverIn(m: Host, { gone, came }: Change): partstepsTypes.Cover | null {
  const o = coverWith(m, [...gone, ...came]);
  if (!o) {
    return null;
  }
  const comes = came.some((d) => d.kind === 'psu'),
    back = comes && gone.some((d) => d.kind === 'psu') ? coverOff(o) : null;
  let off: PartAnim | null = null;
  const first = (): PartAnim => {
    off = startMotion(m.root, [o], { kind: 'shroud', dir: 'out' });
    return off;
  };
  const step = (): PartAnim => {
    back?.();
    if (off) {
      endMotion(off, true);
    }
    return startMotion(m.root, [o], { kind: 'shroud', dir: 'in' });
  };
  return comes && !back ? { o, step, first } : { o, step };
}

/**
 * The way in: the parts stand hidden until their turn, their sockets ready for them (the latches open); a power supply's shroud cover is off
 * while it goes in (`coverIn`), and back on before its cables run out. The loop's hoses go on after the parts.
 */
export function inPhase(m: Host, change: Change, on: On): Phase {
  const cover = coverIn(m, change);
  const { steps, objs } = partSteps(m.root, movesIn(change), {
    dir: 'in',
    ...on,
    cover,
    hoses: hosesOf(m, hosesCome(change, on.board)),
  });
  for (const x of objs.filter((y) => y !== cover?.o)) {
    x.visible = false;
  }
  for (const d of steps.length > 0 ? change.came : []) {
    readySocket(m.root, motionOf(d.kind, d.slot, on.board), d.slot);
  }
  return { steps, objs };
}

/** What a way out moves on the machine for a change: the parts, a supply's shroud cover and the cables that go with the parts. */
function movedBy(m: Host, change: Change, board: Board): Set<Object3D | null> {
  const devs = movesOut(change);
  return new Set([
    coverWith(m, change.gone),
    ...devs.map((d) => partObject(m.root, d.id, d.kind)),
    ...devs.flatMap((d) => cablesLost(board, d.id).map((id) => findById(m.root, `cable.${id}`))),
  ]);
}

/**
 * The way out has ended (`cut`: its motions): the parts taken aside (`Change.aside`) are at their seat again, still out of sight. Their motion in
 * reads the seat from where they stand, and a way out ends off it.
 */
export function seatAside(m: Host, cut: readonly PartAnim[], { change: { aside = [] } }: { change: Change }): void {
  const back = new Set(aside.map((d) => partObject(m.root, d.id, d.kind)));
  for (const a of cut.filter((x) => x.objs.some((y) => back.has(y.o)))) {
    endMotion(a, true);
    for (const x of a.objs) {
      x.o.visible = false;
    }
  }
}

/**
 * A new snapshot cut a way out short (`cut`: its motions, ended or not): what the new change does not take out stands at its seat again. The rest
 * stays out.
 */
export function putBack(m: Host, cut: readonly PartAnim[], { change, board }: { change: Change; board: Board }): void {
  if (cut.length === 0) {
    return;
  }
  const plays = few(change),
    goes = plays ? movedBy(m, change, board) : new Set<Object3D | null>(),
    hosesStay = !plays || !hosesGo(change, board);
  for (const a of cut) {
    if (a.kind === 'hoses' ? hosesStay : a.objs.some((x) => !goes.has(x.o))) {
      endMotion(a, true);
    }
  }
}
