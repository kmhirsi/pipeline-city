// The port table in words: one row for each type of client, one cell for each machine (PortTable.tsx draws it). Pure.
import { asWord } from '@/core/ui/logicPlain';
import { SHOWN_TYPES } from '@/features/business/sim/clientTypes';
import type { Need } from '@/features/economy/sim/levels';
import type { MachineSummary } from '@/worker/protocol';
import * as ports from '../sim/ports';

/** What each type of client wants, in the player's words. */
const TYPE: Record<ports.ClientType, { name: string; wants: string }> = {
  everyday: { name: 'Everyday', wants: 'Small jobs and long scans' },
  maths: { name: 'Calculation', wants: 'Sums with a fraction' },
  data: { name: 'Data', wants: 'A search in a big table' },
  web: { name: 'Web', wants: 'A page, in a hurry' },
  secure: { name: 'Secure', wants: 'A signature' },
  compute: { name: 'Compute', wants: 'Pictures and AI' },
};

/** What is missing, as short as a chip: "no TPM". */
const LACK: Record<Need['kind'], string> = {
  os: 'no OS',
  storage: 'no SATA drive',
  ram: 'too little memory',
  tpm: 'no TPM',
  ecc: 'no ECC memory',
  gpu: 'no graphics card',
  npu: 'no AI card',
  cores: 'one core only',
  net: 'no network',
  fs: 'no formatted drive',
};

function lackWord(n: Need): string {
  if (n.kind === 'ram') {
    return `under ${n.minBytes / 1024}K memory`;
  }
  return n.kind === 'os' && n.min >= 4 ? 'no Multicore OS' : LACK[n.kind];
}

interface PortCell {
  machine: number;
  name: string;
  /** The router sends this type here. */
  on: boolean;
  /** What the machine lacks for this work: its clients would wait, and leave. */
  lacks: string[];
  /** How it does this work: "Ready", or what it lacks. */
  fit: string;
}

interface PortRow {
  client: ports.ClientType;
  name: string;
  wants: string;
  port: number;
  cells: PortCell[];
}

/** A machine with no maths coprocessor still does the sums, so this is not a lack. */
const READY = { yes: 'Ready', slow: 'Slow: no maths chip' } as const;

function cellOf(m: MachineSummary, client: ports.ClientType): PortCell {
  const lacks = [...new Set((m.lacks[client] ?? []).map((n) => lackWord(n)))];
  const ready = m.slow.includes(client) ? READY.slow : READY.yes;
  return {
    machine: m.id,
    name: m.name,
    on: m.clients.includes(client),
    lacks,
    fit: lacks.length > 0 ? asWord(lacks.join(', ')) : ready,
  };
}

/** In the order of the laptop's screens. */
const ROWS = ports.CLIENT_PORTS.toSorted((a, b) => SHOWN_TYPES.indexOf(a.id) - SHOWN_TYPES.indexOf(b.id));

export const portRows = (machines: readonly MachineSummary[]): PortRow[] =>
  ROWS.map(({ id, port }) => ({
    client: id,
    name: TYPE[id].name,
    wants: TYPE[id].wants,
    port,
    cells: machines.map((m) => cellOf(m, id)),
  }));
