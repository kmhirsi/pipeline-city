// The internet line that all machines share (line.ts) and the router's port table (ports.ts, portTable.ts).

import { beforeAll, describe, expect, it } from 'vitest';
import { must } from '@/core/sim/must';
import type { Game } from '@/worker/game/game';
import { fleetRig } from '@/worker/game/fleet.testkit';
import { handleMessage, newHost } from '@/worker/host';
import { ECONOMY } from '../../economy/sim/economy';
import { JOB_CLASSES } from '../../economy/sim/levels';
import { lineShare, lineTransfers } from './line';
import { CLIENT_PORTS, clientTypeOf } from './ports';

beforeAll(() => {
  ECONOMY.levelGating = false;
  ECONOMY.caseGating = false;
  ECONOMY.lossTable = false;
});

const offers = (g: Game, template: string, n: number): void => {
  for (let i = 0; i < n; i++) {
    g.enqueue({ template, scale: 1, net: true });
  }
};

interface Busiest {
  slots: number;
  down: number;
  up: number;
  /** Ticks in which two machines or more moved bytes. */
  together: number;
}

/** Runs `ticks` ticks and keeps the most the machines took of the line at once. */
function watchLine(fleet: readonly Game[], ticks: number): Busiest {
  const most: Busiest = { slots: 0, down: 0, up: 0, together: 0 };
  for (let i = 0; i < ticks; i++) {
    must(fleet[0], 'a machine').advanceBaseTick();
    const loading = fleet.filter((g) => g.downloads.some((t) => t.flow?.moving === true));
    const sending = fleet.filter((g) => g.activeUploads().length > 0);
    most.slots = Math.max(most.slots, lineTransfers(must(fleet[0], 'a machine')));
    most.down = Math.max(
      most.down,
      loading.reduce((n, g) => n + lineShare(g, 'down'), 0),
    );
    most.up = Math.max(
      most.up,
      sending.reduce((n, g) => n + lineShare(g, 'up'), 0),
    );
    most.together += new Set([...loading, ...sending]).size > 1 ? 1 : 0;
  }
  return most;
}

const delivered = (fleet: readonly Game[]): number[] => fleet.map((g) => g.netCount.delivered);

describe('the port table', () => {
  it('has a port of its own for each type, and a type for every job class', () => {
    expect(new Set(CLIENT_PORTS.map((p) => p.port)).size).toBe(CLIENT_PORTS.length);
    const listed = CLIENT_PORTS.flatMap((p) => p.classes);
    expect(listed.toSorted()).toStrictEqual(JOB_CLASSES.map((c) => c.id).toSorted());
    expect(clientTypeOf('hpc')).toBe('compute');
    expect(clientTypeOf('never heard of')).toBe('everyday');
  });

  it('sends every client to the first machine until a port is set, where the router does not share them', () => {
    const [first, second] = fleetRig(['server']);
    const a = must(first, 'PC 1');
    const b = must(second, 'server 2');
    a.biz.room.sharing = 'hand';
    offers(a, 'cli.log', 3);
    watchLine([a, b], 300);
    expect(delivered([a, b])).toStrictEqual([3, 0]);
    expect(b.machineSummary().clients).toStrictEqual([]);

    const h = newHost();
    h.game = a;
    handleMessage(h, { type: 'setPort', client: 'web', machine: 2 });
    expect(b.machineSummary().clients).toStrictEqual(['web']);
    expect(a.machineSummary().clients).toStrictEqual(['everyday', 'data', 'secure', 'compute', 'maths']);
    offers(a, 'web.page', 2);
    offers(a, 'cli.log', 1);
    watchLine([a, b], 900);
    expect(delivered([a, b])).toStrictEqual([4, 2]);
  });

  it('says what each machine lacks for a type, and writes a change in the log once', () => {
    const [first, second] = fleetRig(['pc']);
    const a = must(first, 'PC 1');
    const b = must(second, 'PC 2');
    a.biz.lvl = 10;
    expect(b.machineSummary()).toMatchObject({
      offline: null,
      lacks: { secure: [{ kind: 'tpm' }, { kind: 'ecc' }], compute: [{ kind: 'gpu', minTier: 1 }] },
      slow: ['maths'],
    });
    expect(Object.keys(b.machineSummary().lacks)).toStrictEqual(['secure', 'compute']);
    b.setPort('web');
    b.setPort('web');
    expect(a.log.filter((e) => e.text === `web clients go to ${b.name} now`)).toHaveLength(1);
    b.powerButton();
    a.advanceBaseTick();
    expect(b.machineSummary().offline).not.toBeNull();
  });

  it('needs a router, and a type that exists', () => {
    const h = newHost();
    handleMessage(h, { type: 'init', seed: 1, preassembled: true });
    expect(handleMessage(h, { type: 'setPort', client: 'web' })[0]).toStrictEqual({
      type: 'error',
      message: 'setPort: needs a router: its port table sends the clients to a machine',
    });
    // @ts-expect-error -- a type of client the types do not allow
    expect(handleMessage(h, { type: 'setPort', client: 'mail' })[0]).toStrictEqual({
      type: 'error',
      message: 'setPort: unknown type of client "mail"',
    });
  });
});

describe('the shared line', () => {
  it('two busy machines share its megabits and its client slots', () => {
    // (two PCs: a server with this rig's old one-core parts drops packets at its steady rate, and a flow that sends again goes over the slots)
    const fleet = fleetRig(['pc'], { isp: 'isp1', router: 'router1' });
    const [a, b] = fleet;
    must(b, 'PC 2').setPort('web');
    offers(must(a, 'PC 1'), 'cli.log', 6);
    offers(must(a, 'PC 1'), 'web.page', 6);
    const most = watchLine(fleet, 1500);
    expect(most.together).toBeGreaterThan(0);
    expect(most.slots).toBe(2); // the plan and the router serve two at once, whichever machine they run on
    expect(most.down).toBeLessThanOrEqual(50);
    expect(most.up).toBeLessThanOrEqual(10);
    expect(Math.min(...delivered(fleet))).toBeGreaterThan(0);
  });

  it('gives one machine alone its whole link', () => {
    const fleet = fleetRig(['server'], { isp: 'isp1', router: 'router1' });
    const a = must(fleet[0], 'PC 1');
    offers(a, 'cli.log', 1);
    a.advanceBaseTick();
    expect(lineShare(a, 'down')).toBe(a.link.bw.downMbps);
    expect(lineShare(a, 'up')).toBe(a.link.bw.upMbps);
  });
});
