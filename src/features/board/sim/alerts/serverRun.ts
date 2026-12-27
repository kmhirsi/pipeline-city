// The words of a server whose parts wear out (`serverWear.ts`), and of its drive sets. A part at a time goes, and the server goes on: so these warn, and say what to
// change. Pure.
import type { BaySnap, DeviceSnap, DriveSetSnap, Snapshot } from '@/worker/game/types';
import { nounOf, placeName } from '../serverWear';
import { changeIt } from './server';
import type { Alert } from './types';
import { alertOf, sentence } from './words';

/** A part that starts to fail and still works. */
function wearing(d: DeviceSnap): Alert {
  const noun = nounOf(d);
  return alertOf({
    id: 'wearing',
    level: 'warn',
    title: `${sentence(noun)} wears out`,
    text: `The ${noun} in ${placeName(d.slot)} dies soon: ${d.sign ?? 'it is old'}.`,
    fix: changeIt(d.kind),
    part: d.id,
    at: d.id,
  });
}

const GONE: ReadonlySet<BaySnap['state'] | undefined> = new Set([undefined, 'dead', 'unfit']);

/** The bays of a set that need a new drive. */
export function gapsOf(s: Pick<Snapshot, 'storage'>, set: DriveSetSnap): string[] {
  return set.bays.filter((bay) => GONE.has(s.storage.find((d) => d.slot === bay)?.bay?.state));
}

function setAlert(s: Snapshot, set: DriveSetSnap): Alert[] {
  if (set.state === 'failed') {
    return [
      alertOf({
        id: 'set-failed',
        level: 'bad',
        title: `${set.name} lost its data`,
        text: 'More of its drives went than it can lose.',
        fix: 'Take the set apart in the OS window, and make a new one.',
      }),
    ];
  }
  const [bay] = set.state === 'degraded' ? gapsOf(s, set) : [];
  if (bay === undefined) {
    return [];
  }
  const part = s.storage.find((d) => d.slot === bay)?.deviceId ?? null;
  return [
    alertOf({
      id: 'set-degraded',
      level: 'warn',
      title: `${set.name} has no protection`,
      text: `It has no drive that works in ${placeName(bay)}. It runs on, but the next drive that goes takes the data with it.`,
      fix: 'Push a new drive of the same model into that bay. The set fills it by itself.',
      part,
      at: part ?? bay,
    }),
  ];
}

/** Nothing for a PC: its parts do not wear out, and it has no sets. */
export const serverRunAlerts = (s: Snapshot): Alert[] => [
  ...s.devices.filter((d) => d.worn !== undefined && !d.burnt).map((d) => wearing(d)),
  ...(s.driveSets ?? []).flatMap((set) => setAlert(s, set)),
];
