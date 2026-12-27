// The machine's draggable cables (machine3d.ts): each rig kept with its group, built as it stands (seated, or loose at its rest pose), shown or
// kept back, and followed by the power lens (`runs`); and the key in the USB port.
import { disposeTree } from '@/core/render/three/geometry';
import { seeThrough, tag } from '@/core/render/three/pick';
import { portKey } from '@/features/room/render/three/room3d/portkey';
import { inFlowOrder } from '../power/runs';
import { cableOf } from './keep';
import type { BuiltRig, CableRig, CableRun, MachineParts, Snapshot } from './types';

export { holeIn, pieceOf } from './keep';

/** The key in the port as the snapshot has it. */
type PluggedKey = Pick<NonNullable<Snapshot['plugged']>, 'id' | 'type' | 'cls' | 'jobNo'>;

/** Put one draggable cable's rig in as it stands (`setCable`, less the stand-ins). False: no such cable. */
export function placeRig(m: MachineParts, kind: string, seated?: boolean): boolean {
  const rig = m.rigs.get(kind),
    b = m.built.get(kind);
  if (!rig || !b) {
    return false;
  }
  if (seated !== undefined) {
    b.seated = seated;
  }
  // (the cable built before, where nothing it is made of changed)
  const built = cableOf(m, rig, b.seated);
  for (const c of b.g.children.filter((x) => x.userData['rig'] === true && x !== built.group)) {
    b.g.remove(c);
    disposeTree(c);
  }
  built.group.visible = !m.unrun.has(kind);
  b.g.add(built.group);
  if (rig.inert === true || rig.still === true) {
    built.group.traverse(seeThrough);
  }
  // (the case's own lead is no run of the power lens: it carries no power)
  if (rig.inert !== true) {
    m.runs.set(kind, {
      id: kind,
      strands: inFlowOrder(built.strands, rig.power),
      r: rig.look.r,
      seated: built.seated,
      seat: rig.seat,
      held: false,
      fed: rig.power?.fed === true,
    });
    m.runsRev++;
  }
  m.unfade.get(kind)?.();
  m.unfade.delete(kind);
  if (b.seated && b.fade) {
    m.unfade.set(kind, b.fade());
  }
  return true;
}

/** Keep a draggable cable's rig and add its cable as it stands (seated, or loose at its rest pose). `fade`: its card fades it while it is in. */
export function addRig(m: MachineParts, rig: CableRig, { g, seated, fade }: BuiltRig): void {
  m.rigs.set(rig.id, rig);
  m.built.set(rig.id, { g, seated, fade });
  placeRig(m, rig.id);
}

/** Show a cable's rig, or keep it out of sight while the stage holds it back (`unrun`). */
export function showRig(m: MachineParts, id: string): void {
  const b = m.built.get(id);
  if (!b) {
    return;
  }
  for (const c of b.g.children) {
    if (c.userData['rig'] === true) {
      c.visible = !m.unrun.has(id);
    }
  }
}

/** The cables a hand holds now (the plug hides the built cable: the hand draws its own). The set is reused: read it at once. */
export function heldCables(m: MachineParts): ReadonlySet<string> {
  m.heldSet.clear();
  for (const [id, b] of m.built) {
    if (b.g.children.some((c) => c.userData['rig'] === true && !c.visible)) {
      m.heldSet.add(id);
    }
  }
  return m.heldSet;
}

/** The cables that carry power, as the power lens follows them, with whether a hand holds each (`Machine3D.cableRuns`). */
export function cableRuns(m: MachineParts): CableRun[] {
  const held = heldCables(m),
    out: CableRun[] = [];
  for (const r of m.runs.values()) {
    out.push({ ...r, held: held.has(r.id) });
  }
  return out;
}

/** The key in the USB port (`plugged`), or none: only the key is built again. It is the heap's own model (`portKey`). */
export function setKey(m: MachineParts, plugged: PluggedKey | null): void {
  if (m.key?.id === plugged?.id) {
    return;
  }
  if (m.key) {
    m.wires.remove(m.key.g);
    disposeTree(m.key.g);
    m.key = null;
  }
  if (!plugged) {
    return;
  }
  const live = portKey(plugged),
    g = tag(live.g, `key:${plugged.id}`);
  m.wires.add(g);
  m.key = { id: plugged.id, g, live };
}

/** Show the key in the port, but not while the room still carries it there (`inAir`, `keyInAir`). */
export function showKey(m: MachineParts, inAir: number | null): void {
  if (m.key) {
    m.key.g.visible = m.key.id !== inAir;
  }
}
