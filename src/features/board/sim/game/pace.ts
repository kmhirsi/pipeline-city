// The pace of a machine that is not in view (features/cpu/MULTICORE.md "A machine out of view runs at a learned pace"): what the pacer asks the game.

import type { Game } from '@/worker/game/game';
import { Pacer } from '../../../cpu/sim/pace/pacer';
import { workloadOf } from '../../../os/sim/workload';
import { engineConfigFor } from '../apply';
import { cpuShape, sticksBySocket } from '../sockets';

/** All that decides how fast the pipelines go: the engine and its memory, the cores, and the sticks of each processor. */
const hardwareOf = ({ board }: Game): string =>
  JSON.stringify([engineConfigFor(board), cpuShape(board), sticksBySocket(board).map((s) => s.length)]);

/** The pacer of machine `g`. Its paces are the business's: two machines with the same processor and memory learn together. */
export function pacerFor(g: Game): Pacer {
  return new Pacer({
    get machine() {
      return g.machine;
    },
    workloadOf: (c) => workloadOf(g, c),
    table: () => g.biz.paces.table(hardwareOf(g)),
  });
}

/** Before each tick of a machine that runs. A business of one machine has nothing out of view, so nothing is learned there. */
export function paceTick(g: Game): void {
  const { biz } = g;
  if (biz.pacing && biz.machines.length > 1) {
    g.pacer.begin(biz.inView !== g);
  }
}
