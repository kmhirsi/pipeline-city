// What of a server glows in an overlay (docs/render/rack.md "The overlays"): its processors under their heatsinks, its memory, its cards, its supplies.
import type * as hotswapTypes from './hotswap';
import type * as insideTypes from './inside';
import type * as overlayTypes from './overlay';

export const serverGlows = (
  { parts: { heatsink, cpu, memory, riser } }: insideTypes.Inside,
  swap: hotswapTypes.HotSwap,
): overlayTypes.Glows[] => [
  ...heatsink.map((p, k): overlayTypes.Glows => ({ kind: 'cpu', k, root: p.root, gain: 0.42 })),
  ...cpu.map((p, k): overlayTypes.Glows => ({ kind: 'cpu', k, root: p.shell, gain: 1 })),
  ...memory.glows().map(({ k, root }): overlayTypes.Glows => ({ kind: 'memory', k, root, gain: 0.8 })),
  ...riser.cards.flatMap((c, k): overlayTypes.Glows[] => (c ? [{ kind: 'card', k, root: c.root, gain: 0.8 }] : [])),
  ...([0, 1] as const).map((k): overlayTypes.Glows => ({ kind: 'supply', k, root: swap.supply(k).body, gain: 0.32 })),
];
