// What a server says about its own parts in the short account of a machine (`MachineSummary`): the ones that wear out, the dead ones and its drive sets. Plain helpers.

import { deviceSpec } from '../../features/board/sim';
import * as serverWear from '../../features/board/sim/serverWear';
import { setLabel } from '../../features/storage/sim/driveSet';
import type { Game } from './game';
import type { MachineWarning } from './typesFleet';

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
