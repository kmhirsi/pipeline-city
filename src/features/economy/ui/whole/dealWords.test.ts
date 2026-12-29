import { describe, expect, it } from 'vitest';
import type { MachineSummary } from '@/worker/protocol';
import { netRig } from '@/worker/game/testkit';
import { afterDeal, needsClients, needsSwitch } from './dealWords';
import type * as words from './dealWords';

const deal = { kind: 'buy', name: 'PC 2', count: 1, money: 900, seq: 1, whole: true, kept: 0 } as const,
  small = { id: 'switch8', name: 'Small switch', kind: 'room', price: 6000, affordable: true } as const;

/** PC 1, and a copy of its summary that is named PC 2. */
function room(over: Partial<MachineSummary>, purchases: words.RoomNow['purchases'] = []): words.RoomNow {
  const one = netRig('ssd1').machineSummary();
  return {
    machines: [one, { ...one, id: 2, name: 'PC 2', powered: true, clients: [], offline: null, ...over }],
    purchases,
  };
}

describe('the line about a machine that was just bought or sold', () => {
  it('says that the copy works, and asks for clients while it has none', () => {
    expect(afterDeal(deal, room({}))).toBe('It works.');
    expect(needsClients(deal, room({}))).toBe(true);
    expect(needsClients(deal, room({ clients: ['web'] }))).toBe(false);
  });

  it('says why it stays off, and then speaks of no clients', () => {
    const off = { ...deal, off: 'the wall circuit could trip its breaker' },
      now = room({ powered: false });
    expect(afterDeal(off, now)).toBe('It stays off: the wall circuit could trip its breaker.');
    expect(needsClients(off, now)).toBe(false);
  });

  it('asks for the place of a PC that waits in Parts, and for nothing else yet', () => {
    const now = room({ place: null, powered: false, offline: 'the network cable is not connected' }, [small]);
    expect(afterDeal(deal, now)).toBe('Choose its place.');
    expect(needsSwitch(deal, now)).toBeUndefined();
    expect(needsClients(deal, now)).toBe(false);
  });

  it('offers the small switch first when no jack is free for it', () => {
    const now = room({ offline: 'the router has no free jack' }, [small]);
    expect(afterDeal(deal, now)).toBe('The router has no free jack for it.');
    expect(needsSwitch(deal, now)).toBe(small);
    expect(needsClients(deal, now)).toBe(false);
    expect(needsSwitch(deal, room({}, [small]))).toBeUndefined();
  });

  it('says nothing more of a bare machine, and where the parts of a sold one went', () => {
    const bare = { ...deal, name: 'New PC' },
      sold = { ...deal, kind: 'sell', kept: 9 } as const;
    expect([afterDeal(bare, room({})), needsClients(bare, room({}))]).toStrictEqual(['', false]);
    expect([afterDeal(sold, room({})), needsClients(sold, room({}))]).toStrictEqual(['Its parts are in Parts.', false]);
  });
});
