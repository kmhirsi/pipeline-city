import { afterEach, expect, test } from 'vitest';
import { networkLens, selected } from '@/app/hover';
import { snapshot } from '@/app/store';
import { logOpen } from '@/core/ui/panels/logState';
import { billOpen, closeShop, openMachine, osOpen, roomPowerOpen, shopFocus, shopOpen } from '@/core/ui/state';
import { snap } from '@/core/ui/testdata';
import type { Snapshot } from '@/worker/game/game';
import { alertOf } from '../../sim/alerts/words';
import { hintWay } from './hintWay';
import { alertWay, cardOf, pickAlert } from './pickAlert';

const words = { level: 'warn', title: 'x', text: 'x', fix: '' } as const;
const at = (part: string | null, place: string | null) => cardOf(alertOf({ ...words, id: 'x', part, at: place }));
const press = (id: string): boolean => pickAlert(alertOf({ ...words, id }));

afterEach(() => {
  selected.value = null;
  networkLens.value = false;
  osOpen.value = false;
  roomPowerOpen.value = false;
  logOpen.value = false;
  closeShop();
  openMachine(null);
});

test('a press opens the card of the loose plug, else of the part, else of the empty socket', () => {
  expect(at('dev1', 'seat.atx')).toBe('cable.atx');
  expect(at('dev2', 'dev1')).toBe('dev2');
  expect(at(null, 'cpu0')).toBe('cpu0');
  expect(at(null, null)).toBeNull();
  // (a fan that does not turn has the mark, and its cable is the fix)
  expect(cardOf(alertOf({ ...words, id: 'fan-out', part: 'dev3', at: 'dev3', cable: 'cpufan' }))).toBe('cable.cpufan');
});

test('an alert about no thing of the world goes to the place that has the fix', () => {
  snapshot.value = snap();
  for (const id of ['key-ignored', 'stopped', 'health:the OS is stuck']) {
    selected.value = null;
    expect(press(id), `the alert ${id}`).toBe(true);
    expect(selected.value, `the card of ${id}`).toBe('power');
  }
  press('link-down');
  expect(networkLens.value).toBe(true);
  const small = { id: 'switch8', name: 'Small switch', kind: 'room', price: 900, affordable: true } as const;
  snapshot.value = snap({ purchases: [small] });
  press('no-jack');
  expect(shopFocus.value).toBe('switch8');
  press('power-cut');
  expect(billOpen.value).toBe(true);
  press('breaker');
  expect(roomPowerOpen.value).toBe(true);
  press('set-failed');
  expect(osOpen.value).toBe(true);
  expect(alertWay(alertOf({ ...words, id: 'nobody-knows' }))).toBeNull();
});

test.each([
  { fix: 'a bigger OS where the OS uses one drive only', tier: 1, queueSlots: 4, part: /^os2$/u },
  { fix: 'a second drive where some slots have no room', tier: 4, queueSlots: 8, part: /^(?:hdd|ssd)/u },
  { fix: 'a bigger OS where all its slots are in use', tier: 2, queueSlots: 16, part: /^os/u },
  { fix: 'a faster processor where the largest OS is full', tier: 4, queueSlots: 16, part: /^cpu/u },
])('no room for jobs asks for $fix', ({ tier, queueSlots, part }) => {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the fake stands in for the OS, with the members the shop reads
  const os = {
    spec: `os${tier}`,
    tier,
    name: 'An OS',
    queueSlots,
    config: { spoolWanted: null, spoolAuto: 16, drives: [] },
  } as unknown as Snapshot['os'];
  // (the button goes to a part that his level lets in: these are for sale)
  const purchases = [
    { id: 'os2', name: 'OS 2', kind: 'os', price: 90, affordable: true },
    { id: 'os3', name: 'OS 3', kind: 'os', price: 200, affordable: true },
    { id: 'hdd0', name: 'Hard drive', kind: 'storage', price: 40, affordable: true },
    { id: 'cpu1', name: 'Tiny-5', kind: 'cpu', price: 60, affordable: true },
  ] as const;
  snapshot.value = snap({ os, purchases: [...purchases] });
  press('spool-full');
  expect(shopOpen.value).toBe(true);
  expect(shopFocus.value).toMatch(part);
});

test('the button of a hint goes where its alert goes, and a hint with no trouble left has none', () => {
  snapshot.value = snap();
  expect(hintWay('retiredKeys')).toBeNull();
  expect(hintWay('trip')).toBeNull();
  hintWay('queue')?.();
  expect(logOpen.value).toBe(true);
  snapshot.value = snap({ keyIgnored: true });
  hintWay('keyIgnored')?.();
  expect(selected.value).toBe('power');
});
