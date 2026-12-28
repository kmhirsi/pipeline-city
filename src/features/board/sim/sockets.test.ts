// One processor or two in one machine, and the memory each of them reaches (features/cpu/SOCKETS.md).
import { describe, expect, it } from 'vitest';
import type * as simTypes from '.';
import { createBoard, install } from '.';
import { cpuShape, reachableRamBytes, socketCpus, sticksBySocket } from './sockets';

const server = (...cpus: string[]): simTypes.Board => {
  const b = createBoard(4);
  b.caseTier = 4;
  for (const [k, spec] of cpus.entries()) {
    b.devices.push({ id: `cpu${k}`, spec, slot: `socket-s${k}` });
  }
  for (const n of [0, 1, 4, 6, 7]) {
    b.devices.push({ id: `ram${n}`, spec: 'ram3', slot: `dimm${n}` });
  }
  return b;
};
const burn = (b: simTypes.Board, id: string): void => {
  b.devices = b.devices.map((d) => (d.id === id ? { ...d, burnt: true } : d));
};
const sticks = (b: simTypes.Board): string[][] => sticksBySocket(b).map((s) => s.map((d) => d.slot));

describe('the processors that run together', () => {
  it('counts the cores of both', () => {
    expect(cpuShape(server('cpus3', 'cpus3'))).toStrictEqual({
      sockets: 2,
      perSocket: 8,
      threads: 2,
      cores: 16,
      logical: 32,
      good: 16,
      server: true,
    });
    expect(cpuShape(server('cpus1'))).toMatchObject({ sockets: 1, cores: 4, logical: 8, server: true });
  });

  it('leaves a second one of another model off, and one that burnt out', () => {
    expect(socketCpus(server('cpus1', 'cpus2')).map((d) => d.id)).toStrictEqual(['cpu0']);
    const b = server('cpus2', 'cpus2');
    burn(b, 'cpu0');
    expect(socketCpus(b).map((d) => d.id)).toStrictEqual(['cpu1']);
  });

  it('is one of each on a PC, which is no server', () => {
    const b = createBoard(0);
    expect(cpuShape(b)).toMatchObject({ sockets: 1, cores: 1, logical: 1, server: false });
    expect(install(b, 'cpu0').ok).toBe(true);
    expect(cpuShape(b)).toMatchObject({ sockets: 1, cores: 1, server: false });
  });
});

describe('the memory of each processor', () => {
  it('is the four slots next to it', () => {
    expect(sticks(server('cpus3', 'cpus3'))).toStrictEqual([
      ['dimm0', 'dimm1'],
      ['dimm4', 'dimm6', 'dimm7'],
    ]);
  });

  it('does not reach the sticks of an empty socket', () => {
    const one = server('cpus3'),
      two = server('cpus3', 'cpus3');
    expect(sticks(one)).toStrictEqual([['dimm0', 'dimm1']]);
    expect(reachableRamBytes(two) / reachableRamBytes(one)).toBe(2.5);
  });

  it('is every slot on a PC', () => {
    const b = createBoard(1);
    expect(install(b, 'cpu0').ok).toBe(true);
    expect(install(b, 'ram0').ok).toBe(true);
    expect(install(b, 'ram0').ok).toBe(true);
    expect(sticks(b)).toStrictEqual([['dimm0', 'dimm1']]);
  });
});
