// The drives of every machine as rows to choose from, for a new contract and for a move: the best first, then the others that fit, then the rest with the reason. Pure.

import { fmtTicks } from '@/core/ui/logic';
import { BLOCK_BYTES } from '@/core/sim/memmap';
import type { ContractOfferSnap, ContractSnap } from '@/worker/game/types';
import * as fit from '../../sim/contractFit';
import { kib } from './facts';
import type * as facts from './facts';

/** The reasons of the drives (`contractFit.ts`), in a few words. */
const SHORT: readonly [RegExp, string][] = [
  [/install a storage/u, 'Needs a drive'],
  [/not up yet/u, 'It starts now'],
  [/must be up/u, 'It is off'],
  [/Paged OS 2\.0/u, 'Needs OS 2.0'],
  [/Multicore OS 4\.0/u, 'Needs OS 4.0'],
  [/SSD or better/u, 'Too slow'],
  [/free blocks|reserve/u, 'Too full'],
  [/no new clients/u, 'Takes no clients'],
  [/not mounted/u, 'Not ready'],
  [/not formatted/u, 'Not formatted'],
  [/burnt/u, 'Burnt'],
];

export const shortWhy = (why: string): string => SHORT.find(([word]) => word.test(why))?.[1] ?? 'It does not fit';

export interface DriveRow {
  key: string;
  machine: number;
  deviceId: string;
  /** The machine's name alone, and with the drive. */
  on: string;
  name: string;
  sub: string;
  best: boolean;
  /** Null: it can be chosen. */
  why: string | null;
  verdict: { text: string; tone: facts.Tone };
}

type Wants = Pick<ContractOfferSnap | ContractSnap, 'blocks' | 'minDriveTier' | 'readTicks' | 'readDeadline'>;

const size = (blocks: number): string => kib(blocks * BLOCK_BYTES);
const sentence = (text: string): string => `${text.charAt(0).toUpperCase()}${text.slice(1)}.`;

/** The reason in full, with what makes room when the drive is too full. */
function longWhy(f: fit.DriveFact, t: Wants, why: string): string {
  if (/reserves/u.test(why)) {
    return `The OS window keeps ${size(f.reserve ?? 0)} for data, and ${size(f.data)} is used. Give data more room there.`;
  }
  return /free blocks/u.test(why)
    ? `${size(f.free)} free, it needs ${size(t.blocks)}. The OS and its line of jobs have the rest: add another drive to ${f.on}.`
    : sentence(why);
}

function rowOf(f: fit.DriveFact, t: Wants, best: boolean): DriveRow {
  const why = fit.whyNot(f, t),
    busy = fit.isBusy(f, t),
    base = { key: `${f.machine} ${f.deviceId}`, machine: f.machine, deviceId: f.deviceId, on: f.on, best, why };
  if (why !== null) {
    return {
      ...base,
      name: `${f.on}, ${f.name}`,
      sub: longWhy(f, t, why),
      verdict: { text: shortWhy(why), tone: /is off|burnt/u.test(why) ? 'bad' : 'warn' },
    };
  }
  return {
    ...base,
    name: `${f.on}, ${f.name}`,
    sub: `${size(f.free)} free. A read takes ${fmtTicks(fit.worstRead(f, t))}${f.held > 0 ? ' when all its clients ask' : ''}.${f.mirrored ? ' Mirrored: it pays more.' : ''}`,
    verdict: busy ? { text: 'Too busy', tone: 'warn' } : { text: 'Fits', tone: 'ok' },
  };
}

/** `not`: the drive that has the data now. */
export function driveRows(
  drives: readonly fit.DriveFact[],
  t: Wants,
  not?: { machine: number; deviceId: string },
): DriveRow[] {
  const all = drives.filter((f) => f.machine !== not?.machine || f.deviceId !== not.deviceId),
    good = fit.drivesFor(all, t);
  return [...good, ...all.filter((f) => !good.includes(f))].map((f, k) =>
    rowOf(f, t, k === 0 && good.length > 0 && !fit.isBusy(f, t)),
  );
}
