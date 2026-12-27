// Two processors with a memory system each, and the link between them (features/cpu/SOCKETS.md).
import { describe, expect, it } from 'vitest';
import { DataCache } from '../../cpu/sim/engines/cache';
import { Ev, EventLog } from '../../cpu/sim/engines/events';
import { Counter, COUNTER_COUNT } from '../../cpu/sim/engines/view';
import type * as memsysTypes from './memsys';
import { Crossing, HOME_SHIFT, SocketLink } from './socketLink';
import { SocketMem } from './socketMem';

const LINE = 16,
  MISS = 10,
  LATENCY = 7,
  HOME = 1 << HOME_SHIFT;
const MEM = { lineBytes: LINE, missPenalty: MISS, l2Lines: 32, l2Penalty: 2 } as const;

const core = (): memsysTypes.CoreCaches => ({
  cache: new DataCache({ lines: 4, lineBytes: LINE, missPenalty: 4 }),
  icache: null,
  counters: new Float64Array(COUNTER_COUNT),
  events: new EventLog(),
});
/** What went over the link, from the log of a core (six numbers an event: the cycle, the kind, what it was...). */
const crossings = (c: memsysTypes.CoreCaches): number[] => {
  const log = c.events.since(-1);
  return log.filter((_, k) => k % 6 === 2 && log[k - 1] === Ev.Link);
};

const rig = (homes = [0, 1]) => {
  const link = new SocketLink({ latency: LATENCY, lineCycles: 2, homes });
  const mems = SocketMem.pair(MEM, link),
    cores = [core(), core()] as const;
  mems[0].join(cores[0]);
  mems[1].join(cores[1]);
  return { link, mems, cores };
};

describe('near memory and far memory', () => {
  it('has a home for each 16K, in turn', () => {
    const { link } = rig();
    expect([0, HOME - 4, HOME, 2 * HOME, 3 * HOME].map((a) => link.homeOf(a))).toStrictEqual([0, 0, 1, 0, 1]);
  });

  it('is all at the one socket that has sticks', () => {
    const { link } = rig([1]);
    expect([0, HOME, 2 * HOME].map((a) => link.homeOf(a))).toStrictEqual([1, 1, 1]);
  });

  it('costs the link more when it is far, from either side', () => {
    const { mems, cores, link } = rig();
    expect(mems[0].missCost(0, 100, cores[0])).toBe(MISS);
    expect(mems[0].missCost(HOME, 200, cores[0])).toBe(MISS + LATENCY);
    expect(mems[1].missCost(HOME + LINE, 300, cores[1])).toBe(MISS);
    expect(mems[1].missCost(LINE, 400, cores[1])).toBe(MISS + LATENCY);
    expect(link.lines).toStrictEqual([1, 1]);
    expect(crossings(cores[0])).toStrictEqual([Crossing.Line]);
  });

  it('is in the own shared cache after the first time', () => {
    const { mems, cores, link } = rig();
    mems[0].missCost(HOME, 100, cores[0]);
    expect(mems[0].missCost(HOME, 200, cores[0])).toBe(MEM.l2Penalty);
    expect(link.lines).toStrictEqual([1, 0]);
  });

  it('waits for the line before it on the link', () => {
    const { mems, cores } = rig();
    expect(mems[0].missCost(HOME, 100, cores[0])).toBe(MISS + LATENCY);
    expect(mems[1].missCost(0, 100, cores[1])).toBe(MISS + LATENCY + 2);
  });
});

describe('coherence between the sockets', () => {
  it('drops a stored line from the cores and the shared cache of the other one', () => {
    const { mems, cores, link } = rig();
    mems[1].missCost(64, 100, cores[1]);
    cores[1].cache.fill(64);
    mems[0].storeLanded(cores[0], 64, 200);
    expect(cores[1].cache.hit(64)).toBe(false);
    expect(cores[1].counters[Counter.CoherenceInvals]).toBe(1);
    expect(mems[1].missCost(64, 300, cores[1])).toBe(MISS + LATENCY);
    expect(link.drops).toStrictEqual([1, 0]);
    expect(crossings(cores[0])).toStrictEqual([Crossing.Drop]);
  });

  it('sends nothing for a line that the other one does not hold', () => {
    const { mems, cores, link } = rig();
    mems[0].storeLanded(cores[0], 64, 200);
    expect(link.drops).toStrictEqual([0, 0]);
    expect(crossings(cores[0])).toStrictEqual([]);
  });
});
