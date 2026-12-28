// The PCs that need no machine (docs/render/farpc.md "Memory"): a maxed machine holds some 0.4 GB of the page. One that draws as its far model for a while is freed, and a
// `Husk` stands in its place. It is built again, by its last snapshot, when the eye comes near, the pointer is on it, its parts change or the focus goes to it.
import { device } from '@/app/graphicsTier';
import type { DeviceInfo } from '@/app/graphicsTypes';
import { hover } from '@/app/hover';
import { pcOf } from '@/app/pcId';
import { Husk, isHusk } from '../far/husk';
import { farNow, takeSeat, willBeFar } from './far';
import type { Held } from './held';
import { freeMachine, startPc } from './pcbuild';
import { isFull } from './pcs';
import type * as pcsTypes from './pcs';
import type { Core } from './world';

type StillPc = pcsTypes.StillPc;

/** With this many beside it, the next PC of a game waits until one of them is freed. */
const MOST = 3;
/** A computer has room for all of these: this much memory (GB), or so many cores where the browser hides it (Firefox: 0, an older Chrome: `CAP_GB` at most). */
const ROOMY_GB = 16,
  ROOMY_CORES = 16,
  CAP_GB = 8;
/**
 * This many machines stay beside the one in focus: one, so a change between two PCs is at once, or `MOST` on a computer with much memory. To
 * build one again beside the frames is seen as a stutter each time the eye comes near.
 */
export function keptBeside({ memoryGb, cores }: Pick<DeviceInfo, 'memoryGb' | 'cores'>): number {
  const hidden = memoryGb === 0 || memoryGb === CAP_GB;
  return memoryGb >= ROOMY_GB || (hidden && cores >= ROOMY_CORES) ? MOST : 1;
}
/** The machine is built from this near on (`farNow`), and freed under the other one: just under 1 / `BACK` (`far.ts`), where a far model comes. */
const WAKE = 0.92,
  FREE = 0.82;
/** It stands this long before it is freed, and the next PC waits this long at most (ms). */
const REST_MS = 4000,
  WAIT_MS = 20_000;

const hovered = (id: number): boolean => pcOf(hover.peek()?.id ?? null) === id;

/** How much a PC with no machine wants one: 0, or more the nearer the eye is. */
function wants(c: Core, pc: StillPc): number {
  const at = farNow(c, pc);
  if (!at) {
    return 1;
  }
  return !at.fits || hovered(pc.id) || at.near > WAKE ? 1 + at.near : 0;
}

/** Builds one machine again. */
function wakeOne(c: Core): void {
  const { held } = c;
  if (held.coming || !held.warmed) {
    return;
  }
  const [first] = held.others
    .filter((pc) => isHusk(pc.m))
    .map((pc) => ({ pc, k: wants(c, pc) }))
    .filter(({ k }) => k > 0)
    .toSorted((a, b) => b.k - a.k);
  if (first) {
    startPc(c, first.pc.id, first.pc.s);
  }
}

/** The machines beside the one in focus. */
const fulls = ({ others }: Held): pcsTypes.FullPc[] => others.filter((pc) => isFull(pc));

/** Frees one machine that draws nothing. */
function freeOne(c: Core): void {
  const { held } = c,
    all = fulls(held);
  if (all.length <= keptBeside(device())) {
    return;
  }
  const last = Math.max(...all.map((pc) => pc.leftAt ?? 0)),
    now = performance.now(),
    pc = all.find((x) => {
      const at = farNow(c, x),
        stays = (x.leftAt ?? 0) === last && last > 0;
      return (
        !stays &&
        at?.whole === true &&
        at.fits &&
        at.near < FREE &&
        held.lamps !== x.m &&
        !hovered(x.id) &&
        now - Math.max(x.leftAt ?? 0, x.cameAt ?? 0) > REST_MS
      );
    });
  if (pc) {
    const { m, chips } = pc,
      husk = new Husk(m);
    takeSeat(held, m, husk);
    freeMachine(c, { m, chips });
    Object.assign(pc, { m: husk, chips: null });
  }
}

/** One frame of them, after the far PCs' own (`farStep`). */
export function huskStep(c: Core): void {
  freeOne(c);
  wakeOne(c);
}

/** Has the page machines enough for now? Some of them are freed soon, as they draw from afar. (A place in the room stays empty no longer than `WAIT_MS` for that.) */
export const crowded = (c: Core): boolean => {
  const all = fulls(c.held),
    last = Math.max(...all.map((pc) => pc.cameAt ?? 0));
  return (
    all.length >= MOST &&
    performance.now() - last < WAIT_MS &&
    all.some((pc) => farNow(c, pc) !== null || willBeFar(c, pc))
  );
};
