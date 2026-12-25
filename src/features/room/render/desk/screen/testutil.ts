// A snapshot as far as the monitor's screen reads one, for its tests.
import type { OsJobSnap } from '@/worker/game/types';
import type { Snapshot } from '@/worker/protocol';

/** A job in an OS's queue: `7 fib` is the key and the label. */
export const job = (name: `${number} ${string}`, state: OsJobSnap['state'], ahead = 0): OsJobSnap => {
  const [id = '', label = ''] = name.split(' ');
  return { slot: Number(id), keyId: Number(id), label, state, persisted: true, ahead };
};

/** Whether a stub stands in for a snapshot. */
const isSnapshot = (o: unknown): o is Snapshot => typeof o === 'object' && o !== null && 'phase' in o && 'os' in o;

const part = (kind: string, spec: string) => ({ id: kind, spec, kind, slot: kind, burnt: false, tempC: 41 });

/** An OS with these jobs, as far as the screen reads one. */
export const osOf = (
  queue: OsJobSnap[],
  tier = 2,
): { tier: number; name: string; queueSlots: number; up: boolean; queue: OsJobSnap[] } => ({
  tier,
  name: 'Queue OS',
  queueSlots: 4,
  up: true,
  queue,
});

/** A machine with the graphics monitor, its OS up and one program running. */
export function snap(over: Record<string, unknown> = {}): Snapshot {
  const s = {
    phase: 'running-os',
    baseTick: 100,
    powered: true,
    monitorLive: true,
    monitorPowered: true,
    postFailed: false,
    bootProgress: 0.5,
    display: '',
    keyActivity: 'none',
    plugged: null,
    videoPort: 'board',
    cables: [{ id: 'video', connected: true }],
    devices: [part('cpu', 'cpu1'), part('display', 'display1')],
    os: osOf([job('7 fib', 'running')]),
    ram: null,
    ...over,
  };
  if (!isSnapshot(s)) {
    throw new Error('the stub stands in for a snapshot');
  }
  return s;
}

/** The same machine with the text monitor. */
export const TEXT_MONITOR = [part('cpu', 'cpu1'), part('display', 'display0')];
