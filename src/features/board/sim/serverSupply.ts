// The supplies of a server on the wall: how they share its load, and what each one loses on the way (docs/SERVER_RACK.md "The ladder of server parts"). Pure.
import type * as boardTypes from './board';
import { installedSupplies, supplyWatts } from './boardPower';
import type * as boardPowerTypes from './boardPower';
import type * as specsTypes from './specs';
import type * as thermalCoreTypes from './thermalCore';

/** What a supply of a server loses while it gives `loadW`, W: a part of its own, a share of the load, and the heat of its wires by the square of the current. */
export const supplyLoss = (spec: specsTypes.PsuSpec, loadW: number): number =>
  spec.idleW + (spec.loss?.line ?? 0) * loadW + ((spec.loss?.heat ?? 0) * loadW ** 2) / spec.watts;

/** What each supply of a server gives and loses: they share the load, each by its size. */
function supplyReports(
  board: boardTypes.Board,
  working: readonly boardPowerTypes.Supply[],
  totalW: number,
): thermalCoreTypes.SupplyReport[] {
  const all = supplyWatts(working);
  return installedSupplies(board).map(({ dev, spec }) => {
    const ok = working.some((s) => s.dev === dev);
    const loadW = ok ? (totalW * spec.watts) / all : 0;
    return { slot: dev.slot, watts: spec.watts, ok, loadW, lossW: loadW > 0 ? supplyLoss(spec, loadW) : 0 };
  });
}

interface ServerWallInput {
  board: boardTypes.Board;
  /** The supplies that work and have power. */
  working: readonly boardPowerTypes.Supply[];
  /** What the parts take from them, W. */
  totalW: number;
  devices: ReadonlyMap<string, thermalCoreTypes.DeviceThermal>;
}

/** The wall's side of a server: its supplies and what it takes in all. A supply warms by its own loss. */
export function serverWall({
  board,
  working,
  totalW,
  devices,
}: ServerWallInput): Pick<thermalCoreTypes.PowerReport, 'supplies' | 'wallW'> {
  const supplies = supplyReports(board, working, totalW);
  for (const { dev, spec } of installedSupplies(board)) {
    const st = devices.get(dev.id);
    const lossW = supplies.find((s) => s.slot === dev.slot)?.lossW ?? 0;
    if (st) {
      st.powerW = lossW;
      st.heatW = lossW;
      st.tempC += lossW / spec.thermal.mass;
    }
  }
  return { supplies, wallW: supplies.reduce((w, s) => w + s.lossW, totalW) };
}
