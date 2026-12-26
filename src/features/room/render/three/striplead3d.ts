// The power strip's own lead (clutter3d.ts): out of the strip's west end along the tray's floor, up the inside of its back wall, over its top under
// the desk and down the building's column to the free socket of the mains plate (the glass is behind the rest of the desk). The plate is the room's
// (`room3d/plates.ts`), the plug and the cord are the machine's builders: a type 12 plug (plugs3d.ts `swissPlug`), a round cord that hangs from the
// tray to the plug with its slack in a hook under it (wires3d.ts). Plain scenery.
import { Group } from 'three';
import { rounded } from '@/core/render/three/geometry';
import { mat } from '@/core/render/three/materials';
import type { RopeEnd } from '@/core/render/three/rope';
import { seatPlug } from '@/features/board/render/three/cablerig3d';
import { relief } from '@/features/board/render/three/plugkit3d';
import { swissPlug, swissReal } from '@/features/board/render/three/plugs3d';
import { roomPlates, underDesk } from '@/features/board/render/three/roomwall';
import { cableMesh, hangPts } from '@/features/board/render/three/wires3d';
import type * as wiresTypes from '@/features/board/render/three/wires3d';
import { TRAY } from './roomplan';

/** Room units per millimetre (the strip's own scale). */
const MM = 18.7;

type V3 = [number, number, number];

/** The lead: a three-core mains cord as thick as the two beside it in the plate (machine/outside.ts `cord`): 6.6 mm at the plate's scale, in the strip's black. */
const LEAD: wiresTypes.Look = { r: 76, base: '#131518', accent: null };
const TONE = 0x13_15_18;

/** How far in from the tray's east end the lead goes over its back wall: over the space between the two plates, clear of the ISP's. */
const OVER = 150;

/** Where the lead starts: the strip's west end (`sx`), its bottom (layout y), its middle front to back, and the desk top's underside. */
export interface LeadFrom {
  sx: number;
  base: number;
  mid: number;
  under: number;
}

/** How far (room units, about 0.4 mm) a point may sit off the line between its kept neighbours before the cord keeps it: more shows as corners in the hook at the plug. */
const THIN = 8;

/** How far `p` sits from the line through `a` and `b`. */
function offLine(p: V3, a: V3, b: V3): number {
  const d: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
    q: V3 = [p[0] - a[0], p[1] - a[1], p[2] - a[2]],
    l = Math.hypot(...d) || 1;
  return Math.hypot(q[1] * d[2] - q[2] * d[1], q[2] * d[0] - q[0] * d[2], q[0] * d[1] - q[1] * d[0]) / l;
}

/**
 * The cord's points that shape it (Douglas-Peucker within `THIN`): the cord's builder takes three steps per point, so a straight run keeps
 * two points and a bend or the sag keeps what it needs.
 */
export function thin(pts: readonly V3[]): V3[] {
  const keep = new Uint8Array(pts.length),
    at = (i: number): V3 => pts[i] ?? [0, 0, 0];
  keep[0] = 1;
  keep[pts.length - 1] = 1;
  const stack: number[][] = [];
  for (let span: number[] | undefined = [0, pts.length - 1]; span !== undefined; span = stack.pop()) {
    const [i = 0, j = 0] = span;
    let worst = THIN,
      k = -1;
    for (let m = i + 1; m < j; m++) {
      const d = offLine(at(m), at(i), at(j));
      [worst, k] = d > worst ? [d, m] : [worst, k];
    }
    if (k > 0) {
      keep[k] = 1;
      stack.push([i, k], [k, j]);
    }
  }
  return pts.filter((_, i) => keep[i] === 1);
}

/** The lead's plug in the mains plate's top socket, turned as the pinwheel turns it. Returns where the cord leaves it, and the two plates' boxes, which the cord hangs clear of. */
function wallEnd(g: Group): { exit: RopeEnd; boxes: wiresTypes.Env['solids'] } {
  const { mains, isp } = roomPlates(),
    [top] = mains.sockets,
    plug = seatPlug({ at: top.at, axis: [0, 0, 1] }, swissPlug(swissReal(LEAD.r, TONE)), top.roll);
  g.add(plug.root);
  return {
    exit: plug.strands[0] ?? { at: top.at, dir: [0, 0, 1] },
    boxes: [mains, isp].map((p) => ({ min: [p.x0, p.y0, 0], max: [p.x1, p.y1, p.z] })),
  };
}

/** The strain relief where the lead leaves the strip's end, along -x. */
function stripEnd(g: Group, [x, y, z]: V3): void {
  const boot = relief(
    { z0: 0, z1: 16 * MM, r0: LEAD.r + 3 * MM, r1: LEAD.r + 0.5 * MM, pitch: 2 * MM, rib: 0.3 * MM },
    mat(TONE, { roughness: 0.55 }),
  );
  boot.rotation.y = -Math.PI / 2;
  boot.position.set(x, y, z);
  g.add(boot);
}

/**
 * The strip's lead. The cord is one piece: laid from the strip over the tray's back, then hung down the wall to the plug, which stands out of the
 * wall, so the cord comes to it from below in a hook.
 */
export function stripLead({ sx, base, mid, under }: LeadFrom): Group {
  const g = new Group(),
    t = TRAY,
    y0 = base - 22.5 * MM,
    cx = t.x1 - OVER,
    ry = under + t.drop - 200,
    back = 200;
  const plate = wallEnd(g);
  stripEnd(g, [sx, -y0, mid]);
  const laid: V3[] = [
    [sx, -y0, mid],
    [sx - 320, -y0, mid],
    [sx - 760, -(base - 75), mid],
    [cx, -(base - 75), t.z0 + 260],
    [cx, -ry, t.z0 + 260],
    [cx, -ry, back],
    [cx, -(ry + 490), back],
  ];
  const room = underDesk(),
    env: wiresTypes.Env = { planes: room.planes, solids: [...room.solids, ...plate.boxes] };
  const hung = hangPts({ at: [cx, -(ry + 500), back], dir: [0, -1, 0] }, plate.exit, {
    look: LEAD,
    env,
    slack: 1.02,
    extra: 900,
    stiff: 0.6,
    n: 48,
    lead: LEAD.r * 4,
  });
  const cord = thin([...rounded(laid, 250), ...hung]);
  g.add(cableMesh(cord, LEAD));
  return g;
}
