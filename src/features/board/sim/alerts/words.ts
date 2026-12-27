// The small tools of the alerts: an alert with what it leaves out, its key, and how a name or a number is said.
import type { DeviceKind } from '../specs';
import type { Alert } from './types';

type Brief = Pick<Alert, 'id' | 'level' | 'title' | 'text' | 'fix'> & Partial<Alert>;

/** An alert with what it leaves out: about no part, at no place, not a step of the build. */
export const alertOf = (a: Brief): Alert => ({ part: null, at: null, unfinished: false, wants: null, ...a });

/** The same alert has the same key from one list to the next. */
export const alertId = (a: Alert): string => `${a.id}|${a.at ?? a.part ?? ''}`;

export const sentence = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** What a part is called in a title (the spec's own name is long: "Tiny-OoO (out-of-order, ROB 8)"). The benchmark names a part the same way. */
export const KIND_NAME: Partial<Record<DeviceKind, string>> = {
  cpu: 'CPU',
  gpu: 'GPU',
  npu: 'AI card',
  ram: 'Memory',
  storage: 'Drive',
  nic: 'Network card',
  tpm: 'Secure module',
  helper: 'Helper module',
};

export const degrees = (c: number): string => `${Math.round(c)} °C`;
export const percent = (x: number): string => `${Math.round(x * 100)}%`;
