// Which part goes into which slot: the slot's type, its size, and what a server refuses. Pure.
import type { SlotInfo } from './board';
import { isServerPart, pcieLabel } from './specs';
import type * as specsTypes from './specs';

/** A slot of type `have` takes a device that needs `need`: same type, an ATX+ connector taking a plain ATX PSU, or a server's drive bay (its caddy takes both kinds of drive). */
export function slotAccepts(have: specsTypes.SlotType, need: specsTypes.SlotType): boolean {
  return (
    have === need ||
    (have === 'atx-plus' && need === 'atx') ||
    (have === 'drive-bay' && (need === 'sata' || need === 'm2'))
  );
}

/** A spinning disk is a 3.5-inch drive: too big for the 2.5-inch caddy of a server's drive bay. */
const tooBigForCaddy = (slot: SlotInfo, spec: specsTypes.DeviceSpec): boolean =>
  slot.type === 'drive-bay' && spec.kind === 'storage' && spec.seekByDistance === true;

const lacksEcc = (slot: SlotInfo, spec: specsTypes.DeviceSpec): boolean =>
  slot.ecc === true && spec.kind === 'ram' && spec.ecc !== true;

const tooLong = (slot: SlotInfo, spec: specsTypes.DeviceSpec): boolean =>
  slot.short === true && (spec.kind === 'gpu' || spec.kind === 'npu');

/** Does `spec` fit the slot's size: a card narrow enough for its lanes, a fan of the spot's size, a stick and a drive that a server takes? (Always, for a slot without a limit.) */
export const slotFits = (slot: SlotInfo, spec: specsTypes.DeviceSpec): boolean =>
  (slot.width === undefined || (spec.pcieWidth ?? 1) <= slot.width) &&
  (slot.size === undefined || ('size' in spec && spec.size === slot.size)) &&
  !lacksEcc(slot, spec) &&
  !tooLong(slot, spec) &&
  !tooBigForCaddy(slot, spec);

/** Why `spec` does not go into `slot`, or null if it does. */
export function slotRefusal(slot: SlotInfo, spec: specsTypes.DeviceSpec): string | null {
  if (!slotAccepts(slot.type, spec.slot)) {
    return `${spec.name} needs a ${spec.slot} slot, "${slot.id}" is ${slot.type}`;
  }
  if (lacksEcc(slot, spec)) {
    return `${spec.name} has no error correction: a server takes ECC memory only`;
  }
  if (tooLong(slot, spec)) {
    return `${spec.name} is too long for the short chassis: it takes network cards only`;
  }
  if (tooBigForCaddy(slot, spec)) {
    return `${spec.name} is a 3.5-inch disk: it is too big for the server's 2.5-inch bays`;
  }
  if (slot.size !== undefined && !slotFits(slot, spec)) {
    return `${spec.name} does not fit: "${slot.id}" takes a ${slot.size} mm fan`;
  }
  if (!slotFits(slot, spec)) {
    return `${spec.name} needs a ${pcieLabel(spec.pcieWidth ?? 1)} slot, "${slot.id}" is only ${pcieLabel(slot.width ?? 1)}`;
  }
  return null;
}

/** What a server takes in place of a desktop part, by the slot that the part needs. */
const SERVER_TAKES: Partial<Record<specsTypes.SlotType, string>> = {
  cpu: 'is a desktop processor: the sockets of a server take server processors',
  cooler: 'is too tall for a server: it takes passive heatsinks, and its fan wall blows through them',
  atx: 'is a desktop supply: a server takes hot-swap supplies in its bays',
  'atx-plus': 'is a desktop supply: a server takes hot-swap supplies in its bays',
  fan: 'does not fit the fan wall: a server takes 80 mm hot-swap fans',
};

/** Why a part belongs to the other kind of machine (a desktop part in a server, a server part in a PC), or null. */
export function otherMachine(server: boolean, spec: specsTypes.DeviceSpec): string | null {
  if (!server) {
    return isServerPart(spec) ? `${spec.name} goes into a server only` : null;
  }
  const why = SERVER_TAKES[spec.slot];
  return why === undefined ? null : `${spec.name} ${why}`;
}
