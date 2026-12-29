import { assert, describe, expect, it } from 'vitest';
import { balancerAccount, machineAccount } from '@/core/ui/testdata.fleet';
import type * as rackNet from '../sim/rackNetTypes';
import * as model from './balancerModel';

const balancer = (over: Partial<rackNet.SnapBalancer> = {}): rackNet.SnapBalancer =>
  balancerAccount({ price: 6000, ...over });
const PC = machineAccount({ id: 1 });
const SERVER = machineAccount({ id: 2, kind: 'server', name: 'Server 1' });
const both = [PC, SERVER];

const line = (over: Partial<rackNet.SnapBalancer>, hand = false): string => {
  const { word, text } = model.balancerLine(balancer({ owned: true, machine: 2, live: true, ...over }), both, hand);
  return `${word} ${text}`;
};

describe('the machine for the load balancer', () => {
  it('is a server that can run it, before a PC', () => {
    expect(model.proposed(balancer(), both)).toBe(2);
    expect(model.proposed(balancer({ blocks: { 2: 'needs OS 3 or later' } }), both)).toBe(1);
    expect(model.proposed(balancer({ machine: 1 }), both)).toBe(1);
  });

  it('costs money once, and the machine starts again', () => {
    expect(model.moveTo(balancer(), { m: SERVER, money: 6000 })).toStrictEqual({
      label: 'Buy for $6,000',
      note: 'This restarts Server 1.',
      can: true,
    });
    const moved = model.moveTo(balancer({ owned: true, machine: 1 }), { m: SERVER, money: 0 });
    assert.exists(moved);
    expect([moved.label, moved.can]).toStrictEqual(['Move it', true]);
    expect(model.moveTo(balancer({ owned: true, machine: 2 }), { m: SERVER, money: 0 })).toBeNull();
  });

  it('says why a machine cannot run it', () => {
    const now = model.moveTo(balancer({ blocks: { 1: 'needs OS 3 or later' } }), { m: PC, money: 9000 });
    expect(now).toMatchObject({ note: 'PC 1 needs OS 3 or later.', can: false, need: 'os' });
    const full = model.moveTo(balancer({ blocks: { 1: 'needs 96K of memory' } }), { m: PC, money: 9000 });
    expect(full?.need).toBe('ram');
  });
});

describe('the line of the load balancer', () => {
  it('tells its work, and what holds it up', () => {
    const minute = { sent: { 1: 20, 2: 18 }, sooner: 0, saved: 0 };
    expect(line({ minute })).toBe('Working. Last minute: 38 clients, 20 to PC 1, 18 to Server 1.');
    expect(line({ open: 16, minute })).toBe('Full. It follows 16 jobs. The router shares the other clients in turn.');
    expect(line({})).toBe('Working. No new client in the last minute.');
    expect(line({ off: true, live: false })).toBe('Off. The router shares the clients in turn.');
    expect(line({}, true)).toContain('Mark two machines or more');
    expect(line({ groups: { web: [1, 2] } }, true)).toContain('Working.');
  });

  it('says that the router shares meanwhile, whatever stops it', () => {
    const { MEANWHILE } = { MEANWHILE: 'The router shares the clients in turn meanwhile.' };
    expect(line({ live: false })).toBe(`Stopped. Server 1 is not on the network. ${MEANWHILE}`);
    expect(line({ live: false, blocks: { 2: 'needs OS 2 or later' } })).toBe(
      `Stopped. Server 1 needs OS 2 or later. ${MEANWHILE}`,
    );
    const up = [PC, { ...SERVER, phase: 'booting-os' as const }];
    expect(model.balancerLine(balancer({ owned: true, machine: 2 }), up, false)).toStrictEqual({
      word: 'Starting.',
      text: `Server 1 starts. ${MEANWHILE}`,
      tone: '',
    });
  });

  it('says what the player had from it, and what it takes', () => {
    const b = balancer({ minute: { sent: {}, sooner: 30.6, saved: 1 }, ramBytes: 32 * 1024, share: 0.012 });
    expect(model.gainLine(b)).toBe(
      'A client waits about 31 s less than in turn. 1 waiting job of a stopped machine went to the others.',
    );
    expect(model.gainLine(balancer())).toBe('');
    expect(model.costLine(b)).toBe('Uses 32K of memory and 1% of the processor.');
  });

  it('counts the jobs of each machine', () => {
    const work = [{ id: 1, type: 'log', at: 'line' as const }],
      busy = { ...PC, work, freePlaces: 3 },
      drained = { ...SERVER, drain: { left: 0 } };
    expect(model.openJobs(balancer(), [busy, drained])).toStrictEqual([
      { id: 1, name: 'PC 1', jobs: 1, full: 0.25, note: '' },
      { id: 2, name: 'Server 1', jobs: 0, full: 0, note: 'takes no clients' },
    ]);
    expect(model.openJobs(balancer({ out: [2] }), both)[1]?.note).toBe('left out');
  });
});
