// The parts of the server in view, by its own snapshot.
import { expect, test } from 'vitest';
import type { Snapshot } from '@/worker/protocol';
import { runningState } from '../rack/state';
import { withParts } from './serverparts';

const device = ([id, kind, slot]: [string, string, string], over: object = {}) => ({
  id,
  kind,
  slot,
  tempC: 40,
  powerW: 10,
  ...over,
});
const snapshot = (devices: object[], busy = false) =>
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the parts read only these fields of the snapshot
  ({ devices, storage: [{ deviceId: 'd1', busy }], energy: { wallW: 300 } }) as unknown as Snapshot;

test('takes the temperature and the watts of each part, and leaves its place empty without one', () => {
  const s = withParts(
    runningState(1),
    snapshot([
      device(['c0', 'cpu', 'socket-s1'], { tempC: 71, powerW: 95 }),
      device(['r0', 'ram', 'dimm4']),
      device(['r1', 'ram', 'dimm5']),
    ]),
  );
  expect(s.cpus[1]).toMatchObject({ empty: false, tempC: 71, watts: 95 });
  expect(s.cpus[0]).toMatchObject({ empty: true, work: 0, watts: 0 });
  expect(s.memory.map((m) => m.watts)).toStrictEqual([0, 20]);
  expect(s.fans.every((f) => f.empty === true)).toBe(true);
});

test('shows a drive at work only while it is busy', () => {
  const drives = [device(['d1', 'ssd', 'drive-bay2'])];
  expect(withParts(runningState(1), snapshot(drives)).drives[2]?.work).toBe(0);
  expect(withParts(runningState(1), snapshot(drives, true)).drives[2]?.work).toBeGreaterThan(0);
});

test('shares the wall over the supplies that stand and have power', () => {
  const one = withParts(runningState(1), snapshot([device(['p0', 'psu', 'psu-bay0'])])),
    both = withParts(runningState(1), snapshot([device(['p0', 'psu', 'psu-bay0']), device(['p1', 'psu', 'psu-bay1'])]));
  expect(one.supplies.map((p) => p.watts)).toStrictEqual([300, 0]);
  expect(one.supplies[1]).toMatchObject({ empty: true, live: false });
  expect(both.supplies.map((p) => p.watts)).toStrictEqual([150, 150]);
});
