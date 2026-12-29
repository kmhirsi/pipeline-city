// The model of the "Set up" sheet on real machines: the question, the answer that is filled in, and an order that the sim takes as it is.
import { assert, beforeAll, describe, expect, it } from 'vitest';
import { ECONOMY } from '@/features/economy/sim/economy';
import type { Game } from '@/worker/game/game';
import { rig } from '@/worker/game/testkit';
import { dataServer } from '@/features/storage/sim/drives.testkit';
import * as model from './setupModel';
import type { Choice, Setup, SetupThing } from './setupTypes';

beforeAll(() => {
  ECONOMY.levelGating = false;
  ECONOMY.caseGating = false;
});

function bought(g: Game, spec: string): { invId: string } {
  g.money = 1e6;
  const r = g.purchase(spec);
  assert(r.ok);
  return { invId: r.invId };
}

function pass(g: Game, ticks: number): void {
  for (let t = 0; t < ticks; t++) {
    g.advanceBaseTick();
  }
}

/** A PC on this OS that runs, with a drive. */
function running(os: 'os1' | 'os2', drive: 'ssd1' | 'nvme2' = 'ssd1'): Game {
  const g = rig(drive, { cpu: 'cpu2', ram: 'ram2' });
  if (os === 'os2') {
    assert(g.uninstallOs().ok);
    assert(g.install(bought(g, 'os2').invId).ok);
  }
  g.progress.poweredOn = true;
  assert(g.powerButton().ok);
  pass(g, 30);
  return g;
}

function setupIn(g: Game, thing: SetupThing): Setup {
  const x = model.setupOf(g.snapshot(), thing);
  assert.exists(x);
  return x;
}

function chosen(x: Setup, id: string | null): Choice {
  const c = x.choices.find((y) => y.id === id);
  assert.exists(c);
  return c;
}

/** The place of the drive with the OS on it. */
const homeOf = (g: Game): string | undefined => g.osDrive(g.os?.deviceId ?? '')?.spec;

/** The player presses the main button with this choice. */
function done(g: Game, x: Setup, id = x.suggested): void {
  const c = chosen(x, id);
  expect(model.canDo(g.snapshot(), x, c)).toBe(true);
  expect(g.setUp(model.askFor(x, c, true))).toMatchObject({ ok: true });
  pass(g, 5);
  expect(g.powered).toBe(true);
}

/** The server, with one more drive like that of its OS in Parts. */
function withSpare(): { g: Game; x: Setup } {
  const g = dataServer(),
    os = g.board.devices.find((d) => d.id === g.os?.deviceId);
  g.progress.poweredOn = true;
  return { g, x: setupIn(g, bought(g, os?.spec ?? '')) };
}

describe('a drive', () => {
  it('asks what it is for, with a good answer, and each open answer can be done', () => {
    for (const id of ['data', 'shared', 'os']) {
      const g = running('os2'),
        x = setupIn(g, bought(g, 'nvme2'));
      expect(x.choices.map((c) => c.id)).toStrictEqual(['data', 'shared', 'os']);
      expect(model.isQuestion(x)).toBe(true);
      expect(x.choices.map((c) => c.id)).toContain(x.suggested);
      done(g, x, id);
      expect(g.osDrives()).toHaveLength(2);
    }
  });

  it('with the first OS can only take the OS over, or wait', () => {
    const g = running('os1'),
      x = setupIn(g, bought(g, 'nvme2'));
    expect(x.choices.map((c) => c.id)).toStrictEqual(['os', 'later']);
    expect(x.suggested).toBe('os');
    done(g, x);
    expect(homeOf(g)).toBe('nvme2');
  });

  it('asks nothing on a machine with no OS', () => {
    const g = rig('ssd1', { os: false });
    expect(model.setupOf(g.snapshot(), bought(g, 'nvme2'))).toBeNull();
  });

  it('says what the figures become', () => {
    const g = running('os2'),
      x = setupIn(g, bought(g, 'nvme2')),
      room = x.choices.find((c) => c.id === 'data')?.after[0];
    assert.exists(room);
    expect(room.to - room.from).toBe(128 * 1024);
  });
});

describe('a drive for a server that runs', () => {
  it('is offered as a mirror of the OS drive first, with no restart', () => {
    const { g, x } = withSpare(),
      starts = g.log.filter((l) => l.text === 'powered on').length;
    expect(x).toMatchObject({ live: true, suggested: 'mirror' });
    expect(model.planOf(g.snapshot(), x, chosen(x, 'mirror')).ticks).toBeNull();
    done(g, x);
    expect(g.os?.deviceId).toBe('set0');
    expect(g.log.filter((l) => l.text === 'powered on')).toHaveLength(starts);
  });

  it('holds files on its own, or takes the OS over in one restart', () => {
    for (const id of ['data', 'os']) {
      const { g, x } = withSpare();
      done(g, x, id);
      expect(g.driveSets).toHaveLength(0);
      expect(g.osDrives().every((d) => g.disks.get(d.id)?.mount === 'clean')).toBe(true);
    }
  });
});

describe('an OS', () => {
  it('brings a stick to buy when the memory is too small, and says what stays', () => {
    const g = running('os2'),
      x = setupIn(g, bought(g, 'os3'));
    expect([x.buy.length, x.price > 0]).toStrictEqual([1, true]);
    expect(x.needs.find((n) => n.name === 'Memory')).toMatchObject({ ok: true });
    expect(x.choices[0]?.keeps).toContain('Paged OS 2.0 goes to Parts');
    done(g, x);
    expect(g.os?.spec.id).toBe('os3');
  });

  it('takes a spare stick before a new one', () => {
    const g = running('os2');
    bought(g, 'ram3');
    const x = setupIn(g, bought(g, 'os3'));
    expect([x.parts.length, x.buy.length, x.price]).toStrictEqual([1, 0, 0]);
    done(g, x);
  });

  it('says why a drive is too small, and offers no press then', () => {
    const g = running('os2');
    bought(g, 'ram3');
    const x = setupIn(g, bought(g, 'os4'));
    expect(x.suggested).toBeNull();
    expect(x.choices[0]?.why).toMatch(/Too small/u);
    expect(model.canDo(g.snapshot(), x, x.choices[0])).toBe(false);
  });

  it('asks nothing when it has one drive to go on and all it needs', () => {
    const g = rig('ssd1', { os: false }),
      x = setupIn(g, bought(g, 'os1'));
    expect(model.isQuestion(x)).toBe(false);
  });
});

describe('the plan', () => {
  it('is one restart, with its steps and its time', () => {
    const g = running('os2'),
      s = g.snapshot(),
      x = setupIn(g, bought(g, 'nvme2')),
      [data] = x.choices;
    assert.exists(data);
    const plan = model.planOf(s, x, data);
    expect(plan.steps).toStrictEqual(['Switch off', 'Fit it in M.2 slot 1', 'Format it for Paged OS 2.0', 'Start']);
    expect(plan).toMatchObject({ head: 'One restart does all of it', ticks: 3 + s.postTicks, hurry: null });
  });

  it('waits for the job at work, and says what "now" costs', () => {
    const g = running('os2'),
      { os, ...s } = g.snapshot(),
      x = setupIn(g, bought(g, 'nvme2')),
      move = chosen(x, 'os');
    assert.exists(os);
    const job = { slot: 0, keyId: 1, persisted: true, ahead: 0 },
      queue = [
        { ...job, label: '#41 web', state: 'running' as const },
        { ...job, label: '#42 web', state: 'queued' as const },
      ];
    expect(model.planOf({ ...s, os: { ...os, queue } }, x, move)).toMatchObject({
      press: 'Do it when the job ends',
      hurry: 'Restart now',
      cost: 'Restart now does #41 web again.',
      work: { head: 'Running: #41 web.', text: 'It ends first. 1 waiting job goes back to the line.' },
    });
  });

  it('finds the thing that waits, for Change', () => {
    const g = running('os2'),
      { invId } = bought(g, 'nvme2');
    g.setUpWaits = { drives: [{ slotId: 'm20', use: 'data' }] };
    g.pendingSwaps = [{ invId, slotId: 'm20' }];
    expect(model.waitingThing(g.snapshot())).toStrictEqual({ invId });
  });
});
