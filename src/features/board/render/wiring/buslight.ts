// The light's colour on each bus: one small palette that sits in the room's own (its blue evening, its violet strips, its warm lamp). Data runs cool,
// a step apart by where it goes; control is a dim pale grey, always weaker than data; power (lit in the power view alone) is the copper's own amber, the only warm colour.
import type { BusKind } from './types';

const ICE = '#6fd8ff',
  BLUE = '#5f8cff',
  VIOLET = '#9a66ff',
  MINT = '#7fe6c8',
  PALE = '#8d94ab',
  COPPER = '#ff8a34';

const LIGHT: Partial<Record<BusKind, string>> = {
  mem: ICE,
  pcie: BLUE,
  nvme: VIOLET,
  dmi: VIOLET,
  sata: VIOLET,
  usb: MINT,
  lan: MINT,
  phyl: MINT,
  video: MINT,
  pwr12: COPPER,
  pwrcpu: COPPER,
  vcore: COPPER,
  vdimm: COPPER,
  pwrpcie: COPPER,
};

/** The colour of a bus's light: memory ice, PCIe blue, storage and the chipset violet, the outside world (USB, network, display) mint, power copper, control pale. */
export const busLight = (id: BusKind): string => LIGHT[id] ?? PALE;
