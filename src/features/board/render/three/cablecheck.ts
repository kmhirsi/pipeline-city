// For the tests of the cables: how deep a cord or a plug stands in what its rig keeps off (`CableRig.env`), and how far a cord goes with nothing to hold it.
import { BakeQueue } from '@/core/render/three/artlod';
import type { Plane, Solid, V3 } from '@/core/render/three/rope';
import { roomGeo } from '@/features/room/render/shell/room';
import type { Snapshot } from '@/worker/game/types';
import { setLayoutTier } from '../layout/layout';
import { stageWall } from './buildstage/tuning';
import { asTheyAre, spineEnv } from './cablereach3d';
import { rigBuild } from './cablerig3d';
import type * as rigTypes from './cablerig3d';
import { Machine3D } from './machine3d';
import { cornersOf } from './plugbox';

type CableRig = rigTypes.CableRig;

/** How far (units, 0.4 mm) a cord's side or a plug's corner may sink into what it rests on: the rope settles a little into it. */
const SLACK = 14;

/** Points along the polyline, a few on each stretch: a thin panel must not pass between two. Those on the pinned leads (in a plug, a hole) are left out. */
function dense(pts: readonly V3[]): V3[] {
  const free = pts.slice(1, -1);
  return free.slice(1).flatMap((b, i) => {
    const a = free[i] ?? b;
    return [0, 0.25, 0.5, 0.75].map((t): V3 => [
      a[0] + (b[0] - a[0]) * t,
      a[1] + (b[1] - a[1]) * t,
      a[2] + (b[2] - a[2]) * t,
    ]);
  });
}

/** How deep a ball of radius `r` at `p` goes behind the plane, and into the box. */
const behind = (p: V3, r: number, { n, d }: Plane): number => r + d - (p[0] * n[0] + p[1] * n[1] + p[2] * n[2]);
const inside = (p: V3, r: number, { min, max }: Solid): number =>
  r + Math.min(...([0, 1, 2] as const).map((j) => Math.min(p[j] - min[j], max[j] - p[j])));

/** The worst of some points among the planes and the boxes: how deep, and in what. */
function worst(pts: readonly V3[], r: number, { planes, solids }: CableRig['env']): { deep: number; where: string } {
  let out = { deep: 0, where: '' };
  for (const p of pts) {
    const deep = [
      ...planes.map((pl, i): [string, number] => [`plane ${i}`, behind(p, r, pl)]),
      ...solids.map((s, i): [string, number] => [`solid ${i}`, inside(p, r, s)]),
    ];
    for (const [id, d] of deep) {
      if (d > out.deep) {
        out = { deep: d, where: `${id} at ${p.map((q) => Math.round(q)).join(' ')}` };
      }
    }
  }
  return out;
}

/** What is wrong with a cable as it stands: its cord or its plug in something. */
function defects(rig: CableRig, seated: boolean): string[] {
  const { strands, pose, box } = rigBuild(rig, seated),
    points = strands.flatMap((s) => dense(s)),
    cord = worst(points, rig.look.r, rig.env),
    plug = pose ? worst(cornersOf(box(), pose), 0, asTheyAre(spineEnv(rig))) : { deep: 0, where: '' };
  return [
    ...(cord.deep > SLACK ? [`cord ${Math.round(cord.deep)} in ${cord.where}`] : []),
    ...(plug.deep > SLACK ? [`plug ${Math.round(plug.deep)} in ${plug.where}`] : []),
  ].map((d) => `${rig.id} ${seated ? 'in' : 'loose'}: ${d}`);
}

/** The most of a cord over the room between two places that hold it (units, about 43 cm: from the desk's hole up to a full tower's lowest card, in one arc). */
const FREE = 10_000;
/** The cords over the room, whose ends hang (what is held of them: `roomruns.test.ts`). */
const OUTSIDE = new Set(['video', 'lan', 'pcmains', 'monmains']);

/** How far the cord goes at the most between two places that hold it: its ends, and where it lies on the floor, the desk or a part. */
function hangs(rig: CableRig, seated: boolean): number {
  const [pts = []] = rigBuild(rig, seated).strands,
    near = rig.look.r + 60;
  let s = 0,
    held = 0,
    most = 0;
  for (const [i, p] of pts.entries()) {
    const a = pts[i - 1] ?? p;
    s += Math.hypot(p[0] - a[0], p[1] - a[1], p[2] - a[2]);
    const lies =
      rig.env.planes.some((pl) => pl.n[1] > 0.7 && behind(p, near, pl) > 0) ||
      rig.env.solids.some((b) => inside(p, near, b) > 0);
    if (lies || i === pts.length - 1) {
      most = Math.max(most, s - held);
      held = s;
    }
  }
  return most;
}

/** Where the machine stands: in the game's room, or on the studio's wall (Build my PC). */
type Place = 'room' | 'studio';

/** The machine of `s` in its place. */
function stood(s: Snapshot, place: Place): Machine3D {
  setLayoutTier(s.boardTier, Math.max(s.boardTier, s.caseTier));
  const inRoom = place === 'room';
  return new Machine3D(s, roomGeo(), { q: new BakeQueue(), chips: null, inRoom, wall: inRoom ? null : stageWall() });
}

/** What is wrong with a cord over the room: it hangs too far, or (on the studio's wall) its rig leaves out something that the first of them meets there. */
function outsideFaults(rig: CableRig, seated: boolean, first: CableRig | null): string[] {
  const far = Math.round(hangs(rig, seated)),
    same = !first || JSON.stringify(rig.env) === JSON.stringify(first.env);
  return [
    ...(far > FREE ? [`${rig.id} ${seated ? 'in' : 'loose'}: ${far} with nothing to hold it`] : []),
    ...(same ? [] : [`${rig.id}: does not meet all that ${first.id} meets`]),
  ];
}

/** All that is wrong with the cables of the machine of `s`, plugged in and loose, but for the seated ones named in `known`. */
export function cableFaults(s: Snapshot, place: Place, known: readonly string[]): string[] {
  const m = stood(s, place),
    rigs = [...m.rigs.values()],
    first = place === 'studio' ? (rigs.find((r) => OUTSIDE.has(r.id)) ?? null) : null,
    out: string[] = [];
  for (const rig of rigs) {
    for (const seated of rig.still === true ? [true] : [true, false]) {
      out.push(
        ...(OUTSIDE.has(rig.id) ? outsideFaults(rig, seated, first) : []),
        ...(seated && known.includes(rig.id) ? [] : defects(rig, seated)),
      );
    }
  }
  m.dispose();
  return out;
}
