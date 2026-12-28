// What the monitor shows of a running OS, as a pure function of the snapshot (`screenmodel.ts` picks the screen, `painthero.ts` and the rest draw it).
// Few things, the ones a player looks for: the state, the programs that run, what waits, what to do with a key, how full the queue and the
// memory are, how warm the CPU is. The OS window (`os/ui`) has the rest. Only numbers the sim has: no CPU share of one program exists.
import { memoryTable } from '@/features/memory/render/ramlayout';
import { getSpec } from '@/features/board/sim/specs';
import type { OsJobSnap, OsSnap } from '@/worker/game/types';
import type { Snapshot } from '@/worker/protocol';
import type { FrameModel } from '../framemodel';
import type { Tone } from './types';

/** A program that runs, and for how long the screen has seen it run (`mm:ss`). */
interface RunRow {
  label: string;
  time: string;
}
/** A job that waits (`NEXT`, `+2`) or whose result is about to go out (`DONE`). */
export interface WaitRow {
  label: string;
  state: string;
  done: boolean;
}
interface Fact {
  label: string;
  text: string;
  tone: Tone;
}

export interface OsDesk {
  kind: 'os';
  tier: number;
  name: string;
  /** One word for the state: `READY`, `RUNNING`, `READING`, `WRITING`. */
  status: string;
  /** The state in large type, and the line with it. */
  head: string;
  sub: string;
  running: RunRow[];
  waiting: WaitRow[];
  /** The key that is done and about to come out, or null. */
  prompt: { text: string; tone: Tone } | null;
  facts: Fact[];
  /** The memory the OS and the programs hold (0 to 1), in 96ths (the page map's tiles). */
  memory: { sys: number; used: number };
  /** Each logical core: working, waiting, or parked by the OS. */
  cores: ('busy' | 'idle' | 'parked')[];
  /** Counts the seconds while a program runs (0 to 11): the activity marks step with it. */
  beat: number;
  /** What a graphics card draws, while its picture is up. */
  picture: FrameModel | null;
}

/** What the screen remembers between snapshots: the tick each key's program was first seen running at. */
export type Started = Map<number, number>;

const PAGES = 96,
  BEATS = 12;

/** `mm:ss` of a tick count (a base tick is a second). */
const clock = (ticks: number): string =>
  `${String(Math.floor(ticks / 60)).padStart(2, '0')}:${String(Math.floor(ticks % 60)).padStart(2, '0')}`;

/** Notes when each program was first seen running, and forgets the ones that stopped. */
function track(started: Started, running: OsJobSnap[], tick: number): void {
  for (const k of started.keys()) {
    if (!running.some((j) => j.keyId === k)) {
      started.delete(k);
    }
  }
  for (const j of running) {
    if (!started.has(j.keyId)) {
      started.set(j.keyId, tick);
    }
  }
}

function waitState(j: OsJobSnap): string {
  if (j.state === 'result') {
    return 'DONE';
  }
  return j.ahead <= 0 ? 'NEXT' : `+${j.ahead}`;
}

/** The queue in its order, then the results that are about to go out. */
const waitRows = (q: OsJobSnap[]): WaitRow[] =>
  [
    ...q.filter((j) => j.state === 'queued').toSorted((a, b) => a.ahead - b.ahead),
    ...q.filter((j) => j.state === 'result'),
  ].map((j) => ({ label: j.label, state: waitState(j), done: j.state === 'result' }));

type Heading = Pick<OsDesk, 'status' | 'head' | 'sub'>;

/** The network link is up: jobs come by themselves, so the screen asks for no key. */
const online = (s: Snapshot): boolean => s.net.state === 'link-up' || s.net.state === 'saturated';

/** What a machine with no program waits for: a job that is on its way in, any job, or a key. */
function idleSub(s: Snapshot): string {
  if (!online(s)) {
    return 'INSERT A KEY';
  }
  return s.net.transfers.some((t) => t.dir === 'down') ? 'DOWNLOADING A JOB' : 'WAITING FOR A JOB';
}

/** The state: a key being read or written, else the programs that run, else ready. */
function heading(s: Snapshot, running: RunRow[]): Heading {
  const key = s.plugged?.label ?? '';
  if (s.phase === 'ingesting') {
    return { status: 'READING', head: key === '' ? 'NEW JOB' : key, sub: 'READING' };
  }
  if (s.phase === 'flashing') {
    return { status: 'WRITING', head: key === '' ? 'RESULT' : key, sub: 'WRITING RESULT' };
  }
  const [first] = running;
  if (!first) {
    return { status: 'READY', head: 'READY', sub: idleSub(s) };
  }
  return running.length === 1
    ? { status: 'RUNNING', head: first.label, sub: `RUNNING ${first.time}` }
    : { status: 'RUNNING', head: `${running.length} JOBS`, sub: running.map((r) => r.label).join('   ') };
}

/** A finished key comes out by itself (OS.md "The output step"), so the screen never asks the player to pull or to plug one for a result. */
const promptOf = (s: Snapshot): OsDesk['prompt'] =>
  s.keyActivity === 'done' && s.plugged ? { text: `KEY ${s.plugged.label} DONE`, tone: 'ok' } : null;

/** How warm the CPU is against its own limits. */
function heatTone(cpu: Snapshot['devices'][number]): Tone {
  const spec = getSpec(cpu.spec),
    limits = spec?.kind === 'cpu' ? spec.thermal : undefined;
  if (cpu.burnt || (limits !== undefined && cpu.tempC >= limits.unstableC)) {
    return 'bad';
  }
  return limits !== undefined && cpu.tempC >= limits.throttleC ? 'warn' : 'plain';
}

function factsOf(s: Snapshot, os: OsSnap, memory: number | null): Fact[] {
  const n = os.queue.length,
    full = os.spoolFull === true || n >= os.queueSlots,
    cpu = s.devices.find((d) => d.kind === 'cpu');
  const facts: Fact[] = [{ label: 'QUEUE', text: `${n}/${os.queueSlots}`, tone: full ? 'warn' : 'plain' }];
  if (memory !== null) {
    facts.push({ label: 'MEMORY', text: `${Math.round(memory * 100)}%`, tone: memory > 0.95 ? 'warn' : 'plain' });
  }
  if (cpu) {
    facts.push({ label: 'CPU', text: `${Math.round(cpu.tempC)}°C`, tone: heatTone(cpu) });
  }
  return facts;
}

function memoryOf(s: Snapshot): OsDesk['memory'] | null {
  const t = s.ram ? memoryTable(s.ram.regions, s.ram.bytes) : null;
  if (!t || t.total <= 0) {
    return null;
  }
  const tiles = (bytes: number): number => Math.ceil((bytes / t.total) * PAGES) / PAGES;
  return { sys: tiles(t.sys), used: tiles(t.procs.reduce((a, p) => a + p.bytes, 0)) };
}

function coresOf(s: Snapshot): OsDesk['cores'] {
  return (s.cores?.live ?? []).map((c) => {
    if (c.parked) {
      return 'parked';
    }
    return c.job === 0 ? 'idle' : 'busy';
  });
}

/** The OS's screen for `s`; `started` is the caller's memory of the programs it has seen (kept up here). */
export function osDesk(
  s: Snapshot,
  os: OsSnap,
  { started, picture }: { started: Started; picture: FrameModel | null },
): OsDesk {
  const jobs = os.queue.filter((j) => j.state === 'running');
  track(started, jobs, s.baseTick);
  const running = jobs.map((j) => ({
      label: j.label,
      time: clock(Math.max(0, s.baseTick - (started.get(j.keyId) ?? s.baseTick))),
    })),
    memory = memoryOf(s);
  return {
    kind: 'os',
    tier: os.tier,
    name: os.name.toUpperCase(),
    ...heading(s, running),
    running,
    waiting: waitRows(os.queue),
    prompt: promptOf(s),
    facts: factsOf(s, os, memory && memory.sys + memory.used),
    memory: memory ?? { sys: 0, used: 0 },
    cores: coresOf(s),
    beat: running.length > 0 ? s.baseTick % BEATS : 0,
    picture,
  };
}
