/* oxlint-disable import/max-dependencies -- the motherboard's packets, lanes and colours on a server's board */
// The light in the copper between a server's processors and their memory (docs/render/rack.md "The dies"): the motherboard's own packets and colours on the lanes
// that `boardcopper.ts` paints. A reach for near memory runs between a processor and the stick that answers; one for far memory crosses the link too.
import { MIN_GAP } from '@/core/render/live/consts';
import type { Mesh } from 'three';
import { BusFlow } from '../../wiring/busflow';
import { busLight } from '../../wiring/buslight';
import { mkLane } from '../../wiring/lane';
import type { Lane } from '../../wiring/types';
import { TraceLight } from '../tracelight/tracelight';
import { TOP_Z } from './boardkit';
import { WIDE, linkLanes, stickLanes } from './boardcopper';
import type * as nearTypes from './near';
import { mm } from './plan';
import { DIMMS } from './serverplan';

/** A reach for memory: the socket whose processor asks, the memory slot that answers, and whether it is a store. */
interface Reach {
  from: number;
  slot: number;
  write: boolean;
}
/** The picture's pixel ratio and whether the glow beside the copper is drawn (`LightEye`), and how much of the light shows. */
interface Shown {
  dpr: number;
  halo: boolean;
  alpha: number;
}

/** Every third lane of a bus: all of them side by side read as a plate of light. */
const lanesOf = (lines: ReturnType<typeof stickLanes>): Lane[] =>
  lines.filter((_, i) => i % 3 === 1).map((pts) => mkLane(pts.map(([x, y]) => [mm(x), mm(y)])));

export class MemLight {
  /** In board space. */
  readonly mesh: Mesh;
  readonly flow = new BusFlow();
  private readonly sticks = DIMMS.map((_, n) => lanesOf(stickLanes(n)));
  private readonly link = lanesOf(linkLanes());
  private readonly light: TraceLight;
  /** When each stick's lanes last had a packet. */
  private readonly last = DIMMS.map(() => -Infinity);

  constructor() {
    this.light = new TraceLight({
      lanes: [...this.sticks.flat(), ...this.link].map((lane) => ({ lane, half: mm(WIDE) / 2, pair: 0 })),
    });
    const { mesh } = this.light;
    mesh.position.z = TOP_Z + 2;
    mesh.visible = false;
    mesh.name = 'server memory light';
    this.mesh = mesh;
  }

  /** A processor reaches for a stick at the light's clock `now` (ms): what is read runs to the processor, what is written from it. A stick's lanes take one packet every `MIN_GAP` ms. */
  reach({ from, slot, write }: Reach, now: number): void {
    const lanes = this.sticks[slot],
      home = Math.floor(slot / 4),
      dir = write ? 1 : -1;
    if (!lanes || now - (this.last[slot] ?? 0) < MIN_GAP) {
      return;
    }
    this.last[slot] = now;
    const mem = { lanes, dir, color: busLight('mem'), now, w: mm(WIDE) };
    if (home === from) {
      this.flow.send(mem);
      return;
    }
    // (the link's lanes run from the first processor to the second)
    const link = { ...mem, lanes: this.link, color: busLight('pcie'), dir: (from === 0 ? 1 : -1) * dir },
      [first, second] = write ? [link, mem] : [mem, link];
    this.flow.send({ ...second, delay: this.flow.send(first) });
  }

  /** Per frame at the light's clock `now` (ms). */
  frame(now: number, { cam, H }: nearTypes.View, { dpr, halo, alpha }: Shown): void {
    const { flow, light, mesh } = this;
    flow.step(now);
    mesh.visible = alpha > 0.01 && flow.busy;
    if (mesh.visible) {
      light.frame(flow, now, { cam, pxH: H * dpr, halo });
      light.u.uGain.value = alpha;
    }
  }

  dispose(): void {
    this.light.dispose();
    this.flow.g.destroy({ children: true });
  }
}
