// The LAN lead's ends (machine3d.ts, the LAN lead): its look, its router end (the first LAN jack of the room's router or of the studio wall's) and its plug for each jack.
import { hexNum } from '../../skins';
import { routerPort } from '../router3d';
import { shelfJack } from '../roomwall';
import { seatPlug } from '../cablerig3d';
import { cagePlug, qsfpAt, qsfpReal, rj45Jack, rj45Plug, rj45Real } from '../plugs3d';
import { JACK_SINK, MM as WALL_MM, routerTier } from '../studiowall3d';
import { LAN_LEAD } from './consts';
import type { Jack, Look, Outside, PortKind, Seat, Snapshot } from './types';

/** A patch lead 5.5 mm thick, in its cue colour. */
export const LAN_LOOK: Look = { r: 63, base: LAN_LEAD, accent: null };

/** The lead's look, the tone its plugs are made in, and the kind of port at its router end. */
export interface Lead {
  look: Look;
  tone: number;
  rport: PortKind;
}

/**
 * Its router end: a plug in the router's first LAN jack, in its front, `JACK_SINK` behind the jack's face; the lead leaves its boot. The studio's shelf has the
 * router at real size, the room's a little smaller (`shelfJack`): the plug is built at the router's. Each end follows its port and the port at the other end: a lead between unlike
 * ports is a patch lead with an adapter in the QSFP+ cage, at the router's end with the edge router's cages, or at the card's with the 40G card's.
 */
export function routerEnd(o: Outside, { look, tone, rport }: Lead, now: Jack): ReturnType<typeof seatPlug> {
  const { at, k } = o.w ? { at: o.w.plan.router.lan, k: WALL_MM } : shelfJack(routerTier(o.s.net?.router?.id), 0),
    fit = rport === 'qsfp' ? cagePlug(qsfpAt(k, look.r, tone), now.kind) : rj45Plug(rj45Jack(k, look.r, tone));
  return seatPlug({ at: [at[0], at[1], at[2] - JACK_SINK], axis: [0, 0, 1] }, fit);
}

/** The plug in the jack `jack` of the room's router: its model and where the lead leaves it. `kind`: the port at the lead's PC end. */
export function shelfPlug(router: number | null, jack: number, kind: PortKind): ReturnType<typeof seatPlug> {
  const { at, k } = shelfJack(router, jack),
    tone = hexNum(LAN_LEAD),
    { r } = LAN_LOOK,
    fit = routerPort(router) === 'qsfp' ? cagePlug(qsfpAt(k, r, tone), kind) : rj45Plug(rj45Jack(k, r, tone));
  return seatPlug({ at: [at[0], at[1], at[2] - JACK_SINK], axis: [0, 0, 1] }, fit);
}

/** The plug the lead's PC end takes for a jack: a card's jack is real, its latch slot up; the board's is a compact one (`jackFace`), as the router's, its latch notch toward the board; the 40G card's QSFP+ cage takes a QSFP+ plug or an adapter, its pull tab down. */
export const plugFor =
  ({ look, tone, rport }: Lead, seat: Seat) =>
  (j: Jack) =>
  (): ReturnType<typeof seatPlug> => {
    if (j.port === 'board') {
      return seatPlug(seat, rj45Plug(rj45Jack(WALL_MM, look.r, tone)), -Math.PI / 2);
    }
    return j.kind === 'qsfp'
      ? seatPlug(seat, cagePlug(qsfpReal(look.r, tone), rport))
      : seatPlug(seat, rj45Plug(rj45Real(look.r, tone)), Math.PI);
  };

/** The LAN lead's look (a patch lead 5.5 mm thick, in its cue colour), the router's port of its tier and the plug's tone. */
export function leadOf(s: Snapshot): Lead {
  return {
    look: LAN_LOOK,
    rport: routerPort(routerTier(s.net?.router?.id)),
    tone: hexNum(LAN_LEAD),
  };
}
