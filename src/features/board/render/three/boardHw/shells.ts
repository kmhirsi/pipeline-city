// The connector shells behind the openings of the rear I/O shield, and the stacks they make on the board (boardhw3d.ts).
import { BOARD_Z } from '@/features/room/render/three/roomplan';
import { IO_HALF, ioHousings, ioPlan } from '../../layout/ioPorts';
import type * as ioTypes from '../../layout/ioPorts';
import type { IoPort } from '../../layout/pins';

/** A rear port's shell (or the shell a stack of them shares) where it passes through the rear wall to the shield: layout y and depth spans (a round one is a barrel that fills them). */
export interface IoShell {
  y0: number;
  y1: number;
  z0: number;
  z1: number;
  round: boolean;
  m: 'steel' | 'plastic' | 'gold';
  hollow?: boolean;
}

interface Square {
  y: number;
  /** Half the width (layout y). */
  h: number;
  /** The depth span over the board. */
  z: readonly [number, number];
  m?: IoShell['m'];
}
function square({ y, h, z: [z0, z1], m = 'steel' }: Square): IoShell {
  return { y0: y - h, y1: y + h, z0: BOARD_Z + z0, z1: BOARD_Z + z1, round: false, m };
}
/** A hollow shell: the mouths in it run on through the wall. */
const sleeve = (at: Square): IoShell => ({ ...square(at), hollow: true });
function round(y: number, z: number, { r, m }: { r: number; m: IoShell['m'] }): IoShell {
  return { y0: y - r, y1: y + r, z0: BOARD_Z + z - r, z1: BOARD_Z + z + r, round: true, m };
}

/** The shell of a connector that stands alone (the others share their housing's); none behind a knockout. */
function loneShell({ kind, y, z }: IoPort): IoShell[] {
  if (kind === 'hdmi' || kind === 'dp') {
    const { y: h, z: d } = IO_HALF[kind];
    return [sleeve({ y, h, z: [z - d, z + d] })];
  }
  if (kind === 'dsub') {
    return [square({ y, h: 340, z: [z - 130, z + 130] })];
  }
  if (kind === 'sma') {
    return [round(y, z, { r: 60, m: 'gold' })];
  }
  return kind === 'button' ? [round(y, z, { r: 44, m: 'plastic' })] : [];
}

/** The shells behind every opening the shield of this tier has: a hollow sleeve round each housing's mouths, then the connectors that stand alone. */
export function ioShells(feat: ioTypes.IoFeatures, tier: number): IoShell[] {
  const plan = ioPlan(feat, tier);
  return [
    ...ioHousings(plan).map(({ y, h, z0, z1, plastic }) =>
      sleeve({ y, h, z: [z0, z1], m: plastic ? 'plastic' : 'steel' }),
    ),
    ...plan.flatMap((p) => loneShell(p)),
  ];
}

/** A stack of connectors standing on the board behind the shield: the shells whose spans meet share one housing (layout y, its top; `base`: the audio block's top under a steel housing, 0 none). */
export interface IoStack {
  y0: number;
  y1: number;
  top: number;
  base: number;
  shells: IoShell[];
}
export function ioStacks(shells: IoShell[]): IoStack[] {
  const out: IoStack[] = [];
  for (const s of shells.toSorted((a, b) => a.y0 - b.y0)) {
    const last = out.at(-1),
      top = s.z1 + 24,
      base = s.m === 'plastic' ? top : 0;
    if (last && s.y0 < last.y1 + 12) {
      Object.assign(last, {
        y1: Math.max(last.y1, s.y1),
        top: Math.max(last.top, top),
        base: Math.max(last.base, base),
      }).shells.push(s);
    } else {
      out.push({ y0: s.y0, y1: s.y1, top, base, shells: [s] });
    }
  }
  return out;
}
