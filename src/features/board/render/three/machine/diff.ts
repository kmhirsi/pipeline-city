// What a patch changes (machine3d.ts, `patch`): the parts that went and came between the machine and a snapshot, and the ones that went taken out.
import { fanHost } from '../../../sim/board';
import { renamePart } from '../parts';
import { bury } from './bury';
import { keyOf } from './keys';
import type { DeviceSnap, MachineParts, Object3D, Snapshot } from './types';

/** What a patch changes: the parts that go and come, and the parts as they stand next. */
export interface Diff {
  gone: DeviceSnap[];
  came: DeviceSnap[];
  nxt: Map<string, DeviceSnap>;
}

/** The parts that go and come; a fan on a heatsink is part of its host's model: the host is built again, with the fan or without it. */
export function diffOf(m: MachineParts, s: Snapshot): Diff {
  const cur = new Map(m.devs.map((d) => [keyOf(d), d])),
    nxt = new Map(s.devices.map((d) => [keyOf(d), d]));
  const gone = [...cur].filter(([k]) => !nxt.has(k)).map(([, d]) => d),
    came = [...nxt].filter(([k]) => !cur.has(k)).map(([, d]) => d);
  for (const d of [...gone, ...came]) {
    const h = d.kind === 'fan' ? fanHost(d.slot) : null;
    if (h === null) {
      continue;
    }
    const was = m.devs.find((x) => x.slot === h),
      is = s.devices.find((x) => x.slot === h);
    if (was && !gone.includes(was)) {
      gone.push(was);
    }
    if (is && !came.includes(is)) {
      came.push(is);
    }
  }
  return { gone, came, nxt };
}

/**
 * What goes: its part build (the lists, skins, cards, bank and cooler are computed from what stays), its stand-ins and its roots (`bury`). A part
 * that stands as it was under a new id, a refit one: its look follows the new id. Returns the roots that went.
 */
export function dropGone(m: MachineParts, { gone, nxt }: Diff): Object3D[] {
  const roots: Object3D[] = [];
  for (const d of gone) {
    const b = m.parts.get(keyOf(d));
    if (b) {
      // (a stand-in of a group that fades alone hangs in that group: it goes with it)
      for (const o of [...b.fades, ...b.apart, ...b.still]) {
        m.partLod?.drop(o);
      }
      for (const r of b.roots) {
        bury(m, r);
      }
      roots.push(...b.roots);
    }
    m.parts.delete(keyOf(d));
  }
  for (const [k, d] of nxt) {
    const b = m.parts.get(k);
    if (!b || b.id === d.id) {
      continue;
    }
    m.parts.set(k, renamePart(b, d.id));
    const ps = m.powerSkins.get(b.id);
    if (ps) {
      m.powerSkins.delete(b.id);
      m.powerSkins.set(d.id, ps);
    }
  }
  return roots;
}
