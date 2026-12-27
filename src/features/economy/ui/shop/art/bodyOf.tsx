import type { JSX } from 'preact';
import * as boardSim from '@/features/board/sim/specs';
import { getIspSpec, getRouterSpec } from '@/features/network/sim/specs';
import { getOsSpec } from '@/features/os/sim';
import { PlanPlate, RouterArt } from './network';
import { placedArt } from './placed';
import { specArt } from './specArt';
import { Board, OsDisc } from './system';

/** The drawing for an id (a board tier, an OS, a router, an ISP plan, a rack, a thing for the room or a device); null for an unknown one. */
export function bodyOf(id: string): JSX.Element | null {
  const bm = /^board(?<tier>\d+)$/u.exec(id);
  if (bm !== null) {
    return <Board tier={Number(bm[1])} />;
  }
  const os = getOsSpec(id);
  if (os !== undefined) {
    return <OsDisc tier={os.tier} />;
  }
  const router = getRouterSpec(id);
  if (router !== undefined) {
    return <RouterArt tier={router.tier} />;
  }
  const isp = getIspSpec(id);
  if (isp !== undefined) {
    return <PlanPlate tier={isp.tier} down={isp.downMbps} />;
  }
  const spec = boardSim.getSpec(id);
  return spec === undefined ? placedArt(id) : specArt(spec);
}
