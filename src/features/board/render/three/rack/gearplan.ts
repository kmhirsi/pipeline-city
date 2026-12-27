// The plan of a rack's gear from the plain list of its devices (docs/render/rack.md "The gear"): what the list does not name because it is part of every rack.
// The half rack has its 1 unit power strip at the rear of a unit that nothing deep stands in, and the full rack a cable bar between its panel and its switch.
import { GEAR_UNITS } from './gearlist';
import type * as gearTypes from './gearlist';
import type * as layoutTypes from './gear/layout';
import type * as planTypes from './plan';

/** What the strip fits behind when no unit is free (a server and a battery supply reach to the rear). */
const LAST = ['patch', 'switch'] as const;

/** The unit of the half rack's strip: the highest one that is free or has a blank plate, so it stays there while servers come from the foot up. */
export function stripUnit(units: number, gear: readonly gearTypes.Gear[]): number | null {
  const at = (u: number): gearTypes.Gear | undefined =>
      gear.find((g) => u >= g.unit && u < g.unit + GEAR_UNITS[g.kind]),
    all = Array.from({ length: units }, (_, k) => units - k),
    free = all.find((u) => (at(u)?.kind ?? 'blank') === 'blank');
  return free ?? LAST.flatMap((kind) => all.filter((u) => at(u)?.kind === kind))[0] ?? null;
}

/** The one free unit between the patch panel and the switch under it, or null. */
function barUnit(gear: readonly gearTypes.Gear[]): number | null {
  const of = (kind: gearTypes.GearKind): number => gear.find((g) => g.kind === kind)?.unit ?? 0,
    unit = of('patch') - 1;
  return unit > 0 && of('switch') === unit - 1 && !gear.some((g) => g.unit === unit) ? unit : null;
}

/** The gear of the rack `rack`, whose leads go out by `ways`. */
export function gearPlanOf(
  rack: planTypes.RackPlan,
  gear: readonly gearTypes.Gear[],
  ways: layoutTypes.GearPlan['ways'],
): layoutTypes.GearPlan {
  const more = ways.b ? barUnit(gear) : stripUnit(rack.units, gear),
    items = gear.map(({ unit, kind, chassis }): layoutTypes.GearItem => ({
      unit,
      kind: kind === 'patch' ? 'panel' : kind,
      ...(chassis ? { chassis } : {}),
    }));
  return {
    rack,
    ways,
    gear: more === null ? items : [...items, { unit: more, kind: ways.b ? 'bar' : 'strip' }],
  };
}
