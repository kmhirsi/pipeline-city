// The tiers of a server's parts: what goes where, and why not (docs/SERVER_RACK.md "The ladder of server parts").
import { assert, describe, expect, it } from 'vitest';
import { createBoard, install, upgradeBoard } from '.';
import type * as simTypes from '.';
import { getSpec, isServerPart, specList, specsOfKind } from './specs';
import type * as specsTypes from './specs';
import { serverSpecsOfKind, serverTakes } from './serverTakes';
import { supplyLoss } from './serverSupply';

const server = (tier = 4): simTypes.Board => {
  const b = createBoard(tier);
  b.caseTier = 5;
  return b;
};
const reasonOf = (b: simTypes.Board, spec: string): string => {
  const r = install(b, spec);
  return r.ok ? '' : r.reason;
};
const ids = (kind: specsTypes.DeviceKind): string[] => serverSpecsOfKind(kind).map((s) => s.id);

const lossOf = (id: string, loadW: number): number => {
  const spec = getSpec(id);
  assert(spec?.kind === 'psu');
  return supplyLoss(spec, loadW);
};

describe('the memory of a server', () => {
  it('is registered or plain, never both in one server', () => {
    const b = server();
    expect(reasonOf(b, 'ram3')).toBe('');
    expect(reasonOf(b, 'rams1')).toMatch(/registered.*Take those sticks out/u);
    const other = server();
    expect(reasonOf(other, 'rams1')).toBe('');
    expect(reasonOf(other, 'ram3')).toMatch(/no buffer chip/u);
    expect(reasonOf(other, 'rams1')).toBe('');
  });

  it('is of the generation of the board', () => {
    expect(reasonOf(server(4), 'rams2')).toMatch(/DDR4/u);
    expect(reasonOf(server(5), 'rams1')).toMatch(/DDR5/u);
    expect(reasonOf(server(5), 'rams3')).toBe('');
  });

  it('must come out before a board of the other generation goes in', () => {
    const b = server(4);
    install(b, 'rams1');
    const r = upgradeBoard(b, 5);
    assert(!r.ok);
    expect(r.reason).toMatch(/takes DDR5 memory.*take the memory out first/u);
    b.devices = [];
    expect(upgradeBoard(b, 5).ok).toBe(true);
  });
});

describe('the parts that only a server takes', () => {
  it('are refused in a PC, each of them', () => {
    const pc = createBoard(3);
    pc.caseTier = 3;
    for (const s of specList.filter((x) => isServerPart(x))) {
      expect(`${s.id}: ${reasonOf(pc, s.id)}`).not.toBe(`${s.id}: `);
      expect(`${s.id}: ${serverTakes(s)}`).toBe(`${s.id}: true`);
    }
  });

  it('stand in the list of a server beside the PC parts it takes, and in no list of a PC', () => {
    expect(ids('cooler')).toStrictEqual(['heats1', 'heats2', 'heats3']);
    expect(ids('psu')).toStrictEqual(['psus1', 'psus2', 'psus3']);
    expect(ids('fan')).toStrictEqual(['fan80s', 'fan80h', 'fan80c']);
    expect(ids('ram')).toStrictEqual(expect.arrayContaining(['ram3', 'rams1', 'rams2', 'rams3']));
    expect(ids('ram')).not.toContain('ram2');
    expect(ids('storage')).not.toContain('hdd0');
    expect(ids('radiator')).toStrictEqual([]);
    expect(specsOfKind('ram').filter((s) => isServerPart(s))).toStrictEqual([]);
  });
});

describe('a supply of a server', () => {
  it('loses more of a small load than of the half', () => {
    expect(lossOf('psus2', 500) / 500).toBeLessThan(lossOf('psus2', 50) / 50);
  });

  it('of the third tier loses the least at every load', () => {
    for (const w of [50, 200, 500, 1000]) {
      expect(lossOf('psus3', w)).toBeLessThan(lossOf('psus2', w));
    }
  });
});
