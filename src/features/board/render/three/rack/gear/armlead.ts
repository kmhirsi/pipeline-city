// The way of a lead through the cable arm (docs/render/rack.md "The gear"): off the server's rear in a free loop onto the inner link, round the elbow in one arc as
// wide as the cable needs, back on the outer link. The links are `arm.ts`; where they fold closer than the arc is wide, the lead leaves its tray before the elbow and
// makes room. Pure, in mm, in the arm's frame (z from the server's rear at home).
import type * as planTypes from '../plan';
import { ARM, armLinks } from './arm';
import type * as armTypes from './arm';
import type { Corner } from './bends';

/** The straps' places along a link, half their width (mm): between them a lead lies in its tray. */
const STRAP = { at: 0.18, half: 7 } as const;
/** How far past the elbow the corners of the lead's arc are at the least (mm): round the elbow's pins where the links are folded (`shut`), nearer as they open. */
const PAST = { open: 2, shut: 11 } as const;

/** A point of a lead's line over a link: `q` along it from its first end, `o` more off it. */
const over = ({ from, to, out }: armTypes.Link, q: number, o = 0): [x: number, z: number] => {
  const l = Math.hypot(to[0] - from[0], to[1] - from[1]),
    k = ARM.off + o;
  return [from[0] + ((to[0] - from[0]) * q) / l + out[0] * k, from[1] + ((to[1] - from[1]) * q) / l + out[1] * k];
};
/** Where a lead's line over a link, `o` more off it, is at `x`. */
const zAt = (link: armTypes.Link, x: number, o = 0): number => {
  const a = over(link, 0, o),
    b = over(link, 100, o);
  return a[1] + ((x - a[0]) * (b[1] - a[1])) / (b[0] - a[0]);
};

export interface ArmLead {
  /** The lane's height over the server's floor, and the radius that the lead bends by. */
  y: number;
  bend: number;
  /** How far behind the first strap it comes onto the inner link (mm). */
  join: number;
  /** Where it leaves the outer link, across. */
  leave: number;
}

/** The room that a lead makes for its arc at the elbow: how far it leaves its link, where along it, and where across the arc's two corners are. */
interface Elbow {
  more: number;
  /** From the link's end back to the shift's first corner, and to its second. */
  from: number;
  to: number;
  x: number;
}
/** The least shift off the link with which an arc of this radius fits round the elbow. */
function elbowFor({ inner, outer, length }: ReturnType<typeof armLinks>, bend: number): Elbow {
  const [sin, cos] = inner.out,
    // (each of the elbow's two corners turns by the half of the way from link to link)
    corner = bend * Math.tan(Math.acos(Math.min(1, sin)) / 2),
    wide = 2 * corner + 0.6,
    least = PAST.open + PAST.shut * cos ** 2,
    free = STRAP.at * length - STRAP.half - 1,
    at = (more: number): Elbow => {
      const lean = Math.acos(1 - Math.min(1, more / (2 * bend))),
        take = bend * Math.tan(lean / 2) + 0.2,
        from = free - take,
        to = from - 2 * take * Math.cos(lean),
        past = (take + corner - to) * cos + (ARM.off + more) * sin;
      return { more, from, to, x: inner.to[0] + Math.max(least, more > 0 ? past : 0) };
    },
    fits = ({ more, x }: Elbow): boolean => zAt(inner, x) - zAt(outer, x) + more / cos >= wide;
  let elbow = at(0);
  if (fits(elbow)) {
    // (open links: the arc goes as far past the elbow as it can)
    const slope = (2 * sin) / Math.max(cos, 1e-6),
      room = zAt(inner, elbow.x) - zAt(outer, elbow.x) - wide;
    return { ...elbow, x: elbow.x + Math.min(8, slope > 0 ? room / slope : 0) };
  }
  for (let more = 0.4; more < 60 && !fits(elbow); more += 0.4) {
    elbow = at(more);
  }
  return elbow;
}

/** The corners of a lead from where it joins the inner link to where it leaves the outer one, with the server `out` of the way (0 to 1). */
export function armWay(out: number, chassis: Pick<planTypes.Chassis, 'pull'>, lead: ArmLead): Corner[] {
  const links = armLinks(out, chassis),
    { inner, outer, length } = links,
    { y, bend } = lead,
    { more, from, to, x } = elbowFor(links, bend),
    // (under a supply's plug there is no room toward the server: the deep one's lead makes its room behind the arm)
    rear = chassis.pull > 500,
    level = ([a, b]: readonly [number, number]): Corner => [a, y, b];
  return [
    level(over(inner, STRAP.at * length + lead.join)),
    ...(more > 0 && !rear ? [level(over(inner, length - from)), level(over(inner, length - to, more))] : []),
    [x, y, zAt(inner, x, rear ? 0 : more)],
    [x, y, zAt(outer, x, rear ? more : 0)],
    ...(more > 0 && rear ? [level(over(outer, to, more)), level(over(outer, from))] : []),
    [lead.leave, y, zAt(outer, lead.leave)],
  ];
}
