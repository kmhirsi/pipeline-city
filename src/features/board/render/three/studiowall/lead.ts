// The patch lead from the ISP's port to the router's WAN port: one lead for the studio's wall (studiowall3d.ts) and the room's (`roomwall.ts`), each with a run of its own.
import { Group } from 'three';
import type { V3 } from '@/core/render/three/rope';
import { holders } from '../cableholds3d';
import { seatPlug } from '../cablerig3d';
import { cagePlug, qsfpAt, rj45Jack, rj45Plug } from '../plugs3d';
import { routerPort } from '../router3d';
import { runEnd } from '../roomruns';
import type * as runsTypes from '../roomruns';
import { cableMesh, hangPts } from '../wires3d';
import type * as wiresTypes from '../wires3d';
import { ispPort, JACK_SINK, MM, routerSolid } from './plan';
import type * as planTypes from './plan';

/** The lead: 5.5 mm thick, as the PC's LAN lead beside it (machine/lan-ends.ts). */
export const LEAD_LOOK: wiresTypes.Look = { r: 63, base: '#caa24a', accent: null };
const TONE = 0xca_a2_4a;

/** Where a wall's lead runs. */
export interface LeadRun {
  /** The faces of the ISP's jack and of the router's WAN jack, and the units a mm the router is drawn at (its plug fits its jack). */
  jack: V3;
  wan: V3;
  k: number;
  env: wiresTypes.Env;
  hang: wiresTypes.HangOpts;
  /** The part of its way that is held (`roomruns.ts`): the lead hangs from the plate to the first point, and from the last one to the router in a room of its own. */
  held?: runsTypes.HeldRun & { env: wiresTypes.Env; hang: wiresTypes.HangOpts };
}

/** The run on the studio's wall: in front of its face, round the router. */
export const studioRun = (p: planTypes.WallPlan, { router }: planTypes.WallNet): LeadRun => ({
  jack: p.isp.jack,
  wan: p.router.wan,
  k: MM,
  env: { planes: [{ n: [0, 0, 1], d: p.face.z + 80 }], solids: [routerSolid(p, router)] },
  hang: { slack: 1.12, extra: 500, stiff: 0.35, n: 30 },
});

/** A plug in the port whose face is at `at`. */
const seated = (at: V3, plug: Parameters<typeof seatPlug>[1]): ReturnType<typeof seatPlug> =>
  seatPlug({ at: [at[0], at[1], at[2] - JACK_SINK], axis: [0, 0, 1] }, plug);

/** The two plugs: each end follows its port, and the port at the other end: two RJ45 jacks take a patch lead, two QSFP+ cages a direct attach lead, and a lead between unlike ports is a patch lead with an adapter in the cage. */
function leadEnds(run: LeadRun, net: planTypes.WallNet): [ReturnType<typeof seatPlug>, ReturnType<typeof seatPlug>] {
  const plate = ispPort(net.isp),
    wan = routerPort(net.router),
    { r } = LEAD_LOOK;
  const a = plate === 'qsfp' ? cagePlug(qsfpAt(MM, r, TONE), wan) : rj45Plug(rj45Jack(MM, r, TONE)),
    b = wan === 'qsfp' ? cagePlug(qsfpAt(run.k, r, TONE), plate) : rj45Plug(rj45Jack(run.k, r, TONE));
  return [seated(run.jack, a), seated(run.wan, b)];
}

/** The settled cord between the two plugs: one strand, or two and the held run between them. */
function strandsOf(run: LeadRun, [a, b]: ReturnType<typeof leadEnds>): V3[][] {
  const [from] = a.strands,
    [to] = b.strands,
    t = run.held;
  if (!from || !to) {
    return [];
  }
  const look = LEAD_LOOK;
  if (!t) {
    return [hangPts(from, to, { look, env: run.env, ...run.hang })];
  }
  return [
    hangPts(from, runEnd(t.pts, 'first'), { look, env: run.env, ...run.hang }),
    t.pts,
    hangPts(runEnd(t.pts, 'last'), to, { look, env: t.env, ...t.hang }),
  ];
}

/** The cord's points, from the ISP's plug to the router's. */
export const leadStrands = (run: LeadRun, net: planTypes.WallNet): V3[][] => strandsOf(run, leadEnds(run, net));

export function patchLead(run: LeadRun, net: planTypes.WallNet): Group {
  const g = new Group(),
    ends = leadEnds(run, net);
  g.add(...ends.map((e) => e.root));
  const cord = strandsOf(run, ends).flat();
  if (cord.length > 0) {
    g.add(cableMesh(cord, LEAD_LOOK));
  }
  if (run.held) {
    g.add(holders(run.held.holds));
  }
  g.name = 'wall.lead';
  return g;
}
