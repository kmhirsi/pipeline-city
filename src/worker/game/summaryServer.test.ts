// What a server says of its parts, its air and its heat in the short account of a machine (summaryServer.ts).
import { beforeEach, describe, expect, it } from 'vitest';
import { must } from '@/core/sim/must';
import type { Game } from './game';
import { bareServer, serverRig } from './server.testkit';
import { netRig } from './testkit';
import type { ServerCare } from './typesFleet';

const careOf = (g: Game): ServerCare => must(g.machineSummary().care, 'the care');

let g: Game;
beforeEach(() => {
  g = serverRig();
});

describe('the care of a server', () => {
  it('is empty while every part is well', () => {
    expect(careOf(g).bad).toBe('');
  });

  it('names the slot of a part that wears out and of a dead one', () => {
    const [worn, dead] = g.board.devices.filter((d) => d.slot.startsWith('fan'));
    must(worn, 'a fan').worn = 100;
    must(dead, 'a fan').burnt = true;
    expect(careOf(g).bad.split(' ').toSorted()).toStrictEqual([`${worn?.slot}=worn`, `${dead?.slot}=dead`].toSorted());
  });

  it('says how fast the fans turn and how warm the air is', () => {
    const care = careOf(g);
    expect(care.fan).toBeGreaterThan(0);
    expect(care.outC).toBeGreaterThanOrEqual(care.inC);
    expect(care.hotC).toBeGreaterThan(care.inC);
  });

  it('gives the air of the room for a server that is off', () => {
    const care = careOf(bareServer());
    expect(care.outC).toBe(care.inC);
    expect(care.hotC).toBe(care.inC);
  });

  it('says nothing for a PC', () => {
    expect(netRig('ssd1').machineSummary().care).toBeUndefined();
  });
});

describe('the heat of a machine', () => {
  it("names its hottest part and that part's limit in whole degrees", () => {
    const heat = must(g.machineSummary().heat, 'the heat');
    expect(['vrm', 'vrm2', ...g.board.devices.map((d) => d.id)]).toContain(heat.id);
    expect(heat.limitC).toBeGreaterThan(heat.tempC);
    expect(Number.isInteger(heat.tempC)).toBe(true);
    expect(heat.tone).toBe('ok');
  });

  it('is not there while the machine is off', () => {
    expect(bareServer().machineSummary().heat).toBeUndefined();
  });
});
