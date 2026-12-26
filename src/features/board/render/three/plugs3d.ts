// The plugs of the cables the player moves at the PC's end (and the video cable's at the monitor), as real ones: an HDMI plug (hdmiplug3d.ts), an
// RJ45 (8P8C) plug (rj45plug3d.ts), a QSFP+ plug (the end of a 40GBASE-CR4 lead), an adapter (a QSFP+ cage's end of an RJ45 lead: the lead between
// unlike ports, the RJ45 plug in the adapter's mouth; qsfpplug3d.ts) and a Swiss mains (type 12) plug (swissplug3d.ts), built `k` units a mm. Their
// sizes and fits are in plugspec3d.ts. Each is built round its own z axis: the socket's mouth at z = -l, the cable leaving at z = 0 (`seatPlug`,
// cablerig3d.ts, stands one in its seat), the part that goes into the socket ahead of the mouth (hidden when it is seated, seen when it lies
// loose); its long side along x, its keyed side (HDMI's cut corners, the RJ45's latch) at -y. Every live socket (a card's, the
// monitor's, the board's rear HDMI and RJ45) is real size and takes a real plug, so a lead's plug is the same at each. Only the room's router stands a
// little smaller: its plugs' tips fit its jacks, and their boots keep a real plug's proportion to the cable (`bootScale`).
export { hdmiPlug } from './hdmiplug3d';
export {
  ADAPTER,
  HDMI,
  QSFPM,
  RJ45,
  adapterLength,
  hdmiReal,
  qsfpAt,
  qsfpLength,
  qsfpReal,
  rj45Jack,
  rj45Length,
  rj45Real,
} from './plugspec3d';
export type { PortKind } from './plugspec3d';
export { adapterPlug, cagePlug, qsfpPlug } from './qsfpplug3d';
export { rj45Plug } from './rj45plug3d';
export { SWISS, T13, lozenge, swissEngage, swissLength, swissPlug, swissReal } from './swissplug3d';
