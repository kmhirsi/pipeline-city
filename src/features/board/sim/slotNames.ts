// What the player reads for a slot: "memory slot" for `dimm`, "drive bay 3" for `drive-bay2`. An id or a type never shows in a text. Pure.
import type { SlotType } from './specTypes';

const NAMES: Record<SlotType, string> = {
  cpu: 'processor socket',
  dimm: 'memory slot',
  pcie: 'PCIe slot',
  sata: 'SATA drive bay',
  m2: 'M.2 slot',
  usb: 'USB port',
  cooler: 'cooler mount',
  display: 'monitor place',
  atx: 'power supply bay',
  'atx-plus': 'ATX+ power supply bay',
  'vrm-sink': 'VRM heatsink slot',
  'ram-sink': 'memory VRM heatsink slot',
  tpm: 'secure module slot',
  helper: 'helper module slot',
  radiator: 'radiator place',
  fan: 'fan spot',
  'socket-s': 'server processor socket',
  'heatsink-s': 'server heatsink place',
  'psu-bay': 'server supply bay',
  'fan-bay': 'server fan bay',
  'drive-bay': 'server drive bay',
};

/** The kind of slot, for "it needs a …" and "no free …". */
export const slotName = (type: SlotType): string => NAMES[type];

/** A machine has one of these at most: its place has no number. */
const ONE = new Set(['cpu', 'cooler', 'display', 'atx', 'atx-plus', 'vrm-sink', 'ram-sink', 'tpm', 'helper']);

const isType = (type: string): type is SlotType => Object.hasOwn(NAMES, type);

/** The places that are not `<slot type><number>`: the fan mounts and the radiator sides of the case. */
const CASE_PLACE: Record<string, string> = {
  front: 'front fan mount',
  top: 'top fan mount',
  rear: 'rear fan mount',
  'rad-front': 'radiator place at the front',
  'rad-top': 'radiator place at the top',
};

/** Where the player finds a part: "drive bay 3" for `drive-bay2`, "cooler fan spot 1" for `cooler0.fan0`. */
export function placeName(slot: string): string {
  const spot = /^(?<host>.+)\.fan(?<k>\d+)$/u.exec(slot)?.groups;
  if (spot) {
    return `${spot['host'] === 'cooler0' ? 'cooler' : 'heatsink'} fan spot ${Number(spot['k']) + 1}`;
  }
  // (`m20` is the first M.2 slot: the type ends in a digit too)
  const { type = slot, k = '' } = /^(?<type>m2|.*?)(?<k>\d+)$/u.exec(slot)?.groups ?? {};
  const name = CASE_PLACE[type] ?? (isType(type) ? NAMES[type].replace(/^server /u, '') : type);
  return k === '' || ONE.has(type) ? name : `${name} ${Number(k) + 1}`;
}
