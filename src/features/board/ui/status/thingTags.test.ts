import { describe, expect, it } from 'vitest';
import { machineAccount } from '@/core/ui/testdata.fleet';
import type { BusinessSnap, CampaignSnap } from '@/features/business/sim/snapTypes';
import type { MachineSummary } from '@/worker/protocol';
import { laptopThing, rackThings } from './thingTags';

const HALF = { id: 'half' as const },
  FULL = { id: 'full' as const };
const server = (id: number, over: Partial<MachineSummary> = {}): MachineSummary =>
  machineAccount({ id, name: `Server ${id}`, rack: { id: 'half', unit: id }, programsPerMinute: 2, ...over });
const off = { powered: false, phase: 'off' } as const;

const wordOf = (...ms: MachineSummary[]): string | undefined => rackThings([HALF], ms, null)[0]?.word;

describe('the plate of a rack', () => {
  it('says how many servers run, and their programs a minute together', () => {
    const [rack] = rackThings([HALF], [machineAccount({ id: 1 }), server(2), server(3)], null);
    expect(rack).toMatchObject({ id: 'rack.half', name: 'Half rack', rate: 4, texts: [] });
    expect(rack?.word).toBe('2 running');
    expect(rack?.machines.map((m) => m.id)).toStrictEqual([2, 3]);
  });

  it('says how many of them work now, or that they all do', () => {
    const works = { powered: true, phase: 'running' } as const;
    expect(wordOf(server(2, works), server(3, off))).toBe('1 of 2 busy');
    expect(wordOf(server(2, works), server(3, works))).toBe('2 running');
  });

  it('gives the warnings of its servers with their names', () => {
    const hot = server(2, { warnings: [{ kind: 'hot', text: 'it is too hot' }] });
    expect(rackThings([HALF], [hot, server(3, off)], null)[0]?.texts).toStrictEqual(['Server 2: it is too hot']);
  });

  it('says that a rack is empty, with no number', () => {
    expect(rackThings([FULL], [server(2)], null)[0]).toMatchObject({ word: 'Empty', tone: 'idle', rate: null });
  });

  it('is not there for the rack in view, which has the tag of its server', () => {
    expect(rackThings([HALF, FULL], [server(2)], 'rack.half').map((t) => t.id)).toStrictEqual(['rack.full']);
  });
});

const ad = (over: Partial<CampaignSnap> = {}): CampaignSnap => ({
  id: 1,
  type: 'web',
  budget: 10,
  over: false,
  minutesLeft: 3,
  startedAgo: 20,
  spent: 200,
  result: null,
  ...over,
});
const business = (profit: number | null, campaigns: CampaignSnap[] = []): BusinessSnap => ({
  accounts: {
    profit,
    before: null,
    history: [],
    income: [],
    costs: { power: 0, internet: 0, marketing: 0 },
    parts: 0,
    busy: 0,
    failed: 0,
    purchases: [],
  },
  market: {
    types: [],
    news: [],
    campaigns,
    budgets: [],
    now: { jobs: 0, cost: 0, rep: 1, busy: 0, machines: 1 },
    rivals: false,
  },
});

describe('the plate of the laptop', () => {
  it('is not there before the laptop has a screen', () => {
    expect(laptopThing(null)).toBeNull();
  });

  it('says the profit a minute, and its colour tells a loss', () => {
    expect(laptopThing(business(45))).toMatchObject({ name: 'Laptop', word: '+$45/min', tone: 'ok' });
    expect(laptopThing(business(-20))).toMatchObject({ tone: 'bad' });
    expect(laptopThing(business(null))).toMatchObject({ word: 'No profit yet', tone: 'idle' });
  });

  it('says whom the campaign calls, how long an old one has left, or how many run', () => {
    const steady = [ad({ minutesLeft: null })];
    expect(laptopThing(business(45, steady))?.name).toBe('Ad: Web');
    const one = laptopThing(business(45, [ad(), ad({ id: 2, over: true })]));
    expect(one?.name).toBe('Ad: Web, 3 min left');
    expect(one?.title).toContain('An ad for web clients runs, 3 min left');
    const two = [ad(), ad({ id: 2 })];
    expect(laptopThing(business(45, two))?.name).toBe('2 campaigns');
  });
});
