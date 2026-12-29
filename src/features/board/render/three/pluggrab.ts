// Taking hold of a cable's plug (plughand3d.ts): its strands become live ropes of their seated lengths, drawn by the hand.
import { Vector3 } from 'three';
import { must } from '@/core/render/must';
import { Rope, lengthOf } from '@/core/render/three/rope';
import type * as ropeTypes from '@/core/render/three/rope';
import { asTheyAre, exitAt, freedom, pivotOf, resample, spineEnv, withPlug } from './cablerig3d';
import type * as cablerig3dTypes from './cablerig3d';
import { cableMesh, finish, ghosted, hideHeld, isPlugged, lying, seatedPose } from './plughandcore';
import type * as handTypes from './plughandtypes';
import { endReel } from './plugreel';

type PlugModel = ReturnType<cablerig3dTypes.CableRig['model']>;

/** How the cable stands as the hand takes it: its strands' lengths and shapes, the plug's pose, and the phase it starts in. */
interface Taken {
  lengths: number[];
  strands: ropeTypes.V3[][];
  pose: cablerig3dTypes.Pose;
  phase: handTypes.Phase;
}

/** The live ropes of a held cable, one a strand, started as the strands lie now. */
function liveRopes(rig: cablerig3dTypes.CableRig, exits: ropeTypes.RopeEnd[], taken: Taken): Rope[] {
  const ropeOf = (a: ropeTypes.RopeEnd, i: number): Rope => {
    const exit = must(exits[i], 'strand exit'),
      strand = must(taken.strands[i], 'strand');
    const spec = {
      a,
      b: exitAt(exit, rig.seat, taken.pose),
      length: must(taken.lengths[i], 'strand length'),
      r: rig.look.r,
      stiff: rig.stiff,
      n: rig.n,
      lead: rig.lead,
      ...asTheyAre(rig.env),
    };
    return new Rope(spec, { live: true, cord: true, start: resample(strand, rig.n) });
  };
  return rig.fixed.map((a, i) => ropeOf(a, i));
}

function newLive(rig: cablerig3dTypes.CableRig, model: PlugModel, taken: Taken): handTypes.Live {
  const { lengths, pose, phase } = taken,
    ropes = liveRopes(rig, model.strands, taken),
    { sleeve, mesh } = cableMesh(rig, ropes.length);
  sleeve.update(ropes.map((r) => r.points()));
  return {
    rig,
    exits: model.strands,
    pivot: pivotOf(rig.seat, model.root, pose),
    sleeve,
    mesh,
    ropes,
    lengths,
    free: freedom(rig, model.strands, lengths),
    space: asTheyAre(spineEnv(rig)),
    pose,
    vel: new Vector3(),
    phase,
    stays: false,
    fresh: false,
    t: 0,
    from: 0,
    off: new Vector3(),
    seat: rig.seat,
    port: rig.port,
    homes: new Map(),
    plug: model.root,
    build: rig.model,
    steps: 0,
    into: 0,
    still: 0,
    fell: 0,
  };
}

/** `PlugHand.grab`: take hold of the cable `kind` at the pointer (false: it has no rig). A seated plug is pulled; a loose one is held at once. */
export function takeHold(h: handTypes.HandState, kind: string, { cx, cy }: { cx: number; cy: number }): boolean {
  finish(h);
  endReel(h, false);
  const m = h.host.machine(),
    rig = m?.rig(kind);
  if (!m || !rig || !h.host.snapshot()) {
    return false;
  }
  const seated = rig.canSeat && isPlugged(h.host, kind),
    rest = seated ? undefined : m.rest.get(kind),
    // (a loose plug comes into the hand as it lies: the model and the cable of the socket it was last made for)
    own = withPlug(rig, rest?.port),
    model = ghosted(own.model()),
    home = own.seated(model.strands),
    lengths = home.map((s) => lengthOf(s));
  const stand = seated ? { strands: home, pose: seatedPose(rig) } : lying(own, model, rest);
  const live = newLive(rig, model, { lengths, ...stand, phase: seated ? 'pull' : 'held' });
  live.build = own.model;
  live.port = own === rig ? rig.port : rest?.port;
  h.root.add(live.pivot, live.mesh);
  h.live = live;
  h.px = cx;
  h.sx = cx;
  h.py = cy;
  h.sy = cy;
  h.over = null;
  h.snapped = false;
  hideHeld(h, true);
  return true;
}
