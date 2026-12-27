// The die of a server processor (DIE.md "A server processor"): where its blocks stand, the way of a miss over the ring, and which cores the second processor's die shows.
import { describe, expect, it } from 'vitest';
import { SERVER_CPU_SPECS } from '@/features/board/sim/serverCpuSpecs';
import { HOME_SHIFT } from '@/features/memory/sim/socketLink';
import type { CoresSnap } from '../../sim/pipesnap';
import { must } from '../../sim/must';
import { packetsFor } from '../die/diemotion';
import { planOf } from '../die/dieart';
import { splitPlan } from './coreplan';
import { homeOf, isNear, socketCores } from './socketview';

const SERVERS = SERVER_CPU_SPECS.filter((s) => s.kind === 'cpu').map((s) => ({
  id: s.id,
  cores: s.cores ?? 1,
  plan: planOf(s),
}));

const EIGHT = must(
  SERVERS.find((s) => s.cores === 8),
  'server processor with 8 cores',
).plan;

describe('server die', () => {
  it.each(SERVERS)('$id: the cores stand on both sides of the shared cache', ({ cores, plan }) => {
    const cache = must(
      plan.blocks.find((b) => b.id === 'l2s'),
      'the shared cache',
    ).rect;
    const tiles = must(plan.tiles, 'core tiles');
    expect(tiles).toHaveLength(cores);
    expect(tiles.filter((t) => t.x + t.w < cache.x)).toHaveLength(cores / 2);
    expect(tiles.filter((t) => t.x > cache.x + cache.w)).toHaveLength(cores / 2);
  });

  it('has a link to the other socket and a controller with a cell for each channel, and no USB or display', () => {
    const cells = Object.fromEntries(EIGHT.blocks.map((b) => [b.id, b.grid?.count]));
    expect(cells).toMatchObject({ link: 16, mc: 4 });
    const kinds = EIGHT.blocks.map((b) => b.kind);
    expect(kinds).not.toContain('usb');
    expect(kinds).not.toContain('display');
  });

  it('sends a miss over the ring on its own side, through the shared cache to the memory controller', () => {
    const { tiles } = must(splitPlan(EIGHT), 'a plan with tiles');
    const ways = tiles.slice(0, 2).map(({ motion }) =>
      packetsFor(motion, { to: 'M', lane: 0, op: 'lw', id: 1, cycle: 5, text: 'lw', pc: 0, dwell: 3, miss: true })
        .map((p) => p.link.id)
        .slice(1, 5),
    );
    expect(ways).toStrictEqual([
      ['dc-ring', 'ring0-l2', 'l2-fab', 'fab-mc'],
      ['dc-ring', 'ring1-l2', 'l2-fab', 'fab-mc'],
    ]);
  });
});

/** Two processors with two hardware cores each, two threads a core. */
const TWO: CoresSnap = {
  selected: 0,
  live: Array.from({ length: 8 }, (_, core) => ({ core, hw: core % 4, parked: false, job: 0, thread: 0 })),
  tiles: Array.from({ length: 4 }, (_, width) => ({ width, stages: [] })),
  sockets: { homes: [0, 1], lines: [0, 0], drops: [0, 0] },
};

describe('one processor of two', () => {
  it("shows the second processor's cores under their own numbers", () => {
    const own = socketCores(TWO, { socket: 1, cores: 2 });
    expect(own.tiles.map((t) => t.width)).toStrictEqual([2, 3]);
    expect(own.live.map((l) => [l.core, l.hw])).toStrictEqual([
      [2, 0],
      [3, 1],
      [6, 0],
      [7, 1],
    ]);
  });

  it('leaves the snapshot of a machine with one processor as it is', () => {
    expect(socketCores(TWO, { socket: 0, cores: 4 })).toBe(TWO);
  });

  it('knows which memory is near: the 16K blocks go to the sockets in turn', () => {
    const block = 2 ** HOME_SHIFT;
    expect([0, block - 1, block, 2 * block].map((a) => isNear(TWO, 0, a))).toStrictEqual([true, true, false, true]);
    expect(isNear(undefined, 0, block)).toBe(true);
    expect([0, block, 3 * block].map((a) => homeOf(TWO, a))).toStrictEqual([0, 1, 1]);
    expect(homeOf(undefined, block)).toBeUndefined();
  });
});
