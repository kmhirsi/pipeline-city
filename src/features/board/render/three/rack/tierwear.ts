// A part of another tier comes into a server (docs/render/rack.md "The tiers"): its own model takes the place of the old one, while nobody sees either.
import type * as threeTypes from 'three';
import type * as hotswapTypes from './hotswap';
import type * as insideTypes from './inside';
import type * as kitTypes from './kit';
import type * as overlayTypes from './overlay';
import type * as tiersTypes from './tiers';

/** What stands in the server now: its looks by the place, the models under its lid (null: none built), those that come out of it without the lid. */
interface Standing {
  parts: tiersTypes.OwnParts;
  inside: insideTypes.Inside | null;
  swap: hotswapTypes.HotSwap;
  L: kitTypes.Looks;
}
/** What is new in it, and which of that an overlay lights. */
interface New {
  roots: threeTypes.Object3D[];
  glows: overlayTypes.Glows[];
}

export const isHot = (row: tiersTypes.TierRow): row is 'psu' | 'drive' => row === 'psu' || row === 'drive';

/** The part of the place `k` looks like `visual` now; null: none is there. Returns what is new; null: nothing changed. */
export function refit(
  { parts, inside, swap, L }: Standing,
  { row, k }: { row: tiersTypes.TierRow; k: number },
  visual: string | null,
): New | null {
  const hot = isHot(row);
  if (row === 'drive') {
    swap.fill(k, visual !== null);
  }
  // (an empty place under a built lid keeps the model that went out: no picture shows it)
  if (parts[row][k] === visual || (visual === null && (hot || inside))) {
    return null;
  }
  parts[row][k] = visual;
  if (hot) {
    swap.refit(row, k);
  }
  const roots = !hot && inside && visual !== null ? inside.refit(row, k, { visual, L }) : [];
  if (row === 'fan' && inside) {
    swap.lights.fansAt(inside.parts.fan.map((f) => f.lamp));
  }
  const glow = { dimm: { kind: 'memory', gain: 0.8 }, heatsink: { kind: 'cpu', gain: 0.42 } } as const;
  return {
    roots,
    glows:
      row === 'dimm' || row === 'heatsink'
        ? roots.map((root) => ({ kind: glow[row].kind, gain: glow[row].gain, k, root }))
        : [],
  };
}
