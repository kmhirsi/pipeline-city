// The machine as the next patch will leave it, for what is built ahead of that patch (`ahead.ts`).
import { Group } from 'three';
import { slotRects } from '../slots3d';
import type { MachineParts, Snapshot } from './types';

/** The machine as the patch will leave it, for the builders: it reads through to `m`, and keeps what they write to itself. */
export function nextOf(m: MachineParts, s: Snapshot): MachineParts {
  const own: Partial<Record<keyof MachineParts, unknown>> = {
    devs: s.devices,
    rects: slotRects(s),
    parts: new Map(m.parts),
    reveals: [],
    rails: [],
    fades: [],
    keep: [],
    apart: [],
    still: [],
    obstacles: [],
    caseRoots: [],
    fans: [],
    solids: new Map(m.solids),
    powerSkins: new Map(m.powerSkins),
    wires: new Group(),
    unfade: new Map(),
    rigs: new Map(),
    runs: new Map(),
    built: new Map(),
  };
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the machine itself, with these fields of its own over it
  return Object.assign(Object.create(m), own) as MachineParts;
}
