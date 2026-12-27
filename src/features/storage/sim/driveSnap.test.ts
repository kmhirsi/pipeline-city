import { assert, describe, expect, it } from 'vitest';
import { machineAlerts } from '@/features/board/sim/alerts/alerts';
import { Game } from '@/worker/game/game';
import type { StorageSnap } from '@/worker/game/types';
import { handleMessage, newHost } from '@/worker/host';
import { bayRows, lostWith, serverPartLines, setWhy } from '../ui/bays';
import { dataServer, hold, inSlot, mustMake, push, pushFormatted, rebuilt } from './drives.testkit';

const bayed = (g: Game, slot: string): StorageSnap => {
  const d = g.snapshot().storage.find((x) => x.slot === slot);
  assert.exists(d, slot);
  return d;
};
const alertIds = (g: Game): string[] => machineAlerts(g.snapshot()).map((a) => a.id);
const warnings = (g: Game): string[] => g.machineSummary().warnings.map((w) => w.kind);

describe('the snapshot of the bays', () => {
  it('has nothing new for a PC', () => {
    const s = new Game({ seed: 1, preassembled: true, sandbox: true, maxed: true }).snapshot();
    expect(s.driveSets).toBeUndefined();
    expect(s.spareBays).toBeUndefined();
    expect(s.storage.map((d) => [d.bay, d.members])).toStrictEqual(s.storage.map(() => [undefined, undefined]));
    expect(bayRows(s)).toStrictEqual([]);
  });

  it('shows a set as a drive of its own, and each drive with its place in it', () => {
    const g = dataServer();
    push(g, 'drive-bay1');
    const id = mustMake(g, { kind: 'mirror', bays: ['drive-bay0', 'drive-bay1'] }),
      s = g.snapshot();
    expect(s.driveSets).toMatchObject([
      {
        id,
        name: 'Mirror 1',
        state: 'rebuilding',
        port: 'drive-bay0',
        hasOs: true,
        bays: ['drive-bay0', 'drive-bay1'],
      },
    ]);
    expect(s.storage.find((d) => d.deviceId === id)).toMatchObject({ slot: id, name: 'Mirror 1', hasOs: true });
    expect(bayed(g, 'drive-bay0').bay).toMatchObject({ role: 'member', set: id, state: 'ok' });
    expect(bayed(g, 'drive-bay1').bay).toMatchObject({ role: 'member', set: id, state: 'rebuilding' });
    rebuilt(g);
    expect(bayed(g, 'drive-bay1').bay).toMatchObject({ state: 'ok', built: 1, pull: { why: null, loses: null } });
    expect(
      bayRows(g.snapshot())
        .map((r) => r.text)
        .slice(0, 3),
    ).toStrictEqual(['in Mirror 1', 'in Mirror 1', 'empty']);
  });

  it('says what a pull would lose', () => {
    const g = dataServer(),
      id = pushFormatted(g, 'drive-bay1');
    hold(g, id);
    expect(bayed(g, 'drive-bay1').bay?.pull).toStrictEqual({
      why: null,
      loses: '1 dataset on this drive would be lost',
    });
  });
});

describe('what a server says of its parts', () => {
  it('warns of a part that dies soon, and of one that is dead', () => {
    const g = dataServer(),
      fan = inSlot(g, 'fan-bay2');
    fan.worn = 0.4;
    expect(warnings(g)).toStrictEqual(['wear']);
    expect(alertIds(g)).toStrictEqual(['wearing']);
    fan.worn = 1;
    fan.burnt = true;
    expect(g.machineSummary().warnings).toMatchObject([
      { kind: 'burnt', text: 'the fan in fan bay 3 is dead: change it' },
    ]);
    const [a] = machineAlerts(g.snapshot());
    expect(a).toMatchObject({ id: 'burnt', level: 'warn', title: 'Fan is dead', part: fan.id });
  });

  it('has one alert for a dead drive of a set, and it names the bay', () => {
    const g = dataServer();
    push(g, 'drive-bay1');
    mustMake(g, { kind: 'mirror', bays: ['drive-bay0', 'drive-bay1'] });
    rebuilt(g);
    const dead = inSlot(g, 'drive-bay1');
    dead.worn = 1;
    dead.burnt = true;
    g.drivesChanged();
    expect(warnings(g)).toStrictEqual(['burnt', 'raid']);
    const list = machineAlerts(g.snapshot());
    expect(list.map((a) => a.id)).toStrictEqual(['set-degraded']);
    expect(list[0]?.text).toContain('drive bay 2');
    expect(serverPartLines(g.snapshot(), { ...must(g, dead.id) }).map((l) => l.level)).toStrictEqual(['bad', 'bad']);
  });
});

/** The device of the snapshot. */
function must(g: Game, id: string) {
  const d = g.snapshot().devices.find((x) => x.id === id);
  assert.exists(d);
  return d;
}

describe('the messages', () => {
  it('make a set, keep a spare and take the set apart, for the machine that they name', () => {
    const g = dataServer(),
      h = newHost();
    h.game = g;
    for (const bay of ['drive-bay1', 'drive-bay2', 'drive-bay3', 'drive-bay4']) {
      push(g, bay);
    }
    handleMessage(h, {
      type: 'makeDriveSet',
      kind: 'parity',
      bays: ['drive-bay1', 'drive-bay2', 'drive-bay3'],
      machine: 2,
    });
    handleMessage(h, { type: 'setSpareBay', bay: 'drive-bay4', on: true, machine: 2 });
    expect(g.driveSets).toHaveLength(1);
    expect(g.spareBays).toStrictEqual(['drive-bay4']);
    handleMessage(h, { type: 'dropDriveSet', id: 'set0', machine: 2 });
    expect(g.driveSets).toHaveLength(0);
    const said = handleMessage(h, { type: 'failPart', deviceId: inSlot(g, 'fan-bay0').id, stage: 'dead', machine: 2 });
    expect(said.map((m) => m.type)).toStrictEqual(['error', 'snapshot']); // (no sandbox)
  });
});

describe('the choices of the bays', () => {
  it('says why drives make no set, and what a set would lose', () => {
    const g = dataServer(),
      id = pushFormatted(g, 'drive-bay1');
    push(g, 'drive-bay2', 'nvme2');
    hold(g, id);
    const os = bayed(g, 'drive-bay0'),
      data = bayed(g, 'drive-bay1'),
      other = bayed(g, 'drive-bay2');
    expect(setWhy('mirror', [os])).toBe('Pick two drives.');
    expect(setWhy('mirror', [os, other])).toContain('one model');
    expect(setWhy('parity', [os, data, data])).toContain('The OS');
    expect(setWhy('mirror', [os, data])).toBeNull();
    expect(lostWith('mirror', [os, data])).toBe(1);
    expect(lostWith('mirror', [data, other])).toBe(0);
    expect(lostWith('parity', [data, other])).toBe(1);
  });
});
