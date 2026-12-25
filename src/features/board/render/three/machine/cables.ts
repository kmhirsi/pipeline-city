// The machine's cables (machine3d.ts), as real cables hanging under their weight (wires3d.ts): built all again when a cable comes or goes, one
// alone when its plug goes in or out (`syncCables`). A cable that nothing touched is not built again (`keep.ts`).
import { Group } from 'three';
import { mergeSiblings } from '@/core/render/three/merge';
import { bury } from './bury';
import { keepEnd, keepStart } from './keep';
import { buildRouter } from './router';
import { drain, standing, videoKey } from './keys';
import { placeRig, setKey } from './rigs';
import type { DeviceSnap, MachineParts, RoomGeo, Snapshot } from './types';
import { buildCables } from './wiring';

/** Is there no board in it: the case alone, or no case either (`shown`)? A board's patch, its cables and its parts do not apply to it. */
export const noBoard = (m: MachineParts): boolean => m.shown !== 'machine';

/** The cables' ids as they stand. */
const cableIdsOf = (s: Snapshot): string =>
  standing(s)
    .map((c) => c.id)
    .join(',');

/** `setCables`, with a `yield` after each cable's build (`assemble`: the page has its turn between them). */
export function* cablesSteps(m: MachineParts, s: Snapshot, geo: RoomGeo): Generator<void> {
  for (const u of m.unfade.values()) {
    u();
  }
  m.unfade.clear();
  m.built.clear();
  m.runs.clear();
  m.runsRev++;
  // (the stand-ins and the key stay where they are; `renew` takes the stand-ins that no longer hold)
  const stay = m.wires.children.filter((o) => o === m.key?.g || o.userData['standIn'] === true),
    old = new Group();
  for (const o of m.wires.children.filter((x) => !stay.includes(x))) {
    old.add(o);
  }
  m.cableIds = cableIdsOf(s);
  m.videoKey = videoKey(s);
  m.hungRound = m.ram;
  keepStart(m);
  yield* buildCables(m, s, geo);
  const same = keepEnd(m);
  // the still parts of each cable group (the lead's plugs, the cords' ends, the grommets) in a few draws; a draggable end is merged in `rigStatic`
  mergeSiblings(m.wires, { skip: [...stay, ...same] });
  m.partLod?.renew(m.wires); // (the still parts of the new cables, their rigs too; the key stays out)
  // (what no new cable took over)
  if (old.children.length > 0) {
    bury(m, old);
  }
  setKey(m, s.plugged);
}

/** Build all the cables and the key again: the parts stay as they are. */
export function setCables(m: MachineParts, s: Snapshot, geo: RoomGeo): void {
  if (noBoard(m)) {
    return;
  }
  drain(cablesSteps(m, s, geo));
}

/** Is this part in no cable's way and no cable's end: a stick, the CPU, an M.2 drive? */
const clearOfCables = (d: DeviceSnap): boolean =>
  d.kind === 'ram' || d.kind === 'cpu' || (d.kind === 'storage' && d.slot.startsWith('m2'));

/** Does the bank as it stands fit in the one the cables hang round? */
const inHung = ({ ram, hungRound }: MachineParts): boolean =>
  ram === null ||
  (hungRound !== null &&
    ram.x >= hungRound.x &&
    ram.y >= hungRound.y &&
    ram.x + ram.w <= hungRound.x + hungRound.w &&
    ram.y + ram.h <= hungRound.y + hungRound.h);

/** Do all the cables stay as they hang after the parts `moved` came or went: none of them touches one? */
export const cablesStay = (m: MachineParts, moved: readonly DeviceSnap[]): boolean =>
  moved.every((d) => clearOfCables(d)) && inHung(m);

/** The cables after the parts `moved` came or went (`patch`): all hung again, or left as they hang when none of the parts touches one. */
export function cablesAfter(
  m: MachineParts,
  { s, geo }: { s: Snapshot; geo: RoomGeo },
  moved: readonly DeviceSnap[],
): void {
  if (cablesStay(m, moved)) {
    syncCables(m, s, geo);
  } else {
    setCables(m, s, geo);
  }
}

/** Build one draggable cable again as it stands (`seated`, default as it was; a dropped plug at its rest pose): the others stay as they are. */
export function setCable(m: MachineParts, kind: string, seated?: boolean): void {
  // (the rig draws in the cables' stand-ins: they are made again with the new rig)
  if (placeRig(m, kind, seated)) {
    m.partLod?.renew(m.wires);
  }
}

/** Bring the cables in line with the sim: a plug in or out builds only its own cable, a key in or out only the key, a cable come or gone all. */
export function syncCables(m: MachineParts, s: Snapshot, geo: RoomGeo): void {
  buildRouter(m, s); // (the router bought or replaced: its detailed view stands over it)
  if (noBoard(m)) {
    return; // (no board, no cable: the case's leads lie coiled on its tray)
  }
  if (cableIdsOf(s) !== m.cableIds || videoKey(s) !== m.videoKey) {
    setCables(m, s, geo);
    return;
  }
  for (const c of standing(s)) {
    const b = m.built.get(c.id);
    if (b && b.seated !== c.connected) {
      setCable(m, c.id, c.connected);
    }
  }
  setKey(m, s.plugged);
}
