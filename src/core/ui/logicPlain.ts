// The machine's state in the plain words of the tag over the PC. The table that picks them is the status chip's own (`logicStatus.ts`).
import type { Snapshot } from '../../worker/game/game';

export interface Plain {
  word: string;
  /** Its colour: `busy` is a start-up, with nothing to do or to fix. */
  tone: 'idle' | 'ok' | 'warn' | 'bad' | 'busy';
  /** How far the state has come (0 to 1); null: it works, and nobody knows for how long. */
  ring: number | null;
}

export const plain = (word: string, tone: Plain['tone'], ring: number | null = 1): Plain => ({
  word: word.trim(),
  tone,
  ring,
});

/** The sim's reason as the start of a sentence. */
export const asWord = (reason: string | null): string => {
  const r = reason === null || reason === '' ? 'stopped' : reason;
  return `${r.charAt(0).toUpperCase()}${r.slice(1)}`;
};

/** The OS at work: a job that runs has the word (the OS copies the next key meanwhile), else what it does to the plugged key. */
export function osPlain(s: Snapshot, verb: string): Plain {
  const run = s.os?.queue.find((j) => j.state === 'running');
  return run ? plain(`Running ${run.label}`, 'ok', null) : plain(`${verb} ${s.plugged?.label ?? ''}`, 'ok', null);
}

/** What a machine needs before the network can give it jobs: a drive first, then an OS on it. Null: it has them, or it still works with keys. */
export function osNeeds({ os, storage, net }: Snapshot): 'storage' | 'os' | null {
  if (os !== null || !net.usbRetired || net.usbFallback.state === 'fallback') {
    return null;
  }
  return storage.length === 0 ? 'storage' : 'os';
}

/** Halted with a key it did not read, with no key at the start, or with its job done. */
export function haltedPlain(s: Snapshot): Plain {
  if (s.keyIgnored) {
    return plain('Restart the PC', 'warn');
  }
  if (s.haltReason === 'no-boot-media') {
    const needs = osNeeds(s);
    if (needs !== null) {
      return plain(needs === 'os' ? 'Needs an OS' : 'Needs a drive', 'warn');
    }
    return plain('No key at the start', 'warn');
  }
  return plain(s.autoEject ? 'Job done' : 'Remove the key', 'warn');
}

/** Off: for a change of parts it starts by itself, else a press of the button starts it, or there is no power to start it with. */
export function offPlain(s: Snapshot): Plain {
  if (s.startsIn !== undefined) {
    return plain('Changing parts', 'busy', null);
  }
  return s.noPowerReason === null || s.noPowerReason === '' ? plain('Off', 'idle', 0) : plain('No power', 'bad', 0);
}

/** The job that comes in over the line and is here first; undefined: none does. */
export const comesIn = ({ net }: Snapshot): Snapshot['net']['transfers'][number] | undefined =>
  net.transfers.filter((t) => t.dir === 'down').toSorted((a, b) => a.etaTicks - b.etaTicks)[0];

/** The OS is up with nothing to run: once the link is up the jobs come over the network, and a slow line takes its time. */
export function idlePlain(s: Snapshot): Plain {
  const job = comesIn(s);
  if (job) {
    return plain(`Downloading ${job.label}`, 'ok', job.percent / 100);
  }
  return plain(s.net.usbRetired ? 'Waiting for a job' : 'Waiting for a key', 'warn');
}
