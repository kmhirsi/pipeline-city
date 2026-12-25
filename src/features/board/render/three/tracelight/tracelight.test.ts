import { PerspectiveCamera } from 'three';
import { describe, expect, it } from 'vitest';
import { BusFlow, FADE_MS } from '../../wiring/busflow';
import { buildBuses, mkLane } from '../../wiring/routes';
import { litLanes } from './boardlight';
import { ribbon } from './ribbon';
import { SLOTS } from './shaders';
import { TraceLight } from './tracelight';

const lane = mkLane([
  [0, 0],
  [100, 0],
  [100, 100],
]);
const power = mkLane([
  [0, 50],
  [80, 50],
]);
const view = { cam: new PerspectiveCamera(), pxH: 1000, halo: true };
const lanes = [lane, power].map((l) => ({ lane: l, half: 2, pair: 0 }));

/** A light on the two lanes, and its table's row `i` (its own numbers, then 4 a packet). */
function setup() {
  const light = new TraceLight({ lanes, power: new Set([power]) });
  const cols = 4 * (1 + SLOTS);
  const row = (i: number): number[] => [...light.data.subarray(i * cols, (i + 1) * cols)];
  return { light, row, flow: new BusFlow() };
}
const send = { dir: -1, color: '#ff0000', w: 9 };

describe('the ribbon', () => {
  it('runs along each lane in the world, y up, with arc lengths from end to end', () => {
    const r = ribbon([{ lane, half: 2, pair: 0 }]),
      n = r.position.length / 3;
    expect(r.position.slice(-3)).toStrictEqual([100, -100, 0]);
    expect(r.way[0]).toBe(0);
    expect(r.way[4 * (n - 1)]).toBeCloseTo(lane.len);
    expect(Math.max(...r.index)).toBe(n - 1);
  });
  it('is one mesh of a sane size for every lane of the board that can light', () => {
    const lit = litLanes(buildBuses()),
      r = ribbon(lit);
    expect(lit.length).toBeGreaterThan(50);
    expect(r.position.every((x) => Number.isFinite(x))).toBe(true);
    expect(r.index.length / 3).toBeLessThan(60_000);
  });
});

describe('the light in the copper', () => {
  it('puts a message on its lane, and nothing on the others', () => {
    const { light, row, flow } = setup();
    const dur = flow.send({ ...send, lanes: [lane], now: 5000 });
    light.frame(flow, 5000, view);
    expect(row(0).slice(4, 8)).toStrictEqual([0, dur, -1, 0xff_00_00]);
    expect(row(0)[3]).toBeGreaterThan(dur + FADE_MS);
    expect(row(1).slice(4)).toStrictEqual(Array.from({ length: 4 * SLOTS }, () => 0));
  });
  it('keeps the newest messages of a full lane', () => {
    const { light, row, flow } = setup();
    for (let i = 0; i < SLOTS + 2; i++) {
      flow.send({ ...send, lanes: [lane], now: i });
    }
    light.frame(flow, 0, view);
    const starts = Array.from({ length: SLOTS }, (_, k) => row(0)[4 * (k + 1)]);
    expect(starts).toStrictEqual(Array.from({ length: SLOTS }, (_, k) => SLOTS + 1 - k));
  });
  it('takes the messages out when the flow is cleared', () => {
    const { light, row, flow } = setup();
    flow.send({ ...send, lanes: [lane], now: 0 });
    light.frame(flow, 0, view);
    flow.clear();
    light.frame(flow, 10, view);
    expect(row(0)[5]).toBe(0);
  });
  it('keeps a power run a power run at no current, and sends no new table for a tiny change', () => {
    const { light, row } = setup();
    expect(row(1)[1]).toBeLessThan(0);
    light.setPower(power, 0.5);
    light.setPower(power, 0.501);
    expect(row(1)[1]).toBe(0.5);
    light.setPower(power, 0);
    expect(row(1)[1]).toBeLessThan(0);
  });
  it('leaves the glow on the mask out at the lowest quality', () => {
    const { light, flow } = setup();
    const halo = () => light.u.uHalo.value;
    light.frame(flow, 0, view);
    expect(halo()).toBeGreaterThan(0);
    light.frame(flow, 0, { ...view, halo: false });
    expect(halo()).toBe(0);
  });
});
