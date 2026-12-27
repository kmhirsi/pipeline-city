// The LAN lead's still part (machine3d.ts, the LAN lead): from the router's jack to the column and along it in its clips, to where the player's end begins.
import { Group } from 'three';
import { holders } from '../cableholds3d';
import { lanRun, runEnd } from '../roomruns';
import { routerSolids } from '../roomwall';
import { routerTier } from '../studiowall3d';
import { cableMesh, hangPts } from '../wires3d';
import { riseOf } from './bench';
import { nth } from './keys';
import { routerEnd } from './lan-ends';
import type * as endsTypes from './lan-ends';
import type { Env, Jack, Object3D, Outside, RopeEnd, V3 } from './types';

/** What the lead meets over the desk: the studio's wall and floor, or the desk, the wall, and the router on its shelf. */
export const lanEnv = (o: Outside): Env =>
  o.stage ??
  (o.bench && o.room) ?? {
    planes: o.room.planes,
    solids: [...o.room.solids, ...routerSolids(routerTier(o.s.net?.router?.id))],
  };

/** The lead from the router as far as nothing moves it: its points (none on the studio's wall), where the player's end begins, and what makes the plug, the cord and the clips. */
interface RouterWay {
  run: V3[];
  from: RopeEnd;
  make: () => { root: Object3D };
}

/** The lead's way from the router: in the room it hangs from its plug to the column and goes along it in clips; on the studio's wall the player's end begins at the plug. */
export function routerWay(o: Outside, lead: endsTypes.Lead, now: Jack): RouterWay {
  if (o.bench) {
    const { bench } = o;
    return {
      run: bench.ways.lan,
      from: { at: bench.holes.lan, dir: [0, 1, 0] },
      make: () => ({ root: riseOf(bench.ways.lan, lead.look) }),
    };
  }
  const end = routerEnd(o, lead, now),
    out = nth(end.strands, 0);
  if (o.w) {
    return { run: [], from: out, make: () => ({ root: end.root }) };
  }
  const { look } = lead,
    held = lanRun(look.r),
    drop = hangPts(out, runEnd(held.pts, 'first'), {
      look,
      env: lanEnv(o),
      slack: 1.08,
      extra: 300,
      stiff: 0.4,
      n: 24,
    }),
    run = [...drop, ...held.pts];
  return {
    run,
    from: runEnd(held.pts, 'last'),
    make: () => ({ root: new Group().add(end.root, cableMesh(run, look), holders(held.holds)) }),
  };
}
