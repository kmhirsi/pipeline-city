// Buying and naming machines behind the dev flag (fleet.ts), through the host's messages.

import { assert, describe, expect, it } from 'vitest';
import * as host from '../host';
import type { FromSim, ToSim } from '../protocol';

const start = (fleet: boolean): host.HostState => {
  const h = host.newHost();
  host.handleMessage(h, { type: 'init', seed: 3, preassembled: true, fleet });
  return h;
};

const machinesIn = (replies: FromSim[]) => {
  const view = replies.find((m) => m.type === 'snapshot');
  assert(view?.type === 'snapshot', 'a snapshot reply');
  return view.machines;
};

const errorOf = (h: host.HostState, msg: ToSim): string => {
  const [reply] = host.handleMessage(h, msg);
  return reply?.type === 'error' ? reply.message : 'no error';
};

describe('buying a machine', () => {
  it('is refused without the dev flag', () => {
    const h = start(false);
    expect(errorOf(h, { type: 'buyMachine', kind: 'pc' })).toBe('buyMachine: machines are not on sale yet');
    expect(errorOf(h, { type: 'nameMachine', name: 'Bob' })).toBe('nameMachine: machines are not on sale yet');
    expect(h.business?.machines).toHaveLength(1);
  });

  it('adds a bare machine that is off, up to two of each kind', () => {
    const h = start(true);
    host.handleMessage(h, { type: 'buyMachine', kind: 'server' });
    host.handleMessage(h, { type: 'buyMachine', kind: 'pc', name: '  Office  ' });
    const machines = machinesIn(host.handleMessage(h, { type: 'buyMachine', kind: 'server' }));
    expect(machines.map((m) => [m.id, m.kind, m.name, m.powered])).toStrictEqual([
      [1, 'pc', 'PC 1', true],
      [2, 'server', 'Server 1', false],
      [3, 'pc', 'Office', false],
      [4, 'server', 'Server 2', false],
    ]);
    expect(errorOf(h, { type: 'buyMachine', kind: 'pc' })).toMatch(/no place for another one/u);
    expect(errorOf(h, { type: 'buyMachine', kind: 'server' })).toMatch(/no place for another one/u);
    // @ts-expect-error -- a kind the types do not allow
    expect(errorOf(h, { type: 'buyMachine', kind: 'toaster' })).toMatch(/unknown kind/u);
  });

  it('gives the clients a random stream of their own from the second machine on', () => {
    const h = start(true);
    assert.exists(h.business);
    expect(h.business.clientRng).toBe(h.business.first.machine.prng);
    host.handleMessage(h, { type: 'buyMachine', kind: 'pc' });
    expect(h.business.clientRng).not.toBe(h.business.first.machine.prng);
  });
});

describe('naming a machine', () => {
  it('names the machine the message is for, and the save keeps it', () => {
    const h = start(true);
    host.handleMessage(h, { type: 'buyMachine', kind: 'server' });
    host.handleMessage(h, { type: 'nameMachine', name: 'Big one', machine: 2 });
    host.handleMessage(h, { type: 'nameMachine', name: 'Desk' });
    expect(errorOf(h, { type: 'nameMachine', name: '   ' })).toMatch(/1 to 24 characters/u);
    expect(errorOf(h, { type: 'nameMachine', name: 'x'.repeat(25) })).toMatch(/1 to 24 characters/u);
    const [saved] = host.handleMessage(h, { type: 'requestSave' });
    assert(saved?.type === 'saved', 'a save');
    const replies = host.handleMessage(host.newHost(), { type: 'init', save: saved.save });
    expect(machinesIn(replies).map((m) => m.name)).toStrictEqual(['Desk', 'Big one']);
  });
});
