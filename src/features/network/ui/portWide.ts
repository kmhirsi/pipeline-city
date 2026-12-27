// The port table turns with many machines: a line for each machine in place of a column (PortRows.tsx).

import type { MachineSummary } from '@/worker/protocol';

const COLUMNS = 3;

export const isWide = (machines: readonly MachineSummary[]): boolean => machines.length > COLUMNS;
