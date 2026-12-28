import { describe, expect, it } from 'vitest';
import { key, snap } from '@/core/ui/testdata';
import { machineAccount } from '@/core/ui/testdata.fleet';
import { job } from '@/features/economy/ui/progress/deals.testdata';
import { SLOTS_BUSY } from '@/features/network/sim/line';
import type { MachineSummary, Snapshot } from '@/worker/protocol';
import { causeOf } from './cause';
import type * as causes from './cause';
import { wayOf } from './way';

function cause(
  s: Snapshot,
  machines: MachineSummary[] = [machineAccount()],
  next: causes.Next = 'now',
): causes.Cause | null {
  const scope = { s, machines, only: null };
  return causeOf({ ...scope, w: wayOf(scope), next: () => next });
}
/** An OS and a network that let every job in. */
const online = (o: Partial<Snapshot>): Snapshot => {
  const s = snap(o);
  return { ...s, net: { ...s.net, state: 'link-up', reason: null, offers: [key({ stage: 'offer' })] } };
};
const busy = { id: 5, type: 'loan', at: 'run', ran: 10 } as const;
const waits = { id: 6, type: 'loan', at: 'line' } as const;
const two = [machineAccount({ work: [busy] }), machineAccount({ id: 2, work: [busy, waits] })];

describe('what holds the jobs up', () => {
  it('says nothing while no job waits', () => {
    expect(cause(snap())).toBeNull();
  });

  it('a machine that is off comes first, when jobs wait for it', () => {
    const off = machineAccount({ powered: false }),
      s = snap({ tray: [key()] });
    expect(cause(s, [off])).toMatchObject({ head: 'PC 1 is off.', goal: { to: 'room' } });
    expect(cause(snap(), [off])).toBeNull();
  });

  it('a PC that starts is no fault of the network', () => {
    const s = online({}),
      machines = [machineAccount(), machineAccount({ id: 2 })],
      atOne = (reason: string): causes.Cause | null => {
        const scope = { s: { ...s, net: { ...s.net, state: 'down' as const, reason } }, machines, only: 1 };
        return causeOf({ ...scope, w: wayOf(scope), next: () => 'now' });
      };
    expect(atOne('the OS is starting')).toBeNull();
    expect(atOne('the board is dead')?.head).toBe('The network is down.');
  });

  it('a machine that is off with jobs in its line is named, also when another one runs', () => {
    const off = machineAccount({ id: 2, powered: false, work: [waits], freePlaces: 4 });
    expect(cause(online({}), [machineAccount(), off])).toMatchObject({ head: 'PC 2 is off.', machine: 2 });
    expect(cause(online({}), [machineAccount(), { ...off, work: [] }])?.head).not.toBe('PC 2 is off.');
  });

  it('says that the machines run too few jobs only while they are all taken', () => {
    const s = online({ jobLog: [job({ start: 100, ran: 101 })] }),
      free = machineAccount({ atOnce: 8, freePlaces: 4 }),
      full = machineAccount({ id: 2, atOnce: 8 });
    expect(cause(s, [free, full])?.text).toBe('A faster CPU makes each job shorter.');
    expect(cause(s, [{ ...free, freePlaces: 0 }, full])?.text).toBe('16 jobs at once are not enough.');
  });

  it('several machines with room, and a line that lets in no more clients: a faster plan, and no CPU', () => {
    const s = online({ jobLog: [job({ start: 100, ran: 101 })] }),
      isp = { id: 'isp1', name: 'Plan', downMbps: 50, upMbps: 10, clients: 4 },
      net = { ...s.net, state: 'saturated', reason: SLOTS_BUSY, isp, router: null } as const,
      free = machineAccount({ atOnce: 8, freePlaces: 4 }),
      other = machineAccount({ id: 2 });
    const busyLine = { ...s, net: { ...net, router: { id: 'r', name: 'R', mbps: 1000, clients: 9, visual: '' } } };
    expect(cause(busyLine, [free, other])?.goal).toStrictEqual({ to: 'shop', kind: 'isp' });
    expect(cause({ ...s, net }, [free, other])?.goal).toStrictEqual({ to: 'shop', kind: 'router' });
    expect(cause(busyLine, [{ ...free, freePlaces: 0 }, other])?.goal).toStrictEqual({ to: 'shop', kind: 'cpu' });
  });

  it('keys on the desk and an empty port: the player puts one in', () => {
    const s = snap({ tray: [key(), key({ id: 2 })] });
    expect(cause(s)).toMatchObject({
      head: '2 keys wait on the desk.',
      goal: { to: 'room' },
    });
  });

  it('keys on the desk while the OS works on the one in the port: that is no job for the player', () => {
    const s = snap({ tray: [key()], jobLog: [job({ start: 100, ran: 101 })] }),
      free = { ...s, net: { ...s.net, state: 'link-up' as const, reason: null } },
      machines = [machineAccount({ freePlaces: 4 })],
      goal = (o: Partial<Snapshot>): causes.Cause['goal'] | undefined => cause({ ...free, ...o }, machines)?.goal;
    expect(goal({})).toStrictEqual({ to: 'room', at: 'tray' });
    expect(goal({ plugged: key({ id: 2 }) })).toMatchObject({ to: 'shop' });
  });

  it('keys on the desk behind a running one: an OS, when the shop has one', () => {
    const s = snap({ tray: [key()] }),
      pc = [machineAccount({ work: [busy] })];
    expect(cause(s, pc)?.goal).toStrictEqual({ to: 'shop', kind: 'os' });
    expect(cause(s, pc, 'never')?.goal).toStrictEqual({ to: 'past' });
  });

  it('jobs that no machine can run lead to the part they need', () => {
    const stuck = key({ runnable: false, missing: ['a TPM'] });
    expect(cause(snap({ tray: [stuck] }))).toMatchObject({
      head: 'One job cannot run here.',
      text: 'It needs a TPM.',
      goal: { to: 'shop', kind: 'tpm' },
    });
  });

  it('a full line leads to a faster CPU of the machine with the most jobs in line', () => {
    const s = online({ jobLog: [job({ start: 10, ran: 100 })] });
    expect(cause(s, two)).toMatchObject({
      head: 'The line of PC 2 is full.',
      goal: { to: 'shop', kind: 'cpu' },
      machine: 2,
    });
  });

  it('sends nobody to a part that the level still locks: it says when it comes', () => {
    const s = online({ jobLog: [job({ start: 1, ran: 2, finish: 300 })] });
    expect(cause(s, [machineAccount()], 8)).toMatchObject({
      text: 'A faster CPU makes each job shorter. A new CPU comes at level 8.',
      goal: { to: 'past' },
    });
  });

  it('long runs name the machine that runs the most', () => {
    const s = online({ jobLog: [job({ start: 1, ran: 2, finish: 300 })] });
    expect(cause(s, two)?.head).toBe('Running takes the longest on PC 1.');
  });
});
