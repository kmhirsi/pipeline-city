// The memory systems of a server with two processors, from its engine settings and the memory slots that are filled (features/cpu/SOCKETS.md).

import type * as enginesTypes from '../../cpu/sim/engines';
import { SocketLink } from '../../memory/sim/socketLink';
import { SocketMem } from '../../memory/sim/socketMem';
import type * as boardTypes from './board';
import { sticksBySocket } from './sockets';

/** What the way over the link and back adds to a memory access, as a share of what the sticks cost: far memory takes about 1.7 times as long as near memory. */
const LINK_SHARE = 0.7;
/** Cycles a line takes on the link. */
const LINE_CYCLES = 2;

/** One memory system for each of the two sockets, joined by the link. The defaults are the engine's own (engines/root.ts). */
export function socketMems(board: boardTypes.Board, cfg: enginesTypes.EngineConfig): readonly [SocketMem, SocketMem] {
  if (cfg.kind === 'ref' || cfg.kind === 'unpipelined') {
    throw new Error(`two processors need a shared cache, the ${cfg.kind} engine has none`);
  }
  const missPenalty = cfg.missPenalty ?? 4;
  const homes = sticksBySocket(board).flatMap((s, k) => (s.length > 0 ? [k] : []));
  const link = new SocketLink({
    latency: Math.ceil(missPenalty * LINK_SHARE),
    lineCycles: LINE_CYCLES,
    homes: homes.length > 0 ? homes : [0],
  });
  return SocketMem.pair(
    {
      lineBytes: cfg.cacheLineBytes ?? 16,
      missPenalty,
      l2Lines: cfg.l2Lines ?? 0,
      l2Penalty: cfg.l2Penalty ?? 2,
      dram: cfg.dram,
      module: cfg.module,
    },
    link,
  );
}
