// What a cord over the desk keeps clear of, and the desk's hole it goes down by: the machine's cords (`outside.ts`) and the ISP's lead
// (`roomwall.ts`) read the same ones.
import { CASE_FRONT as FRONT, CASE_Z, MONITOR_Z } from '@/features/room/render/three/roomplan';
import { monitorPlan } from '@/features/room/render/three/monitor3d';
import { KEY_LEAD } from '@/features/room/render/three/props3d';
import { CASE, FOOT, MONITOR } from '../../layout/layout';
import { slab } from './bodies';
import type { Env, MonitorPlan, RopePlane } from './types';

/**
 * The desk's grommet (a hole `r` in radius in a rim) and each cord's place in it, off its middle: the two mains cords side by side toward the
 * wall (`dx` each way, `dz`), the ISP's lead behind them (`lead`, along z), the video cable in front of them (`video`). No cord touches another, or
 * the rim.
 */
export const GROMMET = { r: 300, rim: 370, mains: { dx: 105, dz: -60 }, lead: -175, video: 120 } as const;

/** The middle of the grommet, behind the case's west side. */
export const deskHole = (): { x: number; z: number } => ({ x: CASE.x - 900, z: 1300 });

/** Where the video cable goes through the desk behind the monitor: the keyboard's grommet. */
export const videoHole = (): { x: number; z: number } => ({
  x: MONITOR.x + MONITOR.w / 2 + KEY_LEAD[0] + 160,
  z: MONITOR_Z + 3600 + KEY_LEAD[1] - 150,
});

/** The desk's top (`ys`: its layout y), the wall behind it, and the case and the monitor that stand on it. */
export interface OverDesk {
  room: Env;
  deck: RopePlane;
  caseBox: Env['solids'][number];
  mp: MonitorPlan;
}

/** How far out in front of the monitor's panel a cord keeps off too: the panel is thin, so a cord's step could go through it and settle on the glass. */
const BEFORE = 4000;

export function overDesk(ys: number): OverDesk {
  const caseBox = slab({ x: CASE.x, y: CASE.y, w: CASE.w, h: CASE.h + FOOT }, CASE_Z, FRONT),
    mp = monitorPlan(MONITOR, ys, MONITOR_Z),
    // (a plug in the player's hand goes in front of the monitor, not round what is only there for the cords: `extra`)
    panel = { ...slab(mp.panel.r, mp.panel.z0, mp.panel.z1 + BEFORE), extra: BEFORE },
    back = [mp.hump, mp.boss].map((b) => slab(b.r, b.z0, b.z1)),
    deck: RopePlane = { n: [0, 1, 0], d: -ys };
  return {
    room: { planes: [deck, { n: [0, 0, 1], d: 40 }], solids: [caseBox, panel, ...back] },
    deck,
    caseBox,
    mp,
  };
}
