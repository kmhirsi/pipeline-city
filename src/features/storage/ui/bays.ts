// The words and the choices of a server's drive bays (../STORAGE.md), for the OS window, the part card and the tooltip. Pure.
import { placeName } from '@/features/board/sim/serverWear';
import type { BaySnap, DeviceSnap, DriveSetSnap, Snapshot, StorageSnap } from '@/worker/game/types';

type Tone = 'info' | 'ok' | 'warn' | 'bad';
interface Line {
  level: 'info' | 'warn' | 'bad';
  text: string;
}
export interface BayRow {
  bay: string;
  /** "Bay 3". */
  label: string;
  drive: StorageSnap | null;
  text: string;
  tone: Tone;
  spare: boolean;
  /** Why this drive cannot go into a new set, or null. */
  pick: string | null;
}

const BAY = /^drive-bay(?<n>\d+)$/u;
const percent = (x: number): string => `${Math.floor(x * 100)}%`;
const capital = (t: string): string => `${t.charAt(0).toUpperCase()}${t.slice(1)}`;

/** The set that this drive or bay is in. */
const setNamed = (s: Snapshot, id: string | undefined): DriveSetSnap | undefined =>
  s.driveSets?.find((x) => x.id === id);

const STATE: Record<BaySnap['state'], { text: string; tone: Tone }> = {
  ok: { text: '', tone: 'ok' },
  worn: { text: 'dies soon', tone: 'warn' },
  rebuilding: { text: 'fills up', tone: 'info' },
  unfit: { text: 'does not fit this set', tone: 'bad' },
  dead: { text: 'dead', tone: 'bad' },
};

function roleText(s: Snapshot, d: StorageSnap, bay: BaySnap): string {
  if (bay.role === 'member') {
    return `in ${setNamed(s, bay.set)?.name ?? 'a set'}`;
  }
  return bay.role === 'spare' ? 'hot spare' : `on its own${d.hasOs ? ', holds the OS' : ''}`;
}

function pickOf(bay: BaySnap): string | null {
  if (bay.role !== 'loose') {
    return bay.role === 'spare' ? 'This drive is a hot spare.' : 'This drive is in a set already.';
  }
  return bay.state === 'dead' ? 'This drive is dead.' : null;
}

function rowOf(s: Snapshot, bay: string): BayRow {
  const drive = s.storage.find((d) => d.slot === bay) ?? null,
    spare = s.spareBays?.includes(bay) === true,
    label = capital(placeName(bay).replace('drive ', '')),
    set = s.driveSets?.find((x) => x.bays.includes(bay));
  if (!drive?.bay) {
    const waits = spare ? 'empty, kept for a hot spare' : 'empty';
    return {
      bay,
      label,
      drive: null,
      text: set ? `${set.name} needs a drive here` : waits,
      tone: set ? 'warn' : 'info',
      spare,
      pick: 'There is no drive in this bay.',
    };
  }
  const { text, tone } = STATE[drive.bay.state],
    how = drive.bay.state === 'rebuilding' ? `${text}: ${percent(drive.bay.built)}` : text;
  return {
    bay,
    label,
    drive,
    text: [roleText(s, drive, drive.bay), how].filter((t) => t !== '').join(', '),
    tone,
    spare,
    pick: pickOf(drive.bay),
  };
}

/** Every drive bay of a server, in order; none for a PC. */
export const bayRows = (s: Snapshot): BayRow[] => s.slots.filter((x) => BAY.test(x.id)).map((x) => rowOf(s, x.id));

type Kind = DriveSetSnap['kind'];

/** Why these drives make no set of this kind, or null. (The sim has the last word.) */
export function setWhy(kind: Kind, drives: readonly StorageSnap[]): string | null {
  if (kind === 'mirror' ? drives.length !== 2 : drives.length < 3) {
    return kind === 'mirror' ? 'Pick two drives.' : 'Pick three drives or more.';
  }
  if (new Set(drives.map((d) => d.spec)).size > 1) {
    return 'The drives of a set must be of one model.';
  }
  return kind === 'parity' && drives.some((d) => d.hasOs)
    ? 'The OS is on one of them, and a parity set starts empty. Mirror the OS drive.'
    : null;
}

/** How many datasets go when these drives become a set: a mirror keeps what the OS drive or the fullest one holds. */
export function lostWith(kind: Kind, drives: readonly StorageSnap[]): number {
  const held = drives.map((d) => d.format.datasets),
    all = held.reduce((n, x) => n + x, 0),
    os = drives.find((d) => d.hasOs)?.format.datasets;
  return kind === 'mirror' ? all - (os ?? Math.max(0, ...held)) : all;
}

const SET_TEXT: Record<DriveSetSnap['state'], string> = {
  ok: 'One drive can fail.',
  degraded: 'A drive is gone. Nothing protects the data now: push a new drive in.',
  rebuilding: 'A new drive fills up. Clients wait a little longer.',
  failed: 'Too many drives went. The data is gone.',
};
const SET_TONE: Record<DriveSetSnap['state'], Tone> = { ok: 'ok', degraded: 'warn', rebuilding: 'info', failed: 'bad' };
const SET_WORD: Record<DriveSetSnap['state'], string> = {
  ok: 'protected',
  degraded: 'no protection',
  rebuilding: 'rebuilds',
  failed: 'failed',
};

export const setView = (set: DriveSetSnap): { word: string; tone: Tone; text: string } => ({
  word: set.state === 'rebuilding' ? `${SET_WORD.rebuilding}: ${percent(set.rebuilt)}` : SET_WORD[set.state],
  tone: SET_TONE[set.state],
  text: SET_TEXT[set.state],
});

const MEMBER_LEVEL: Record<BaySnap['state'], Line['level']> = {
  ok: 'info',
  worn: 'info',
  rebuilding: 'info',
  unfit: 'bad',
  dead: 'bad',
};

function bayLine(s: Snapshot, bay: BaySnap): Line[] {
  if (bay.role === 'spare') {
    return bay.state === 'dead'
      ? []
      : [{ level: 'info', text: 'Hot spare: it takes the place of the next drive of a set that dies.' }];
  }
  const set = setNamed(s, bay.set);
  if (!set) {
    return [];
  }
  const filling = bay.state === 'rebuilding' ? ` It fills up: ${percent(bay.built)}.` : '',
    unfit = bay.state === 'unfit' ? ' It is too small for the set.' : '';
  return [{ level: MEMBER_LEVEL[bay.state], text: `In ${set.name}.${filling}${unfit} ${SET_TEXT[set.state]}` }];
}

/** What a server's part has to say on its card and in its tooltip: how it wears out, and the set it is in. A PC's part says nothing here. */
export function serverPartLines(s: Snapshot, d: DeviceSnap): Line[] {
  const bay = s.storage.find((x) => x.deviceId === d.id)?.bay,
    lines = bay ? bayLine(s, bay) : [];
  if (d.worn === undefined) {
    return lines;
  }
  return [
    d.burnt
      ? { level: 'bad', text: 'It wore out and is dead. Change it.' }
      : { level: 'warn', text: `It dies soon: ${d.sign ?? 'it is old'}. Change it in time.` },
    ...lines,
  ];
}
