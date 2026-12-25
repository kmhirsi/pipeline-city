// The network lens's lines and words (docs/render/net.md "The network lens"). Two steps, as the power lens: `netShape` is the path as built (the ISP's lead from the
// wall plate to the router, then the real LAN lead from the router to the machine's jack): it changes only when the cable or the machine does. `netDraw` is one snapshot
// on that shape: how hard data moves on each line, the state of each line, and the words (the four limits of the link, pinned to the pieces they belong to).
// Pure: no Three, no DOM, so it is tested alone (`shape.test.ts`).
import type { V3 } from '@/core/render/three/rope';

/** The places the path runs through, in the machine's space (x east, y up, z toward the viewer). */
export interface NetAnchors {
  /** The ISP's wall plate: the middle of its face, and half its width and height. */
  plate: { at: V3; hw: number; hh: number };
  /** The router: the middle of its box, and half its width and height. */
  router: { at: V3; hw: number; hh: number };
  /** The ISP's lead as the room built it (`roomLeadPts`), from the wall plate to the router's WAN jack. No points: none is up. */
  isp: { pts: V3[]; r: number };
  /** The LAN lead as the machine built it, from the router's jack to the plug, and the jack the plug goes in. Null while the machine has no such lead. */
  lan: { strands: V3[][]; seated: boolean; jack: V3; r: number } | null;
  /** The top of the OS drive's box, or null with no OS drive. */
  drive: V3 | null;
}

/** One line of the path. Data goes down its points in the order given (toward the machine). */
interface NetLine {
  id: 'isp' | 'lan';
  pts: V3[];
  /** Half the width, units: the light is a little wider than the sleeve it runs along. */
  width: number;
  /** How far toward the eye the line is lifted, units: out of its cable's sleeve. */
  lift: number;
}

export interface NetShape {
  lines: NetLine[];
}

/** Half-widths and lifts, in units (23000 to the metre). */
const WIDTH = 24,
  LIFT_CLEAR = 14;

/** A cable's strand as a line of the path (the lens keeps its own copy of the points), or none for a strand of less than two. */
const along = (id: NetLine['id'], pts: readonly V3[], r: number): NetLine[] =>
  pts.length > 1 ? [{ id, pts: pts.map(([x, y, z]): V3 => [x, y, z]), width: WIDTH, lift: r + LIFT_CLEAR }] : [];

/** The path of one machine: the ISP's lead, then the LAN lead's strands (each from the end the data comes in by). */
export function netShape({ isp, lan }: NetAnchors): NetShape {
  const strands = lan?.strands ?? [];
  return { lines: [...along('isp', isp.pts, isp.r), ...strands.flatMap((pts) => along('lan', pts, lan?.r ?? 0))] };
}

/** What a line does now: nothing runs (a dim thread), data may run, the lead is out or the link is down (red, pulsing, still). */

export type { NetDraw } from './netdraw';
export { netDraw, speedLevel } from './netdraw';
