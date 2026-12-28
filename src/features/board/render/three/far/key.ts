// What two still PCs must have the same to share one far model (docs/render/farpc.md "How it is made").
import type { Snapshot } from '@/worker/protocol';
import { machineKey, standing, videoKey } from '../machine/keys';
import type { Machine3D } from '../machine3d';

/**
 * The parts and where they sit, the cables with those that are out, the key in its port, the parts that burnt, where the loose plugs lie, and the PC's place: its
 * cords go to the floor and the wall from there. Its power, its load and its warnings are no part of it: the row of state has them (`row.ts`).
 */
export const farKey = (m: Pick<Machine3D, 'rest' | 'root'>, s: Snapshot): string =>
  JSON.stringify([
    machineKey(s),
    videoKey(s),
    standing(s).map((c) => [c.id, c.connected]),
    s.plugged,
    s.devices.flatMap((d) => (d.burnt ? [d.id] : [])),
    [...m.rest],
    m.root.position.toArray().map((v) => Math.round(v)),
  ]);
