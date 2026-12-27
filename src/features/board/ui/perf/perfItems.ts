// What the Performance overlay says about each part: the model's readings (`render/perf`) in the player's words. Pure.
import type { Icon } from '@/core/ui/kit/Icons';
import { percent } from '@/core/ui/logicFormat';
import type { Bottleneck } from '../../render/perf/bottleneck';
import { bytesText } from '../../render/perf/metric';
import type { PerfReading, PerfState } from '../../render/perf/types';

export interface PerfRow {
  key: string;
  label: string;
  text: string;
  /** 0 to 1, for a row with a bar of its own. */
  share?: number;
}

export interface PerfItem {
  /** The reading's id; `drives` for the drives together. */
  id: string;
  kind: PerfReading['kind'] | 'npu';
  icon: Parameters<typeof Icon>[0]['name'];
  name: string;
  state: PerfState;
  /** The number and its unit apart: "146" and "B/s". A part that does nothing has a word and no unit. */
  num: string;
  unit: string;
  /** 0 to 1; null: no bar (a part that does nothing). */
  bar: number | null;
  /** What the bar says, in a sentence. */
  caption: string;
  rows: PerfRow[];
  /** The processor's time, in shares. */
  time: PerfRow[];
  /** What the number leaves out; null: nothing. */
  note: string | null;
  /** Why it slows the PC; null: it does not. */
  why: string | null;
  /** The devices it stands for. */
  devices: string[];
  /** How many parts it stands for. */
  count: number;
  /** A network port with no cable: there is nothing to say about it. */
  spare: boolean;
}

const KINDS: Record<PerfItem['kind'], Pick<PerfItem, 'icon' | 'name'>> = {
  cpu: { icon: 'cpu', name: 'CPU' },
  ram: { icon: 'memory', name: 'RAM' },
  storage: { icon: 'disk', name: 'Drive' },
  gpu: { icon: 'card', name: 'Graphics card' },
  nic: { icon: 'net', name: 'Network card' },
  npu: { icon: 'card', name: 'AI card' },
  helper: { icon: 'memory', name: 'Cache module' },
};

/** The model's details with words of their own here; an empty one stays out (its number is in the caption or on the die). */
const WORDS: Record<string, string> = {
  wait: '',
  busy: '',
  running: '',
  // (its share is in the time, by cause)
  stalled: '',
  dataCache: 'Found in the data cache',
  codeCache: 'Found in the code cache',
  l2Cache: 'Found in the L2 cache',
  rowHits: 'Quick reads (row open)',
  rowConflicts: 'Slow reads (other row)',
  used: 'Memory used',
  fixed: 'Errors repaired',
  read: 'Reads',
  written: 'Writes',
  queue: 'Waiting in line',
  full: 'Space used',
  wear: 'Wear',
  down: 'Down',
  up: 'Up',
  drops: 'Packets lost',
  asked: 'Reads the CPU sent it',
  filled: 'Space used',
  cpuWaits: 'The CPU waits for it',
};

/** "146 B/s" as its number and its unit; a word alone ("idle", "seeking") and a percentage have no unit. */
export function split(text: string): [num: string, unit: string] {
  const i = text.indexOf(' '),
    head = text.slice(0, i);
  return i > 0 && /\d/u.test(head) ? [head, text.slice(i + 1)] : [text, ''];
}

const detail = (r: PerfReading, key: string): number => (r.details.find((m) => m.key === key)?.value ?? 0) / 100;

/** The module in the helper slot is the maths chip, not the cache. */
const isMaths = (r: PerfReading): boolean => r.main.key === 'sums';

/** The bar that tells the player something, and its sentence. For the RAM it is the wait of the processor: its speed is seldom near the limit, even when it is what holds the PC back. */
function barOf(r: PerfReading): [bar: number, caption: string] {
  const share = r.main.share ?? 0;
  if (r.kind === 'ram') {
    return [r.strain, `The processor waits for the RAM ${percent(r.strain)}% of the time`];
  }
  if (r.kind === 'storage') {
    return [detail(r, 'busy'), `It works ${percent(detail(r, 'busy'))}% of the time`];
  }
  if (r.kind === 'gpu') {
    return [share, `${percent(share)}% of what the card could do now`];
  }
  if (r.kind === 'cpu') {
    return [share, `${percent(share)}% of this processor's ${r.main.limit ?? 0} IPC`];
  }
  if (r.kind === 'helper') {
    return isMaths(r)
      ? [detail(r, 'busy'), `It works ${percent(detail(r, 'busy'))}% of the time`]
      : [share, `It had ${percent(share)}% of what the CPU needed: no wait for the RAM`];
  }
  const way = r.main.key === 'up' ? 'upload' : 'download';
  return [share, `${percent(share)}% of your ${r.main.limit ?? 0} Mbit/s for ${way}s`];
}

const STATE_CAPTION: Record<Exclude<PerfState, 'active'>, string> = {
  off: 'The machine is off',
  dead: 'This part is burnt out',
  measuring: 'Measuring',
  idle: 'It has nothing to do now',
};

const isCore = (key: string): boolean => /^core\d/u.test(key);

/** A processor of several cores has one row for them all: how many work. */
function coresOf(r: PerfReading): PerfRow[] {
  const cores = r.details.filter((m) => isCore(m.key)),
    busy = cores.filter((m) => (m.value ?? 0) >= 0.01);
  return cores.length > 0 ? [{ key: 'cores', label: 'Cores at work', text: `${busy.length} of ${cores.length}` }] : [];
}

const rowsOf = (r: PerfReading): PerfRow[] => [
  ...r.details
    .filter((m) => WORDS[m.key] !== '' && !isCore(m.key) && !(m.key === 'fixed' && m.value === 0))
    .map((m) => ({ key: m.key, label: WORDS[m.key] ?? m.label, text: m.text })),
  ...coresOf(r),
];

/** What the number leaves out: the model has no counter for it. */
function noteOf(r: PerfReading): string | null {
  if (r.kind !== 'ram' || r.state !== 'active') {
    return null;
  }
  return r.main.text.includes('+')
    ? 'Reads of core 0 only: the other cores and the writes are not counted.'
    : 'Reads only: writes are not counted.';
}

/** Why the part slows the PC. The RAM's caption gives the share of the time already. */
function whyOf(r: PerfReading, b: Bottleneck | null): string | null {
  if (b?.id !== r.id) {
    return null;
  }
  return r.kind === 'ram' ? 'This slows the PC most now.' : b.reason;
}

const timeOf = (r: PerfReading): PerfRow[] =>
  (r.time ?? [])
    .filter((m) => m.key === 'time.working' || percent(m.share ?? 0) > 0)
    .map((m) => ({ key: m.key, label: m.label, text: m.text, share: m.share ?? 0 }));

/** The number of a part that works. A graphics card's is a share: its unit says of what. */
function numberOf(r: PerfReading): [num: string, unit: string] {
  const word = { gpu: 'busy', helper: 'found' }[r.kind as string];
  return word !== undefined && r.main.unit === '%' && r.state === 'active' ? [r.main.text, word] : split(r.main.text);
}

function itemOf(r: PerfReading, b: Bottleneck | null): PerfItem {
  const [num, unit] = numberOf(r),
    spare = r.kind === 'nic' && r.state === 'idle' && r.details.length === 0;
  const [bar, caption] = r.state === 'active' ? barOf(r) : [null, STATE_CAPTION[r.state]];
  return {
    ...KINDS[r.kind],
    ...(r.id === 'lan' ? { name: 'Network port' } : {}),
    ...(isMaths(r) ? { name: 'Maths chip', icon: 'cpu' as const } : {}),
    id: r.id,
    kind: r.kind,
    state: r.state,
    num,
    unit,
    bar,
    caption: spare ? 'No cable is plugged in' : caption,
    rows: rowsOf(r),
    time: timeOf(r),
    note: noteOf(r),
    why: whyOf(r, b),
    devices: r.deviceIds,
    count: 1,
    spare,
  };
}

/** Two parts of a kind get numbers: "Drive 1", "Drive 2". */
function numbered(items: PerfItem[]): PerfItem[] {
  const count = new Map<string, number>();
  return items.map((it) => {
    const n = (count.get(it.name) ?? 0) + 1;
    count.set(it.name, n);
    return items.filter((x) => x.name === it.name).length > 1 ? { ...it, name: `${it.name} ${n}` } : it;
  });
}

/** An AI card has no reading in the model: it shows only while it is what the PC waits for. */
const aiCard = (b: Bottleneck): PerfItem => ({
  ...KINDS.npu,
  id: b.id,
  kind: 'npu',
  state: 'active',
  num: 'busy',
  unit: '',
  bar: null,
  caption: 'It runs the program now',
  rows: [],
  time: [],
  note: null,
  why: b.reason,
  devices: [b.id],
  count: 1,
  spare: false,
});

/** Every part's item. `aiCards`: the device ids of the AI cards. */
export function itemsOf(
  readings: readonly PerfReading[],
  b: Bottleneck | null,
  aiCards: readonly string[] = [],
): PerfItem[] {
  const items = numbered(readings.map((r) => itemOf(r, b)));
  return b !== null && aiCards.includes(b.id) ? [...items, aiCard(b)] : items;
}

const RANK: readonly PerfState[] = ['active', 'measuring', 'idle', 'off', 'dead'];

/** The drives as one item: what they move together, and how busy the busiest is. */
export function drivesOf(readings: readonly PerfReading[], items: readonly PerfItem[]): PerfItem | null {
  const own = items.filter((it) => it.kind === 'storage'),
    [first] = own;
  if (!first || own.length === 1) {
    return first ?? null;
  }
  const moved = readings.reduce((sum, r) => sum + (r.kind === 'storage' ? (r.main.value ?? 0) : 0), 0);
  const state = RANK.find((s) => own.some((it) => it.state === s)) ?? 'idle';
  const lead = own.find((it) => it.state === state) ?? first;
  const bar = Math.max(0, ...own.map((it) => it.bar ?? 0));
  const [num, unit] = moved > 0 ? split(bytesText(moved)) : [lead.num, lead.unit];
  return {
    ...lead,
    id: 'drives',
    name: 'Drives',
    state,
    num,
    unit,
    bar: state === 'active' ? bar : null,
    caption: state === 'active' ? `The busiest works ${percent(bar)}% of the time` : lead.caption,
    rows: own.map((it) => ({ key: it.id, label: it.name, text: [it.num, it.unit].filter(Boolean).join(' ') })),
    why: own.find((it) => it.why !== null)?.why ?? null,
    devices: own.flatMap((it) => it.devices),
    count: own.length,
  };
}

/** What "Slowed by the ..." names: a part of the PC, or a piece of the network outside it. */
export function slowedBy(b: Bottleneck | null, items: readonly PerfItem[]): string | null {
  if (b === null) {
    return null;
  }
  const outside: Record<string, string> = { router: 'router', isp: 'internet plan', lan: 'network port' };
  const words: Record<PerfItem['kind'], string> = {
    cpu: 'processor',
    ram: 'RAM',
    storage: 'drive',
    gpu: 'graphics card',
    nic: 'network card',
    npu: 'AI card',
    helper: 'maths chip',
  };
  const kind = items.find((it) => it.id === b.id)?.kind;
  const word = outside[b.id] ?? (kind === undefined ? undefined : words[kind]);
  return word === undefined ? null : `Slowed by the ${word}`;
}
