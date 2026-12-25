import { Mesh, PerspectiveCamera, Scene } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { powerLens } from '@/app/hover';
import { must } from '@/core/render/must';
import { BusFlow } from '../../wiring/busflow';
import { BUS_ROLE } from '../../wiring/busmap';
import { buildBuses } from '../../wiring/routes';
import { BoardLight, litLanes } from './boardlight';
import { RAIL_FADE_MS, railLight } from './railsight';
import { TraceLight } from './tracelight';

const view = { cam: new PerspectiveCamera(), pxH: 900, halo: true };
const buses = buildBuses();
const core = must(
  buses.find((b) => b.id === 'vcore'),
  'vcore',
);
const power: NonNullable<Parameters<BoardLight['frame']>[0]>['power'] = [
  { bus: core, lanes: core.lanes, hold: 0.8, dir: 1, color: '#fff', power: true, stream: false, nextAt: 0 },
];
/** The real time of the test's next frame: the rails' clock is one for the whole app, so it only goes on. */
let now = 1000;

function setup() {
  const scene = new Scene(),
    light = new BoardLight(scene, 1),
    flow = new BusFlow();
  light.setBuses(buses);
  const mesh = () => must(scene.children[0], 'the light');
  const step = (on: boolean, ms: number) => {
    now += ms;
    light.frame({ flow, power }, { t: now, on, now }, view);
  };
  const send = () => flow.send({ lanes: must(buses[0], 'bus').lanes, dir: 1, color: '#fff', now, w: 9 });
  return { scene, light, flow, mesh, step, send };
}

afterEach(() => {
  powerLens.value = false;
  now += 10_000;
  railLight(now);
  now += 10_000;
});

describe('the lanes that can light', () => {
  it('leaves out the dark buses and the rail on the inner layer', () => {
    const lit = new Set(litLanes(buses).map((l) => l.lane));
    const seen = new Set(buses.filter((b) => b.lanes.some((l) => lit.has(l))).map((b) => b.id));
    expect(seen).toContain('vcore');
    expect(seen).not.toContain('pwrpcie');
    expect([...seen].map((id) => BUS_ROLE[id])).not.toContain('dark');
  });
});

describe('the board light', () => {
  it('is one mesh, made again only for other buses', () => {
    const { scene, light, mesh } = setup();
    const first = mesh();
    light.setBuses(buses);
    expect(mesh()).toBe(first);
    light.setBuses([...buses]);
    expect(mesh()).not.toBe(first);
    expect(scene.children).toHaveLength(1);
    expect(mesh()).toBeInstanceOf(Mesh);
  });
  it('draws nothing for a machine that runs with no message on its way, and lights for one', () => {
    const { mesh, step, send } = setup();
    step(true, 0);
    expect(mesh().visible).toBe(false);
    send();
    step(true, 16);
    expect(mesh().visible).toBe(true);
  });
  it('goes dark at once when the machine stops', () => {
    const { flow, mesh, step, send } = setup();
    powerLens.value = true;
    step(true, 0);
    send();
    step(false, 16);
    expect(flow.busy).toBe(false);
    expect(mesh().visible).toBe(false);
  });
  it('puts no level on a rail outside the power view, fades it in with the view, and puts it out after', () => {
    const spy = vi.spyOn(TraceLight.prototype, 'setPower');
    const { step } = setup();
    step(true, 0);
    step(true, 500);
    expect(spy).not.toHaveBeenCalled();
    powerLens.value = true;
    step(true, 0);
    step(true, RAIL_FADE_MS);
    expect(spy.mock.lastCall?.[1]).toBeCloseTo(0.8);
    powerLens.value = false;
    step(true, 0);
    step(true, RAIL_FADE_MS);
    expect(spy.mock.lastCall?.[1]).toBe(0);
    spy.mockClear();
    step(true, 16);
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });
});
