// The hands on the server in view, from the game's word on it to the model (docs/render/rack.md "The hands"). No WebGL.
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { must } from '@/core/render/must';
import type { MachineSummary } from '@/worker/protocol';
import type * as gearlistTypes from '../rack/gearlist';
import { RACKS, mm } from '../rack/plan';
import { Rack } from '../rack/rack';
import { quietCanvas } from '../testutil';
import { RackHands } from './rackhands';

quietCanvas();

const list: gearlistTypes.Gear[] = [{ unit: 1, kind: 'server', machine: 3 }],
  rack = new Rack(RACKS.half, list),
  server = must(rack.servers[0], 'the server');
afterAll(() => {
  rack.dispose();
});

const FULL =
  'socket-s0=cpus1 heatsink-s0=heats1 dimm0=ram3 drive-bay0=ssd1 psu-bay0=psus1 psu-bay1=psus1 fan-bay0=fan80s';
const machine = (parts: string, powered = false): MachineSummary => ({
  id: 3,
  kind: 'server',
  name: 'Server 1',
  powered,
  phase: 'off',
  programsPerMinute: 0,
  incomePerMinute: 0,
  work: [],
  freePlaces: 0,
  atOnce: 1,
  load: 0,
  wallW: 0,
  clients: [],
  offline: null,
  lacks: {},
  slow: [],
  warnings: [],
  rack: { id: 'half', unit: 1, parts, loose: [] },
});
const front = new Vector3(0, 0, mm(2000)),
  rear = new Vector3(0, 0, -mm(2000));

let hands = new RackHands(),
  roll = { u: 0, to: 0, rear: false };
/** `sec` seconds go by with the game's word on the server; the rack rolls as the hands ask. */
function run(sec: number, m: MachineSummary): void {
  for (let t = 0; t < sec; t += 0.05) {
    hands.step(0.05, [{ id: 'half', rack, list, seen: true }], { machines: [m], roll });
    roll.u += Math.sign(roll.to - roll.u) * Math.min(0.1, Math.abs(roll.to - roll.u));
    hands.focus(server, null);
  }
}
beforeEach(() => {
  hands = new RackHands();
  roll = { u: 0, to: 0, rear: false };
  run(0.1, machine(FULL));
});

/** Which of a drive and a supply a hand reaches from here. */
const swapsFrom = (eye: Vector3): boolean[] => ['drive-bay0', 'psu-bay0'].map((slot) => hands.reaches(slot, eye));

describe('the hands on the server in view', () => {
  it('a server that is off opens to its processors; one that runs keeps its air guide on, and says why', () => {
    expect(hands.open('guide')).toBeNull();
    run(8, machine(FULL));
    expect(hands.reaches('dimm0', front)).toBe(true);
    // (it starts: what must stay shut then goes back)
    run(8, machine(FULL, true));
    expect([hands.isOpen('lid'), hands.isOpen('guide')]).toStrictEqual([true, false]);
    expect(hands.reaches('dimm0', front)).toBe(false);
    expect(hands.open('guide')).toMatch(/^Switch the server off first/u);
    hands.shutAll();
    run(4, machine(FULL, true));
    expect(hands.open('lid')).toBeNull();
  });

  it('a hand reaches a drive from the front and a supply from the rear', () => {
    expect(swapsFrom(front)).toStrictEqual([true, false]);
    expect(swapsFrom(rear)).toStrictEqual([false, true]);
    const away = ['drive-bay0', 'psu-bay0', 'cable.lan', 'dimm0', 'server.power'].map((slot) =>
      hands.isAway(slot, front),
    );
    expect(away).toStrictEqual([false, true, true, false, false]);
  });

  it('the rack rolls out for a supply, once the server is in, and home again after it', () => {
    hands.open('lid');
    run(4, machine(FULL));
    expect(server.way).toBeGreaterThan(0);
    const less = machine(FULL.replace(' psu-bay1=psus1', ''));
    let [rolled, both] = [0, 0];
    for (let i = 0; i < 400; i++) {
      run(0.05, less);
      rolled = Math.max(rolled, roll.u);
      both = Math.max(both, roll.u * server.way);
    }
    expect([rolled, both]).toStrictEqual([1, 0]);
    expect(hands.moving).toBe(false);
    expect(roll.to).toBe(0);
  });

  it('gives the place of a part in the world, and none for a slot the model does not show', () => {
    const { at } = must(hands.seat('ram3', 'dimm0'), 'a stick'),
      box = must(hands.sight('open'), 'the inside');
    expect(at.x).toBeGreaterThan(box.min.x);
    expect(at.x).toBeLessThan(box.max.x);
    expect(at.z).toBeLessThan(box.max.z);
    expect(hands.seat('tpm1', 'tpm0')).toBeNull();
  });
});
