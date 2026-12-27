// The battery supply's overlay (docs/render/rack.md "The overlays"): the energy as the power overlay's own lines (`power/flows.ts`). On the wall's power it runs from the
// inlet over the filter and the transfer relay to the outlets, and a little to the charger; on battery from the trays over the inverter and the transformer.
import type * as threeTypes from 'three';
import { levelOf } from '@/core/render/three/powerscale';
import { RACK_BATTERY } from '@/features/board/sim/rackbattery';
import { PowerFlows } from '../../power/flows';
import type * as netTypes from '../../power/net';
import { POWER_AT, onPowerDeck } from './batteryinside';
import { BATTERY_INLET, BATTERY_OUTLETS } from './batteryshell';
import { mm } from './parts';
import type { BatteryState } from './state';

type P = readonly [x: number, y: number, z: number];
export type Leg = 'wall' | 'out' | 'charge' | 'battery';
interface Run {
  leg: Leg;
  /** Its corners (mm, the supply's frame) in the order that the energy goes. */
  pts: P[];
  width: number;
}
/** The lines lie over the tallest part of the board, so nothing hides them (mm over the supply's floor). */
const OVER = 83;
/** A point over a stage of the board, off its middle by `dx` and `dy`. */
const stage = (name: keyof typeof POWER_AT, [dx, dy]: readonly [number, number] = [0, 0]): P => {
  const s = POWER_AT[name],
    { x, z } = onPowerDeck({ x: s.x + dx, y: s.y + dy });
  return [x, OVER, z];
};
/** Where the relays hand the power on, the rear's plugs, the trays' middles, the copper bars that join them to the board. */
const RELAY = stage('relay', [-32, 0]),
  REAR = -366,
  TRAYS = [-46, -157] as const,
  BARS: P = [50, OVER, -120];

/** The way from a tray's front to its connector, along the bay's wall to the copper bars. */
const trayWay = (tx: number): P[] => [[tx, OVER, -30], [tx, OVER, -330], [18, OVER, -330], [18, OVER, BARS[2]], BARS];

/** Every line of the supply. */
export function energyRuns(): Run[] {
  const { x, y } = BATTERY_INLET;
  return [
    {
      leg: 'wall',
      width: 3.4,
      pts: [
        [x, y, REAR],
        [x, OVER, REAR + 8],
        stage('filter', [30, 0]),
        stage('filter'),
        stage('relay', [20, 0]),
        RELAY,
      ],
    },
    ...BATTERY_OUTLETS.map((o): Run => ({
      leg: 'out',
      width: 1.8,
      pts: [RELAY, [30, OVER, -350], [o.x, OVER, -350], [o.x, o.y, REAR]],
    })),
    {
      leg: 'charge',
      width: 2.4,
      pts: [RELAY, stage('charger', [0, -26]), stage('charger', [0, 30]), BARS],
    },
    ...TRAYS.flatMap((tx): Run[] => [
      { leg: 'charge', width: 2.4, pts: trayWay(tx).toReversed() },
      { leg: 'battery', width: 3, pts: trayWay(tx) },
    ]),
    {
      leg: 'battery',
      width: 3.4,
      pts: [BARS, stage('inverter', [-40, 0]), stage('inverter'), stage('transformer'), stage('relay', [30, 0]), RELAY],
    },
  ];
}

/** What each leg carries (watts) in a state; null: it is dead because the wall is. */
export function legWatts({ mode, watts }: BatteryState): Record<Leg, number | null> {
  const { chargerWatts, efficiency } = RACK_BATTERY,
    charge = mode === 'charging' ? chargerWatts : 0;
  if (mode === 'off') {
    return { wall: 0, out: 0, charge: 0, battery: 0 };
  }
  return mode === 'battery'
    ? { wall: null, out: watts, charge: 0, battery: watts / efficiency.battery }
    : { wall: watts / efficiency.wall + charge, out: watts, charge, battery: 0 };
}

/** The power overlay's roles: the wall gives, the outlets use, what is between hands on. */
const ROLE = { wall: 'source', out: 'use', charge: 'hub', battery: 'hub' } as const;

export class PowerView {
  readonly flows: PowerFlows;
  private readonly runs = energyRuns();

  constructor() {
    const lines = this.runs.map(({ leg, pts, width }, k): netTypes.PowerLine => ({
      id: `${leg} ${k}`,
      cable: '',
      kind: 'trace',
      fade: 0,
      pts: pts.map(([x, y, z]) => [mm(x), mm(y), mm(z)]),
      width: mm(width),
      lift: mm(3),
      branch: false,
      tone: ROLE[leg],
      watts: () => 0,
      state: () => 'on',
    }));
    this.flows = new PowerFlows({
      lines,
      rings: [],
      nodes: [],
      seats: new Map(),
      wall: null,
      monitor: null,
      hub: null,
      psu: null,
    });
    this.flows.mesh.name = 'battery overlay';
  }

  show(s: BatteryState): void {
    const legs = legWatts(s),
      { runs } = this,
      watts = runs.map(({ leg }) => legs[leg]);
    this.flows.set(
      {
        level: new Float32Array(watts.map((w) => levelOf(w ?? 0, RACK_BATTERY.watts))),
        state: new Uint8Array(watts.map((w) => (w === null ? 2 : Number(w > 0)))),
        open: new Uint8Array(),
        nodeLevel: new Float32Array(),
        nodeState: new Uint8Array(),
        tags: [],
        parts: new Map(),
        roles: new Map(),
        warn: new Set(),
        refW: RACK_BATTERY.watts,
      },
      new Set(),
    );
  }

  /** `dt` seconds go by at the time `clock`; `cam`, `H`: the view and its height in pixels. */
  step(
    { dt, clock }: { dt: number; clock: number },
    { cam, H }: { cam: threeTypes.PerspectiveCamera; H: number },
  ): void {
    this.flows.frame(cam, H, { dt, clock, light: 1 });
  }

  dispose(): void {
    this.flows.dispose();
  }
}
