// The port table in words: one row for each type of client, one cell for each machine (PortTable.tsx and PortGrid.tsx draw it). Pure.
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

export interface PortCell {
  machine: number;
  name: string;
  /** The router sends this type here. */
  on: boolean;
  /** What the machine lacks for this work: its clients would wait, and leave. */
  lacks: string[];
  /** How it does this work: "Ready", or what it lacks. */
  fit: string;
}

export interface PortRow {
  client: ports.ClientType;
  name: string;
  wants: string;
  port: number;
  cells: PortCell[];
  /** Where the type goes: the machine, or how many share it. */
  to: string;
}

/** A machine with no maths coprocessor still does the sums, and one with no AI card the AI jobs, so this is not a lack. */
const SLOW: Partial<Record<ports.ClientType, string>> = { maths: 'Slow: no maths chip', compute: 'Slow: no AI card' };

function cellOf(m: MachineSummary, client: ports.ClientType, isOut: boolean): PortCell {
  const lacks = isOut ? ['does not answer'] : [...new Set((m.lacks[client] ?? []).map((n) => lackWord(n)))];
  const ready = (m.slow.includes(client) ? SLOW[client] : undefined) ?? 'Ready';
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

function rowOf(client: ports.ClientType, port: number, cells: PortCell[]): PortRow {
  const on = cells.filter((c) => c.on);
  return { client, port, ...TYPE[client], cells, to: on.length > 1 ? `Shared by ${on.length}` : (on[0]?.name ?? '') };
}

/** `out`: the machines that the load balancer leaves out of its groups. */
export const portRows = (machines: readonly MachineSummary[], out: readonly number[] = []): PortRow[] =>
  ROWS.map(({ id, port }) => {
    const shared = machines.filter((m) => m.clients.includes(id)).length > 1;
    return rowOf(
      id,
      port,
      machines.map((m) => cellOf(m, id, shared && m.clients.includes(id) && out.includes(m.id))),
    );
  });

/** The machines of a type after a click on one of them, where a type can go to several: in, or out again. The last one stays. */
export function groupAfter(row: PortRow, machine: number): number[] {
  const group = row.cells.filter((c) => c.on !== (c.machine === machine)).map((c) => c.machine);
  return group.length > 0 ? group : [machine];
}
