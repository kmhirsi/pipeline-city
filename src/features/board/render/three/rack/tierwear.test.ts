// A part of another tier that comes into a server that stands already (docs/render/rack.md "The tiers"). No WebGL.
import { beforeAll, describe, expect, it } from 'vitest';
import { must } from '@/core/render/must';
import { quietCanvas } from '../testutil';
import { boardOf, lookOf } from './fits';
import type * as insideTypes from './inside';
import { looks } from './kit';
import { CHASSIS } from './plan';
import { Server } from './server';

quietCanvas();

const server = new Server(looks(), CHASSIS.short, { parts: { dimm: Array.from({ length: 8 }, () => null) } });
const under = (): insideTypes.Inside['parts'] => must(server.inside, 'the inside').parts;
const sets = (): number => under().memory.rows.length;

describe('a part of another tier in a server', () => {
  beforeAll(() => {
    server.pose({ slide: 1, lid: 1, dimm: Array.from({ length: 8 }, () => 1), fan: [1, 0, 0, 0, 0] });
  });

  it('has its own model in the place of the old one, at the same pose', () => {
    const {
      heatsink: [sink],
      fan: [fan, next],
    } = under();
    server.wearPart('heatsink', 0, 'heatsink-server-3');
    server.wearPart('fan', 0, 'fan-server-2');
    expect(under().heatsink[0]).not.toBe(sink);
    expect([sink?.root.parent, fan?.root.parent]).toStrictEqual([null, null]);
    expect(under().fan[0]?.rotors).toHaveLength(2);
    expect(under().fan[1]).toBe(next);
    expect(server.frame(0.01)).toBe(true);
  });

  it('builds one set of sticks for each kind that a processor has', () => {
    expect(sets()).toBe(0);
    for (const k of [0, 1, 4]) {
      server.wearPart('dimm', k, 'dimm-rdimm5');
    }
    expect(sets()).toBe(2);
    server.wearPart('dimm', 2, 'dimm-mrdimm');
    expect(sets()).toBe(3);
  });

  it('changes nothing for the part it has already', () => {
    server.frame(0.01);
    server.wearPart('heatsink', 0, 'heatsink-server-3');
    server.wearPart('psu', 0, null);
    expect(server.frame(0.01)).toBe(false);
  });

  it('builds the inside again for another board', () => {
    const was = server.inside;
    server.wearBoard('board-server-2');
    expect(server.inside).toBeNull();
    server.pose({ lid: 1 });
    expect(server.inside).not.toBe(was);
  });

  it("reads the looks from the game's list", () => {
    expect(boardOf('board=5 socket-s0=cpus1')).toBe('board-server-2');
    expect(boardOf('socket-s0=cpus1')).toBeUndefined();
    expect([lookOf('heats1'), lookOf(null)]).toStrictEqual(['heatsink-server', null]);
  });
});
