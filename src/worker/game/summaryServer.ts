// What a server says about its own parts in the short account of a machine (`MachineSummary`): the ones that wear out, the dead ones, its drive sets and its air, and
// what any machine says about its heat. Plain helpers.

import { deviceSpec } from '../../features/board/sim';
import { machineHeat } from '../../features/board/sim/heat/advice';
import { heatOfModel } from '../../features/board/sim/heat/read';
import * as serverWear from '../../features/board/sim/serverWear';
import { fansOf } from '../../features/network/sim/controller';
import { setLabel } from '../../features/storage/sim/driveSet';
import type { Game } from './game';
import type { MachineSummary, MachineWarning } from './typesFleet';

type Part = Game['board']['devices'][number];

const placeOf = (d: Part): string => `the ${serverWear.nounOf(d)} in ${serverWear.placeName(d.slot)}`;

/** A part that wears out or wore out; null for any other. */
export function wearWarning(d: Part): MachineWarning | null {
  if (d.worn === undefined) {
    return null;
  }
  return d.burnt === true
    ? { kind: 'burnt', text: `${placeOf(d)} is dead: change it` }
    : { kind: 'wear', text: `${placeOf(d)} dies soon: ${serverWear.signOf(d) ?? deviceSpec(d).name}` };
}

export function setWarnings(g: Game): MachineWarning[] {
  return g.driveSets.flatMap((set): MachineWarning[] => {
    const name = setLabel(set);
    if (set.disk.state === 'failed') {
      return [{ kind: 'raid', text: `${name} lost its data` }];
    }
    return set.disk.state === 'degraded' ? [{ kind: 'raid', text: `${name} runs on with no protection` }] : [];
  });
}

/** Dead, about to die, or neither (null): what the lamp of a part says. */
function careOf(g: Game, d: Part): 'dead' | 'worn' | null {
  if (d.burnt === true) {
    return 'dead';
  }
  return serverWear.isWorn(d) || g.disks.get(d.id)?.mount === 'damaged' ? 'worn' : null;
}

/** What the lamps and the overlays of a server show, also while another machine is in view. Nothing for a PC. */
export function serverCare(g: Game): Pick<MachineSummary, 'care'> {
  if (g.kind !== 'server') {
    return {};
  }
  const inC = g.inletC(),
    { thermal } = g,
    cpus = g.board.devices.flatMap((d) => (deviceSpec(d).kind === 'cpu' ? [thermal.state(d.id)?.tempC ?? inC] : []));
  return {
    care: {
      bad: g.board.devices
        .flatMap((d) => {
          const care = careOf(g, d);
          return care ? [`${d.slot}=${care}`] : [];
        })
        .join(' '),
      fan: Math.round(100 * fansOf(g).speed) / 100,
      inC: Math.round(inC),
      outC: Math.round(inC + (g.powered ? thermal.air.cards.riseC : 0)),
      hotC: Math.round(Math.max(inC, ...cpus)),
    },
  };
}

/** Its hottest part, and what helps when that is near its limit. */
export function heatOf(g: Game): Pick<MachineSummary, 'heat'> {
  if (!g.powered) {
    return {};
  }
  const airCon = Boolean(g.biz.site.climate.airCon),
    heat = machineHeat(heatOfModel(g.thermal, { board: g.board, cables: g.cables, airCon }));
  return heat ? { heat } : {};
}
