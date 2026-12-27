// What only a server saves: its drive sets with their files, its hot spares, the parts that wear out and the clock of the next one (persistServer.ts).
import { assert, beforeEach, describe, expect, it } from 'vitest';
import { dataServer, hold, inSlot, mustMake, push, refusal, untilUp } from '@/features/storage/sim/drives.testkit';
import { Game } from './game';
import { parseSave } from './save';
import { ticks } from './server.testkit';

const PARITY = ['drive-bay4', 'drive-bay5', 'drive-bay6'];

/** The server of a save that went through a file. */
function reload(g: Game): Game {
  const save = parseSave(structuredClone(g.toSave())),
    [, back] = Game.fromSave(save).biz.machines;
  assert.exists(back);
  return back;
}

/** The save as plain data, with the block of the server. */
function rawOf(g: Game): { save: Record<string, unknown>; server: Record<string, unknown> } {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a save that this test spoils
  const save = structuredClone(g.toSave()) as unknown as { machines: { server: Record<string, unknown> }[] },
    server = save.machines[0]?.server;
  assert.exists(server);
  return { save: { ...save }, server };
}

/** The kind, the drives and the state of each set. */
const setsOf = (g: Game): string =>
  JSON.stringify(g.driveSets.map((s) => [s.id, s.kind, s.bays, s.disk.state, s.disk.members.map((m) => m.built)]));

/** Reads the save of `g` with these fields of its server put in. */
function readSpoilt(g: Game, fields: Record<string, unknown>): () => unknown {
  const raw = rawOf(g);
  Object.assign(raw.server, fields);
  return () => parseSave(raw.save);
}

let g: Game;
beforeEach(() => {
  g = dataServer();
  push(g, 'drive-bay1');
  for (const bay of [...PARITY, 'drive-bay9']) {
    push(g, bay);
  }
  mustMake(g, { kind: 'mirror', bays: ['drive-bay0', 'drive-bay1'] });
  hold(g, mustMake(g, { kind: 'parity', bays: PARITY }));
  assert.equal(refusal(g.setSpareBay('drive-bay9', true)), '');
  ticks(g, 20);
});

describe('a server in a save', () => {
  it('comes back with its sets, their files, its spare and its wear', () => {
    inSlot(g, 'fan-bay1').worn = 0.25;
    const back = reload(g);
    expect(setsOf(back)).toBe(setsOf(g));
    expect(back.spareBays).toStrictEqual(['drive-bay9']);
    expect(back.wear).toStrictEqual(g.wear);
    expect(inSlot(back, 'fan-bay1').worn).toBe(0.25);
    expect(back.os?.deviceId).toBe('set0');
    expect(back.disks.get('set1')?.fs.list('dataset')).toHaveLength(1);
    expect(JSON.stringify(back.toSave().machines)).toBe(JSON.stringify(g.toSave().machines));
  });

  it('boots from its mirror after the load and keeps the contract', () => {
    const back = reload(g);
    expect(refusal(back.powerButton())).toBe('');
    untilUp(back);
    ticks(back, 5);
    expect(back.osUp()).toBe(true);
    expect(back.contracts).toHaveLength(1);
  });

  it('a failed set stays failed', () => {
    inSlot(g, 'drive-bay4').burnt = true;
    ticks(g, 1);
    g.setSpareBay('drive-bay9', false);
    inSlot(g, 'drive-bay5').burnt = true;
    ticks(g, 1);
    expect(g.driveSets[1]?.disk.state).toBe('failed');
    expect(reload(g).driveSets[1]?.disk.state).toBe('failed');
  });

  it('is refused with a set that makes no sense', () => {
    expect(readSpoilt(g, {})).not.toThrow();
    expect(readSpoilt(g, { spares: ['drive-bay4'] })).toThrow(/two times/u);
    expect(readSpoilt(g, { spares: ['m20'] })).toThrow(/spare bays/u);
    expect(readSpoilt(g, { sets: [{ id: 'set7' }] })).toThrow(/drive set/u);
    expect(readSpoilt(g, { wear: { left: -1, rng: 1 } })).toThrow(/wear/u);
    expect(readSpoilt(g, { sets: [] })).toThrow(/installed storage device/u); // (the OS is on a set that is not there)
  });
});
