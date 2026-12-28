// The flight to a server in another rack is to that server, also in the frame in which the focus goes to it.
import { afterEach, assert, expect, test, vi } from 'vitest';
import { machinesView, NO_MACHINES } from '@/app/machinesView';
import type { MachineSummary } from '@/worker/protocol';
import { flyToSight } from './serversights';
import type { Scope } from './types';

vi.mock<Record<string, unknown>>(import('./flights'), () => ({ flyBack: vi.fn<() => void>() }));
vi.mock<Record<string, unknown>>(import('./rackroll'), () => ({ rollFor: vi.fn<() => void>() }));
vi.mock<Record<string, unknown>>(import('./rackview'), () => ({
  fitted: vi.fn<() => object>(() => ({})),
  rolled: vi.fn<(s: Scope, stand: unknown, box: unknown) => unknown>((_s, _stand, box) => box),
  yawsOf: vi.fn<() => number[]>(() => [0, 1]),
}));

const isSummary = (x: unknown): x is MachineSummary => typeof x === 'object' && x !== null && 'id' in x;
const isScope = (x: unknown): x is Scope => typeof x === 'object' && x !== null && 'held' in x;

afterEach(() => {
  machinesView.value = NO_MACHINES;
});

test('the hands go to the server in view before its place is asked for', () => {
  const server = { name: 'server 9' },
    machine: unknown = { id: 9, kind: 'server', rack: { id: 'full', unit: 1 } },
    stand = { kind: 'full', gear: [{ kind: 'server', machine: 9, unit: 1 }], rack: { servers: [server] } },
    calls: unknown[] = [],
    s: unknown = {
      cam: { goal: null },
      stage: { demand: { ask: vi.fn<() => void>() } },
      held: {
        racks: {
          stands: new Map([['full', stand]]),
          lists: { live: null },
          hands: {
            focus: (to: unknown) => calls.push(to),
            sight: (sight: string) => calls.push(sight),
          },
        },
      },
    };
  assert(isScope(s));
  assert(isSummary(machine));
  machinesView.value = { inView: 9, machines: [machine] };
  expect(flyToSight(s, 'front')).toBe(true);
  expect(calls).toStrictEqual([server, 'front']);
});
