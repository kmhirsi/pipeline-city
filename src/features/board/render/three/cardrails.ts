// A card's power rails as they light (nictrace.ts): the wide runs of the regulator's side on the component face, each by the watts the card draws. They light in the power view alone, by
// the one rule the motherboard's rails keep (`railLight`, tracelight/railsight.ts); everywhere else they are plain copper. Pure.
import type { Snapshot } from '@/worker/protocol';
import { machineLive } from '@/core/render/fanmotor';
import { mkLane } from '../wiring/routes';
import type * as niccopperTypes from './niccopper';
import type { LitLane } from './tracelight/ribbon';

/** The nets that carry power on a card's face: the rails and the regulators' switching nodes. */
const RAIL = /^(?:VCORE|V1P8|\+3V3|SW\d)$/u;
/** The light keeps inside a rail's edges, so they stay copper (the share of its width to each side). */
const INSIDE = 0.36;

/** The rails among a card's runs, moved east by `off` (the card's band of the shared drawing). */
export const railsOf = (traces: readonly niccopperTypes.Trace[], off: number): LitLane[] =>
  traces
    .filter((t) => t.layer === 'top' && RAIL.test(t.net))
    .map((t) => ({ lane: mkLane(t.pts.map(([x, y]) => [x + off, y])), half: t.w * INSIDE, pair: 0 }));

/** How brightly each slot's rails glow (0 to 1): by the card's draw against the supply's budget, on the motherboard's own scale; none while no current flows. */
export function railLevels(s: Snapshot | null): Map<string, number> {
  if (!s || !machineLive(s) || s.power.tripped || s.power.budgetW <= 0) {
    return new Map();
  }
  return new Map(
    s.devices
      .filter((d) => d.slot.startsWith('pcie') && !d.burnt)
      .map((d) => [d.slot, Math.min(1, Math.sqrt(d.powerW / s.power.budgetW) * 1.15)]),
  );
}
