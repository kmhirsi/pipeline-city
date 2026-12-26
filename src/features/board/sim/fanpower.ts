// Which fans of a machine turn, from its board and its cables. The game's thermal step and the check for heat (`alerts/heat.ts`) read the same answer.
import { fanAir, fittedRadiator, mountFan, specOfDevice } from './board';
import type * as boardTypes from './board';
import type { Cables } from './cableList';
import { requireDefined } from './requireDefined';
import { basicFan, CASE_TIERS, caseMounts } from './specs';
import { UNFANNED_SHARE } from './thermal';
import type * as thermalTypes from './thermal';

/**
 * Which fans turn: the heatsinks' fans on their header's cable, and the case fans (a fan on the mount, its cable and the hub's, with the hub on the board's
 * SYS_FAN header). The board says which fans sit where.
 */
export function fanPowerOf(b: boardTypes.Board, c: Cables): thermalTypes.FanPower {
  const hub = c['sysfan'] === true;
  const rad = fittedRadiator(b);
  const radSpec = rad ? specOfDevice(rad.dev, 'radiator') : null;
  const flowOf = (m: string): number => {
    const f = mountFan(b, m);
    return f ? fanAir([f]) : 0;
  };
  const turns = (m: string): boolean => hub && c[`fan:${m}`] === true && flowOf(m) > 0;
  // The radiator spans every mount of its side: those fans are not case fans, they push air through it, and the more air they move the nearer it gets
  // to its full cooling (none: UNFANNED_SHARE of it; a basic fan on every mount: all of it).
  const mounts = caseMounts(b.caseTier).filter((m) => rad?.mounts.includes(m) !== true);
  const radAir = rad
    ? rad.mounts.filter((m) => turns(m)).reduce((a, m) => a + flowOf(m), 0) /
      (rad.mounts.length * basicFan(requireDefined(CASE_TIERS[b.caseTier], 'case tier').fanSize).airflow)
    : 0;
  const loopK =
    rad && radSpec && rad.dev.burnt !== true
      ? radSpec.coolingPerC * (UNFANNED_SHARE + (1 - UNFANNED_SHARE) * Math.min(1, radAir))
      : 0;
  const spinning = mounts.filter((m) => turns(m));
  // the radiator's own fans move air through the case too (they count for the areas' air, not as case fans)
  const radSpinning = rad ? rad.mounts.filter((m) => turns(m)) : [];
  const all = [...spinning, ...radSpinning];
  return {
    cpu: c['cpufan'] === true,
    vrm: c['vrmfan'] === true,
    ram: c['ramfan'] === true,
    caseFans: spinning.length,
    mounts: all,
    mountFlow: Object.fromEntries(all.map((m) => [m, flowOf(m)])),
    loopK,
    ...(rad ? { radSide: rad.side } : {}),
  };
}
