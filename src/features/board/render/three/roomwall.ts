// The room's wall under the desk (docs/render/net.md "The wall's plates"): the studio wall's two plates (`studiowall/`), side by side low on the building's column. The
// mains plate takes the PC's cord, the monitor's and the power strip's; the ISP's plate has the port of the plan, and its lead goes up through the desk's grommet
// and behind the monitor to the router on its shelf. Pure: the plates, the plugs, the cords, the camera and the lenses read the same places.
import type { V3 } from '@/core/render/three/rope';
import { DESK_TOP, FLOOR_Y, PIER, SKIRTING, TRAY } from '@/features/room/render/three/roomplan';
import { DESK_Y, ROUTER_SPOT, SHELF_Y } from '../layout/layout';
import { deskHole, GROMMET, overDesk } from './machine/overdesk';
import { routerJack, routerStand } from './router3d';
import { ispRun } from './roomruns';
import { LEAD_LOOK, leadStrands } from './studiowall/lead';
import type * as leadTypes from './studiowall/lead';
import { ISP, MAINS, MM, platesPlan } from './studiowall/plan';
import type * as planTypes from './studiowall/plan';
import type * as wiresTypes from './wires3d';

/** How high the plates' middles are over the floor (about 13 cm at the machine's scale: a socket over the skirting), and the space between the two, which the strip's lead comes down in. */
const UP = 3000,
  GAP = 900;

/** The two plates on the column, in its middle: the ISP's west (the router's side), the mains east, under the grommet the cords come down by. */
export function roomPlates(): planTypes.PlatesPlan {
  const w = ISP.w + GAP + MAINS.w,
    x0 = (PIER.x0 + PIER.x1 - w) / 2,
    y = UP - FLOOR_Y;
  return platesPlan({ isp: [x0, y - ISP.h / 2], mains: [x0 + ISP.w + GAP + MAINS.w / 2, y], z: 0 });
}

/** The room under the desk, for a cord: the floor, the wall with its skirting, the top's underside and the cable tray. */
export function underDesk(): wiresTypes.Env {
  const under = DESK_Y + DESK_TOP,
    t = TRAY;
  return {
    planes: [
      { n: [0, 1, 0], d: -FLOOR_Y },
      { n: [0, 0, 1], d: 40 },
      { n: [0, -1, 0], d: under },
    ],
    solids: [
      { min: [t.x0, -(under + t.drop + t.h), t.z0], max: [t.x1, -(under + t.drop), t.z1] },
      { min: [PIER.x0, -FLOOR_Y, 0], max: [PIER.x1, SKIRTING.h - FLOOR_Y, SKIRTING.d] },
    ],
  };
}

/** The face of the router's front jack `jack` (0 the first LAN, 4 the WAN) on the room's shelf, and the units a mm the router stands at: a plug there is built at the same. */
export function shelfJack(tier: number | null, jack: number): { at: V3; k: number } {
  const { k, front, ox, oy } = routerStand(tier ?? 1),
    [x, y, z] = routerJack(jack);
  return { at: [ox + k * x, k * y - oy, front + k * z], k: MM * k };
}

/** The router on its shelf, for a cord: the shelf's board and the router's body. */
export function routerSolids(tier: number | null): wiresTypes.Env['solids'] {
  const s = ROUTER_SPOT,
    stand = routerStand(tier ?? 1),
    f = stand.face;
  return [
    { min: [s.x - 300, -(SHELF_Y + 140), 0], max: [s.x + s.w + 300, -SHELF_Y, 1700] },
    { min: [f.x, -(f.y + f.h), 0], max: [f.x + f.w, -f.y, stand.front - 6] },
  ];
}

/** The lead's run for the network shown: out of the plate's port, up the column in its clips, through the grommet, up behind the monitor and into the router's WAN port. */
export function roomLead({ router }: planTypes.WallNet): leadTypes.LeadRun {
  const wan = shelfJack(router, 4),
    h = deskHole(),
    over = overDesk(DESK_Y).room;
  return {
    jack: roomPlates().isp.jack,
    wan: wan.at,
    k: wan.k,
    env: underDesk(),
    hang: { slack: 1.05, extra: 500, stiff: 0.4, n: 24 },
    held: {
      ...ispRun(LEAD_LOOK.r, { x: h.x, z: h.z + GROMMET.lead }),
      env: { planes: over.planes, solids: [...over.solids, ...routerSolids(router)] },
      hang: { slack: 1.08, extra: 300, stiff: 0.4, n: 24 },
    },
  };
}

let last: { key: string; pts: V3[] } | null = null;

/** The points the lead goes by, from the plate to the router, as the network lens follows it (kept while the desk and the network stay as they are). */
export function roomLeadPts(net: planTypes.WallNet): V3[] {
  const key = `${net.router}|${net.isp}|${DESK_Y}|${ROUTER_SPOT.y}`;
  if (last?.key !== key) {
    last = { key, pts: leadStrands(roomLead(net), net).flat() };
  }
  return last.pts;
}
