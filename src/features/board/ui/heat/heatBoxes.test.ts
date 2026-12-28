import { describe, expect, it } from 'vitest';
import { machineAccount } from '@/core/ui/testdata.fleet';
import type { MachineSummary } from '@/worker/protocol';
import type { MachineHeat } from '../../sim/heat/types';
import { boxesKey, rackBoxes, roomBoxes } from './heatBoxes';

const heat = (tempC: number, tone: MachineHeat['tone'] = 'ok'): MachineHeat => ({
  kind: 'cpu',
  id: 'dev1',
  tone,
  tempC,
  limitC: 70,
  advice: tone === 'ok' ? null : { cause: 'radiator', best: false, fix: { do: 'shop', id: 'rad2', slot: 'rad-front' } },
});
const pc = (id: number, h = heat(40)): MachineSummary => machineAccount({ id, heat: h });
const server = (id: number, unit: number, h = heat(40)): MachineSummary =>
  machineAccount({ id, kind: 'server', name: `Server ${id}`, rack: { id: 'full', unit }, heat: h });
const sizes = (machines: MachineSummary[]): string[] =>
  roomBoxes({ inView: 1, machines }).map((b) => `${b.name} ${b.size}`);
const viewAt = (load: number): string => boxesKey(rackBoxes({ inView: 1, machines: [{ ...server(2, 1), load }] }));

describe('the boxes in the room', () => {
  it('open the machine in view, and keep the cool ones small', () => {
    const seen = sizes([pc(1), pc(2)]);
    expect(seen).toStrictEqual(['PC 1 full', 'PC 2 plate']);
  });

  it('open the machines near their limit, also out of view, the hottest first', () => {
    const machines = [pc(1), pc(2, heat(65, 'warn')), pc(3, heat(75, 'bad'))],
      seen = sizes(machines);
    expect(seen).toStrictEqual(['PC 3 full', 'PC 2 full', 'PC 1 full']);
  });

  it('open four at most, and with many machines a cool one is a chip', () => {
    const hot = [2, 3, 4, 5, 6].map((id) => pc(id, heat(66, 'warn')));
    const seen = sizes([pc(1), ...hot, pc(7)]);
    expect(seen).toStrictEqual([
      'PC 2 full',
      'PC 3 full',
      'PC 4 full',
      'PC 5 full',
      'PC 6 chip',
      'PC 1 chip',
      'PC 7 chip',
    ]);
  });

  it('stand at the case, and have a line only to a part that is in the picture', () => {
    const boxes = roomBoxes({ inView: 2, machines: [pc(1), pc(2)] });
    expect(boxes.map((b) => [b.at, b.part])).toStrictEqual([
      ['case', 'dev1'],
      ['case@1', null],
    ]);
  });

  it('give a rack one box, for its hottest server', () => {
    const [rack] = roomBoxes({ inView: 1, machines: [server(3, 1), server(4, 3, heat(68, 'warn'))] });
    expect(rack).toMatchObject({ at: 'rack.full', name: 'Server 4, hottest of 2', machine: 4, size: 'full' });
  });

  it('say of a machine that is off that it is off, and nothing of heat', () => {
    const [box] = roomBoxes({ inView: 1, machines: [machineAccount({ powered: false })] });
    expect(box?.heat).toBeNull();
  });
});

describe('the boxes at a rack', () => {
  it('open the hottest server, and give each of the others a chip at its unit', () => {
    const machines = [pc(1), ...[1, 2, 3, 4, 5, 6].map((k) => server(k + 1, 2 * k, heat(40 + k)))];
    const boxes = rackBoxes({ inView: 1, machines });
    expect(boxes.map((b) => b.size)).toStrictEqual(['full', 'chip', 'chip', 'chip', 'chip', 'chip']);
    expect(boxes[0]).toMatchObject({ name: 'Server 7', at: 'rack.full.u12' });
  });

  it('change their text only when a number on the screen does', () => {
    expect(viewAt(0.2)).toBe(viewAt(0.9));
  });
});
