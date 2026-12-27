// The motherboard's light in its copper: which lanes can light, and the glow of the power rails by their current, in the power view alone (`railsight.ts`).
// The packets are the live layer's (`Live.flow`); `TraceLight` draws it all in one draw.
import type * as threeTypes from 'three';
import type { Live } from '@/core/render/live';
import { busLight } from '../../wiring/buslight';
import { BUS_ROLE } from '../../wiring/busmap';
import { isPowerRun, pairOffset, strandWidth } from '../../wiring/copper';
import { ALWAYS, bundleGaps } from '../../wiring/thinning';
import type { Bus, Lane } from '../../wiring/types';
import { railLight } from './railsight';
import type { LitLane } from './ribbon';
import { TraceLight } from './tracelight';

/** How fast a power rail follows its current (s). */
const EASE_S = 0.3;

const lanesOf = (b: Bus): Lane[] => [...b.lanes, ...(b.taps?.flatMap((t) => t.lanes) ?? [])];

/** The lanes that can light: every bus with a role, but the slots' 12 V rail (on an inner layer). */
export const litLanes = (buses: readonly Bus[]): LitLane[] =>
  buses
    .filter((b) => BUS_ROLE[b.id] !== 'dark' && b.id !== 'pwrpcie')
    .flatMap((b) => {
      const lanes = lanesOf(b),
        gaps = isPowerRun(b.id) ? [] : bundleGaps(lanes);
      return lanes.map((lane, i) => ({
        lane,
        // (the light stays inside a power run's edges, so they stay copper)
        half: strandWidth(b) * (isPowerRun(b.id) ? 0.36 : 0.5),
        pair: pairOffset(b),
        gap: gaps[i] ?? ALWAYS,
      }));
    });

/** What the light reads of the live layer: the packets in flight and the power rails' current. */
type Feed = Pick<Live, 'flow' | 'power'>;

export interface LightView {
  cam: threeTypes.PerspectiveCamera;
  pxH: number;
  halo: boolean;
}

/** One frame: the flow's clock (ms), whether the machine runs, and the real time (ms) the rails' glow keeps. */
export interface LightStep {
  t: number;
  on: boolean;
  now: number;
}

export class BoardLight {
  private light: TraceLight | null = null;
  private buses: readonly Bus[] | null = null;
  /** Each rail's eased current. Empty: the rails are dark. */
  private readonly level = new Map<Lane, number>();
  private last = 0;

  constructor(
    private readonly scene: threeTypes.Object3D,
    private readonly z: number,
  ) {}

  /** The lanes of a scene (`busesNow`: the same list while the board is the same). */
  setBuses(buses: readonly Bus[]): void {
    if (buses === this.buses) {
      return;
    }
    this.buses = buses;
    this.light?.dispose();
    this.level.clear();
    this.light = new TraceLight({
      lanes: litLanes(buses),
      power: new Set(buses.filter((b) => isPowerRun(b.id)).flatMap((b) => lanesOf(b))),
      powerColor: busLight('vcore'),
    });
    this.light.mesh.position.z = this.z;
    this.light.mesh.visible = false;
    this.scene.add(this.light.mesh);
  }

  hide(): void {
    if (this.light) {
      this.light.mesh.visible = false;
    }
  }

  /** The rails at `shown` of their glow, each by its current. Dark rails cost nothing: they are put out once. */
  private rails(live: Feed, shown: number, now: number): void {
    const { light, level } = this;
    if (shown <= 0) {
      for (const lane of level.keys()) {
        light?.setPower(lane, 0);
      }
      level.clear();
      return;
    }
    const k = 1 - Math.exp(-Math.min(0.1, (now - this.last) / 1000) / EASE_S);
    this.last = now;
    for (const l of live.power) {
      for (const lane of l.lanes) {
        const v = level.get(lane) ?? l.hold,
          next = v + (l.hold - v) * k;
        level.set(lane, next);
        light?.setPower(lane, next * shown);
      }
    }
  }

  /** Per frame, on or off (`live` null: no board was built yet). */
  frame(live: Feed | null, { t, on, now }: LightStep, view: LightView): void {
    const { light } = this,
      shown = railLight(now);
    if (!light || !live) {
      return;
    }
    if (!on) {
      live.flow.clear();
    }
    this.rails(live, on ? shown : 0, now);
    light.mesh.visible = on && (shown > 0 || live.flow.busy);
    if (light.mesh.visible) {
      light.frame(live.flow, t, view);
    }
  }

  dispose(): void {
    this.light?.dispose();
    this.light = null;
  }
}
