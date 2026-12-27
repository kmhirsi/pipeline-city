// The faults that stop a machine from starting: their names and their shape (`bootcheck.ts`, `serverBoot.ts`).

export type BootFaultId =
  | 'board-dead'
  | 'no-psu'
  | 'psu-burnt'
  | 'atx-out'
  | 'mains-out'
  | 'no-cpu'
  | 'cpu-burnt'
  | 'no-cooler'
  | 'pump-out'
  | 'cpu-power-out'
  | 'no-ram'
  | 'no-fans'
  | 'leads-out';

/** One thing that stops the start. `power`: the machine gets no power at all; else the self-test fails, and `short` is the line the PCH shows on the monitor. */
export interface BootFault {
  id: BootFaultId;
  power: boolean;
  reason: string;
  short: string;
}

export const noPower = (id: BootFaultId, reason: string): BootFault => ({ id, power: true, reason, short: '' });
export const noPost = (id: BootFaultId, reason: string, short: string): BootFault => ({
  id,
  power: false,
  reason,
  short,
});
