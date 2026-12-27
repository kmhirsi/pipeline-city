// The inside of a server in steps (docs/render/rack.md "The cost"): the board and all on it, then what stands behind the drives and in the supplies.
import type * as hotswapTypes from './hotswap';
import { insideSteps } from './inside';
import type * as insideTypes from './inside';
import type * as kitTypes from './kit';

export function* insideWork(
  fit: Parameters<typeof insideSteps>[0],
  L: kitTypes.Looks,
  swap: hotswapTypes.HotSwap,
): Generator<void, insideTypes.Inside> {
  const inside = yield* insideSteps(fit, L);
  yield;
  swap.cage();
  for (const k of [0, 1] as const) {
    yield;
    swap.supply(k);
  }
  return inside;
}
