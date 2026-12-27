// What the two modules' views share (helperview.ts): where a die lies on its chip, and the packets on the module's own copper.

import { Container, Graphics } from 'pixi.js';
import type { Theme } from '@/core/render/theme';
import type { Rect } from '@/features/cpu/render/core/cpuplan';
import * as diepulse from '@/features/cpu/render/die/diepulse';
import type { HelperView as HelperSnap } from '../sim/view';
import { laneOf } from './helpergeo';
import type * as geoTypes from './helpergeo';
import type { Key } from './helperpen';

export interface Module {
  root: Container;
  /** The width of the die the fade goes by, board units. */
  side: number;
  feed: (s: HelperSnap | null) => void;
  advance: (ms: number) => void;
  /** `words`: how much of the texts shows. */
  frame: (now: number, words: number) => void;
}

/** A die `w` wide in its own units, laid over the rect `r` of its chip. */
export function lay(die: Container, r: Rect, w: number): Container {
  die.position.set(r.x, r.y);
  die.scale.set(r.w / w);
  return die;
}

/** A packet of the die's tools is drawn for die units: on the board it is this much smaller. */
const COPPER = 0.9;

/** The packets on the module's copper: a net's top run, then its run on the inner layer. */
export class ModuleCopper {
  readonly root = new Container();
  private readonly trailG = new Graphics();
  private readonly packetG = new Graphics();
  private readonly trails = new Map<string, diepulse.Trail>();
  private packets: diepulse.Packet[] = [];

  constructor(
    private readonly T: Theme,
    private readonly nets: readonly geoTypes.HelperNet[],
  ) {
    this.root.scale.set(COPPER);
    this.root.addChild(this.trailG, this.packetG);
  }

  send(id: string, o: { back?: boolean; t0: number; dur: number; color: Key }): void {
    const net = this.nets.find((n) => n.id === id);
    if (!net) {
      return;
    }
    const way = [...net.top, ...(net.under ?? []).slice(1)];
    for (let k = 0; k < net.lanes; k++) {
      const pts = laneOf({ lanes: net.lanes, pts: way }, k).map(([x, y]): geoTypes.Pt => [x / COPPER, y / COPPER]);
      const { packet, trail } = diepulse.packetOn(
        { id, pts, lanes: 1 },
        { reverse: o.back === true, t0: o.t0, dur: o.dur, color: this.T[o.color] },
      );
      this.packets.push(packet);
      this.trails.set(`${id}.${k}`, trail);
    }
  }

  frame(now: number): void {
    diepulse.drawTrails(this.trailG, this.trails, { now, zoom: 1 });
    this.packets = diepulse.drawPackets(this.packetG, this.packets, { now, zoom: 1, ink: this.T.ink });
  }
}
