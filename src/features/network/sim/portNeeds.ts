// What a machine lacks for each type of client: the port table shows it, so the player sees which machine can take which clients.
import { deviceSpec } from '../../board/sim';
import * as levels from '../../economy/sim/levels';
import type { Game } from '@/worker/game/game';
import * as ports from './ports';

type Lacks = Partial<Record<ports.ClientType, levels.Need[]>>;

/** The needs of the jobs that clients send by themselves at this level (a storage contract is taken by hand, for one machine). */
const needsOf = (classes: readonly string[], level: number): levels.Need[] =>
  classes
    .map((id) => levels.jobClass(id))
    .filter((c) => c !== undefined && c.contract !== true && c.firstLevel <= level)
    .flatMap((c) => c?.needs ?? []);

/** The parts and the software it lacks. The network link is left out: without it no client at all comes (`MachineSummary.offline`). */
export function lacksOf(g: Game): Lacks {
  const have = g.capsWith(true);
  const out: Lacks = {};
  for (const { id, classes } of ports.CLIENT_PORTS) {
    const missing = needsOf(classes, g.level).filter((n) => !levels.needsMet([n], have).ok);
    if (missing.length > 0) {
      out[id] = missing;
    }
  }
  return out;
}

/** The types it can do, but slowly, for want of the part that is made for them: the sums with no maths chip, and from the level of the AI jobs Compute with no AI card. */
export function slowOf(g: Game): ports.ClientType[] {
  const card = g.board.devices.some((d) => d.burnt !== true && deviceSpec(d).kind === 'npu'),
    ai = (levels.jobClass('npu')?.firstLevel ?? 0) <= g.level;
  return [...(g.fpuFitted() ? [] : ['maths' as const]), ...(ai && !card ? ['compute' as const] : [])];
}
