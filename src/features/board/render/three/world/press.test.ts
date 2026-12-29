// What a drag from a press lifts: a loose thing at once, a fitted one only once it is picked (with a mouse) or held on (with a finger).
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { selected } from '@/app/hover';
import { snapshot } from '@/app/store';
import { Game } from '@/worker/game/game';
import { pressAt } from './press';

const under = vi.hoisted(() => ({ id: null as string | null, plug: false }));
vi.mock(import('./pointer'), async (real) => ({ ...(await real()), idAt: () => under.id, pullsAt: () => under.plug }));
vi.mock(import('./flights'), async (real) => ({ ...(await real()), cancelFlight: vi.fn<() => void>() }));
vi.mock(import('./anchors'), async (real) => ({ ...(await real()), anchorsOf: () => [] }));

type Args = Parameters<typeof pressAt>;
// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the press reads only these fields of the scope
const scope = { cam: { atOverview: true }, stage: { W: 1600, H: 900 } } as unknown as Args[0];
// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- nothing is lifted here: only what a drag would lift is asked
const lift = { lift: {}, places: {} } as unknown as Args[1];
/** What a press on `id` offers a drag. */
const press = (id: string, pointerType: 'mouse' | 'touch'): ReturnType<typeof pressAt> => {
  under.id = id;
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the press reads only the pointer's kind
  return pressAt(scope, lift, { at: { x: 0, y: 0 }, e: { pointerType } as PointerEvent });
};

let s = new Game({ seed: 1, sandbox: true, preassembled: true }).snapshot(),
  ram = '',
  plug = '';
beforeEach(() => {
  s = new Game({ seed: 1, sandbox: true, preassembled: true }).snapshot();
  s.powered = false;
  snapshot.value = s;
  ram = s.devices.find((d) => d.kind === 'ram')?.id ?? '';
  plug = `cable.${s.cables.find((c) => c.connected)?.id ?? ''}`;
});
afterEach(() => {
  selected.value = null;
  under.plug = false;
  snapshot.value = null;
});

test('a mouse drag over a fitted part or the cable of a seated plug moves the view', () => {
  expect(press(ram, 'mouse')).toBeNull();
  expect(press(plug, 'mouse')).toBeNull();
});

test('a click picks it, and then a mouse drag takes it out', () => {
  selected.value = ram;
  expect(press(ram, 'mouse')?.eager).toBe(true);
  expect(press(plug, 'mouse')).toBeNull();
  selected.value = plug;
  expect(press(plug, 'mouse')?.eager).toBe(true);
});

test('a finger holds on it first', () => {
  expect(press(ram, 'touch')?.eager).toBe(false);
  expect(press(plug, 'touch')?.eager).toBe(false);
});

test('a loose plug and a key of the heap lift as the pointer moves', () => {
  snapshot.value = { ...s, cables: s.cables.map((c) => Object.assign(c, { connected: false })) };
  expect(press(plug, 'mouse')?.eager).toBe(true);
  expect(press('key:7', 'mouse')?.eager).toBe(true);
  expect(press('key:7', 'touch')?.eager).toBe(true);
});

test('a picked part of a machine that runs lifts only after a hold, which says why it cannot', () => {
  snapshot.value = { ...s, powered: true };
  selected.value = ram;
  expect(press(ram, 'mouse')?.eager).toBe(false);
});

test('a mouse drag from the seated plug itself pulls it, with no click before; a finger holds first', () => {
  under.plug = true;
  expect(press(plug, 'mouse')?.eager).toBe(true);
  expect(press(ram, 'mouse')).toBeNull();
  expect(press(plug, 'touch')?.eager).toBe(false);
});
