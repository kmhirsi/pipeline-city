// The board's hardware that stands up off the flat PCB, shared by the live board (machine3d.ts) and the showcase (showcase.ts): the rear I/O
// (the connectors behind the shield and their cover by the tier's skin; the table of the ports is `layout/ioPorts.ts`), and the slot hardware (PCIe armour and
// latches, the CPU socket's load frame and lever). The builders: `boardHw/`.
export { ioCover } from './boardHw/cover';
export type { IoFeatures } from '../layout/ioPorts';
export { ioShells, ioStacks } from './boardHw/shells';
export { LEVER_OPEN, slotHardware } from './boardHw/slots';
