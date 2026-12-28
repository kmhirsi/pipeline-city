// The cables kept over a rebuild of them (`cablesSteps`, cables.ts): a part that comes or goes touches a few cables, and only those are made
// again. The others move into the new groups as they were built: the same sleeves, plugs and holes, nothing made, merged or sent to the
// graphics card again.
import { Group } from 'three';
import { rigBuild, rigStrands, withPlug } from '../cablerig3d';
import { grommet } from '../wires3d';
import { bury } from './bury';
import type { CableRig, CableRun, MachineParts, Object3D, RectLike, RopeEnd } from './types';

type BuiltCable = ReturnType<typeof rigBuild>;

/** A draggable cable as built: what its model was made from, and the cable. */
interface Hung {
  from: string;
  cable: BuiltCable;
}

/** What a piece of the cables has at least: its model (a hole in the tray, a drive's cables, a plug that never moves). */
interface Model {
  root: Object3D;
  /** Where a plug's wires leave it. */
  strands?: readonly RopeEnd[];
}

/** A piece as built: what it was made from, what the build gave, and the runs of the power lens it wrote down. */
interface Piece {
  from: string;
  made: Model;
  runs: [string, CableRun][];
}

interface Kept {
  hung: Map<string, Hung>;
  pieces: Map<string, Piece>;
  /** The pieces asked for since `keepStart`, and all that stands as it was built before that. */
  asked: Set<string>;
  same: Object3D[];
}

/** The machine whose cables they are: only who it is. */
type Machine = object;

const all = new WeakMap<Machine, Kept>();

/** The cables of the next patch, built before it (`ahead.ts`): `base` has them stand meanwhile, and takes these when it asks for the same. */
interface Ahead {
  base: MachineParts;
  hung: Map<string, Hung>;
  pieces: Map<string, Piece>;
}

/** By machine: what is built ahead for it; and by the copy it is built on. */
const ahead = new WeakMap<Machine, Ahead>(),
  building = new WeakMap<Machine, Ahead>();

/** The cables that `next`, the copy of `m`, asks for from now on are the next patch's: `m` keeps its own. */
export function aheadStart(m: MachineParts, next: MachineParts): void {
  const a: Ahead = { base: m, hung: new Map(), pieces: new Map() };
  ahead.set(m, a);
  building.set(next, a);
}

export function aheadEnd(next: MachineParts): void {
  building.delete(next);
}

/** The models of the cables built ahead for `m`. */
export const aheadOf = (m: MachineParts): Object3D[] => {
  const a = ahead.get(m);
  return a
    ? [...[...a.hung.values()].map((h) => h.cable.group), ...[...a.pieces.values()].map((p) => p.made.root)]
    : [];
};

/** What the patch did not take goes. */
export function dropAhead(m: MachineParts): void {
  for (const o of aheadOf(m)) {
    bury(m, o);
  }
  ahead.delete(m);
}

function keptOf(m: Machine): Kept {
  const k = all.get(m) ?? { hung: new Map(), pieces: new Map(), asked: new Set(), same: [] };
  all.set(m, k);
  return k;
}

/** What a rig's model and its strands' looks are made from: all it says but the words and the boxes it hangs round (its strands show those). */
const fromOf = (rig: CableRig, seated: boolean, plug: string | undefined): string =>
  JSON.stringify({ ...rig, name: null, target: null, env: null, seated, plug });

/**
 * The cable of `rig` as it stands (`rigBuild`). The one built before, when it was made from the same and still hangs the same: then its group is the
 * same object, which the caller takes out of its old place.
 */
export function cableOf(m: MachineParts, rig: CableRig, seated: boolean): BuiltCable {
  const own = building.get(m),
    { hung, same } = keptOf(own?.base ?? m),
    rest = m.rest.get(rig.id),
    // (a loose plug keeps the model of the socket it was last made for: `withPlug`)
    port = seated ? undefined : rest?.port,
    from = fromOf(rig, seated, port);
  const hangsAs = (had: Hung | undefined): had is Hung => {
    if (had?.from !== from) {
      return false;
    }
    const { strands, pose, exits } = had.cable,
      now = rigStrands(withPlug(rig, port), { exits, seated, rest, box: had.cable.box });
    return JSON.stringify([now.strands, now.pose]) === JSON.stringify([strands, pose]);
  };
  const had = hung.get(rig.id);
  if (hangsAs(had)) {
    if (own) {
      return { ...had.cable, group: new Group() }; // (the machine's own stays where it shows)
    }
    same.push(had.cable.group);
    return had.cable;
  }
  const made = own ?? ahead.get(m),
    next = made?.hung.get(rig.id);
  if (hangsAs(next)) {
    if (!own) {
      made?.hung.delete(rig.id);
      hung.set(rig.id, next);
    }
    return next.cable;
  }
  const cable = rigBuild(rig, seated, rest);
  (own ? own.hung : hung).set(rig.id, { from, cable });
  return cable;
}

/** The piece `id` of the cables: the one built before when `from` (what it is made from) is the same, else what `make` gives. */
export function pieceOf(m: MachineParts, { id, from }: { id: string; from: unknown }, make: () => Model): Model {
  const own = building.get(m),
    { pieces, asked, same } = keptOf(own?.base ?? m),
    key = JSON.stringify(from),
    had = pieces.get(id),
    made = own ?? ahead.get(m),
    next = made?.pieces.get(id);
  const give = (p: Piece): Model => {
    for (const [k, run] of p.runs) {
      m.runs.set(k, run);
    }
    return p.made;
  };
  if (own) {
    if (had?.from === key) {
      return { ...give(had), root: new Group() }; // (the machine's own stays where it shows)
    }
  } else {
    asked.add(id);
    if (had?.from === key) {
      same.push(had.made.root);
      return give(had);
    }
  }
  if (next?.from === key) {
    if (!own) {
      made?.pieces.delete(id);
      pieces.set(id, next);
    }
    return give(next);
  }
  const before = new Set(m.runs.keys()),
    model = make();
  (own ? own.pieces : pieces).set(id, {
    from: key,
    made: model,
    runs: [...m.runs].filter(([k]) => !before.has(k)),
  });
  return model;
}

/** The hole of a cable in the tray (`grommet`), in the case's own finish. */
export const holeIn = (m: MachineParts, slot: RectLike): Object3D =>
  pieceOf(m, { id: `hole ${slot.x} ${slot.y}`, from: [slot, m.grommets] }, () => ({
    root: grommet(slot, m.grommets),
  })).root;

/** The machine stands elsewhere: no cable is as it was. */
export const forgetCables = (m: MachineParts): void => {
  all.delete(m);
};

/** All the cables are about to be asked for again. */
export function keepStart(m: MachineParts): void {
  const k = keptOf(m);
  k.asked.clear();
  k.same = [];
}

/** The cables stand: forgets what none of them asked for. Gives what stands as it was built before. */
export function keepEnd(m: MachineParts): Object3D[] {
  const k = keptOf(m),
    { same } = k;
  for (const id of k.pieces.keys()) {
    if (!k.asked.has(id)) {
      k.pieces.delete(id);
    }
  }
  for (const id of k.hung.keys()) {
    if (!m.rigs.has(id)) {
      k.hung.delete(id);
    }
  }
  k.same = [];
  dropAhead(m);
  return same;
}
