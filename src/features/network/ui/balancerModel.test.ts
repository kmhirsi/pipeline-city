import { assert, describe, expect, it } from 'vitest';
import { machineAccount } from '@/core/ui/testdata.fleet';
import type * as rackNet from '../sim/rackNetTypes';
import * as model from './balancerModel';

const balancer = (over: Partial<rackNet.SnapBalancer> = {}): rackNet.SnapBalancer => ({
  owned: false,
  price: 6000,
  machine: null,
  live: false,
  how: 'fewest',
  groups: {},
  out: [],
  open: 0,
  most: 64,
  share: 0,
  blocks: {},
  ...over,
});
const PC = machineAccount({ id: 1 });
const SERVER = machineAccount({ id: 2, kind: 'server', name: 'Server 1' });
const both = [PC, SERVER];

const line = (over: Partial<rackNet.SnapBalancer>): string =>
  model.balancerLine(balancer({ owned: true, machine: 2, live: true, ...over }), both).text;

describe('the machine for the load balancer', () => {
  it('is a server that can run it, before a PC', () => {
    expect(model.proposed(balancer(), both)).toBe(2);
    expect(model.proposed(balancer({ blocks: { 2: 'needs OS 3 or later' } }), both)).toBe(1);
    expect(model.proposed(balancer({ machine: 1 }), both)).toBe(1);
  });

  it('costs money once, and the machine starts again', () => {
    expect(model.moveTo(balancer(), { m: SERVER, money: 6000 })).toStrictEqual({
      label: 'Buy for $6,000',
      note: 'Server 1 starts again.',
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
    expect(line({ groups: { web: [1, 2] }, open: 12, share: 0.041 })).toBe(
      '12 of 64 connections open. It takes 4% of the processor of Server 1.',
    );
    expect(line({ groups: { web: [1, 2] }, open: 64 })).toContain('more clients wait outside');
    expect(line({ live: false })).toContain('Server 1 is not on the network');
    const up = [PC, { ...SERVER, phase: 'booting-os' as const }];
    const starts = model.balancerLine(balancer({ owned: true, machine: 2 }), up);
    expect(starts.text).toContain('Server 1 starts');
    expect(starts.tone).toBe('warn');
    expect(line({})).toContain('click more than one machine');
  });
});
