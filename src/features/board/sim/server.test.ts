// A server as a board in its chassis: what fits, what does not and why (docs/SERVER_RACK.md "The server").
import { describe, expect, it } from 'vitest';
import type * as simTypes from '.';
import {
  boardFromJson,
  boardSlots,
  boardToJson,
  createBoard,
  install,
  installedSupplies,
  isServer,
  supplyWatts,
  upgradeBoard,
  upgradeCase,
  workingCpus,
} from '.';

const SHORT = 4;
const DEEP = 5;
const server = (chassis = SHORT): simTypes.Board => {
  const b = createBoard(4);
  b.caseTier = chassis;
  return b;
};
const reasonOf = (b: simTypes.Board, spec: string): string => {
  const r = install(b, spec);
  return r.ok ? '' : r.reason;
};
const fitAll = (b: simTypes.Board, ...specs: string[]): simTypes.Board => {
  for (const spec of specs) {
    expect(`${spec}: ${reasonOf(b, spec)}`).toBe(`${spec}: `);
  }
  return b;
};

describe('the server board in its chassis', () => {
  it('has two sockets, two supply bays, five fan bays, sixteen drive bays and no desk ports', () => {
    const b = server();
    const count = (type: string): number => boardSlots(b).filter((s) => s.type === type).length;
    const types = ['socket-s', 'heatsink-s', 'psu-bay', 'fan-bay', 'drive-bay', 'dimm', 'usb', 'display', 'atx'];
    expect(types.map((t) => count(t))).toStrictEqual([2, 2, 2, 5, 16, 8, 0, 0, 0]);
    expect(isServer(b)).toBe(true);
    expect(b.devices).toStrictEqual([]);
  });

  it('takes the kit, two of each', () => {
    const b = fitAll(server(), 'cpus1', 'cpus1', 'heats1', 'heats1', 'psus1', 'psus1', 'ram3', 'ssd1', 'fan80s');
    expect(workingCpus(b).map((d) => d.slot)).toStrictEqual(['socket-s0', 'socket-s1']);
    expect(supplyWatts(installedSupplies(b))).toBe(1000);
    expect(boardFromJson(boardToJson(b))).toStrictEqual(b);
  });

  it('refuses the parts of a PC, and says why', () => {
    const b = fitAll(server(), 'psus1', 'psus1');
    expect(reasonOf(b, 'cpu5s')).toMatch(/desktop/u);
    expect(reasonOf(b, 'psu3')).toMatch(/desktop/u);
    expect(reasonOf(b, 'ram2')).toMatch(/ECC/u);
    expect(reasonOf(b, 'hdd0')).toMatch(/3\.5/u);
    expect(reasonOf(b, 'gpu1')).toMatch(/short/u);
    const deep = fitAll(server(DEEP), 'psus2', 'psus2');
    expect(reasonOf(deep, 'gpu1')).toBe('');
  });

  it('and a PC refuses the parts of a server', () => {
    const pc = createBoard(3);
    for (const spec of ['cpus1', 'heats1', 'psus1', 'fan80s']) {
      expect(reasonOf(pc, spec)).toMatch(/server/u);
    }
    expect(upgradeBoard(pc, 4).ok).toBe(false);
    expect(upgradeCase(pc, SHORT).ok).toBe(false);
    expect(upgradeBoard(server(), 3).ok).toBe(false);
  });
});
